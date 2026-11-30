using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.Common.Localization;
using GitCosmos.Application.DTOs.Requests.Repository;
using GitCosmos.Application.Interfaces.Git;

namespace GitCosmos.Infrastructure.Git;

public class RepositoryGroupOperations(IBoundedGitProcessRunner reader, IGitMutationRunner writer)
{
    public static bool Handles(string operation) => operation is "addRemote" or "addSubmodule" or "updateSubmodules";
    private async Task<string> Read(string root, string[] arguments, CancellationToken token, bool absent = false)
    {
        var result = await reader.RunLimitedAsync(root, arguments, 1_000_000, token);
        if (result.ExitCode != 0 && !(absent && result.ExitCode == 1)) throw GitFailure.From(result);
        if (result.Truncated) throw Failed();
        return result.Output;
    }
    private static void ModulesFile(string root)
    {
        var file = new FileInfo(Path.Combine(root, ".gitmodules"));
        if (file.LinkTarget is not null || file.Exists && (file.Length > 1_000_000 || file.Attributes.HasFlag(FileAttributes.ReparsePoint))) throw Invalid();
    }
    public async Task<List<(string Key, string Path)>> Modules(string root, CancellationToken token)
    {
        ModulesFile(root); if (!File.Exists(Path.Combine(root, ".gitmodules"))) return [];
        var output = await Read(root, ["config", "--null", "--file", ".gitmodules", "--get-regexp", "^submodule\\..*\\.path$"], token, true);
        var result = new List<(string, string)>();
        foreach (var record in output.Split('\0', StringSplitOptions.RemoveEmptyEntries))
        {
            var split = record.IndexOf('\n'); if (split < 0) throw Failed();
            var key = record[..split]; var path = record[(split + 1)..]; RelativePath(root, path, false);
            result.Add((key[..^4] + "url", path));
        }
        if (result.Select(item => item.Item2).Distinct(StringComparer.OrdinalIgnoreCase).Count() != result.Count) throw Invalid();
        return result;
    }
    public async Task<SidebarResources> ReadSidebarAsync(string root, CancellationToken token)
    {
        var output = await Read(root, ["for-each-ref", "--format=%(refname)%00%(objectname)%00%(*objectname)%00%(creatordate:unix)", "refs/heads/", "refs/remotes/", "refs/tags/"], token);
        var refs = new List<SidebarReference>();
        foreach (var line in output.Split('\n', StringSplitOptions.RemoveEmptyEntries))
        {
            var fields = line.TrimEnd('\r').Split('\0');
            if (fields.Length != 4 || !GitHistoryParser.IsSha(fields[1]) || fields[2].Length > 0 && !GitHistoryParser.IsSha(fields[2])
                || fields[3].Length > 0 && !long.TryParse(fields[3], NumberStyles.Integer, CultureInfo.InvariantCulture, out _)) throw Failed();
            var date = fields[3].Length == 0 ? 0 : long.Parse(fields[3], CultureInfo.InvariantCulture);
            refs.Add(new(fields[0], fields[2].Length > 0 ? fields[2] : fields[1], date));
        }
        var modules = (await Modules(root, token)).Select(item => item.Path).ToArray();
        var head = await reader.RunLimitedAsync(root, ["rev-parse", "--verify", "--quiet", "HEAD"], 256, token);
        if (head.Truncated || head.ExitCode is not (0 or 1 or 128) || head.ExitCode == 0 && !GitHistoryParser.IsSha(head.Output.Trim())) throw Failed();
        return new(refs, modules) { Head = head.ExitCode == 0 ? head.Output.Trim() : "" };
    }
    public static void ValidateUrl(string url)
    {
        if (string.IsNullOrWhiteSpace(url) || url.Length > 3000 || url.Any(char.IsWhiteSpace) || url.Any(char.IsControl)) throw Invalid();
        if (url.Contains("://", StringComparison.Ordinal))
        {
            if (!Uri.TryCreate(url, UriKind.Absolute, out var uri) || uri.Scheme is not ("https" or "http" or "ssh" or "git")
                || uri.Host.Length == 0 || uri.Host.StartsWith('-') || uri.Query.Length > 0 || uri.Fragment.Length > 0
                || uri.UserInfo.Length > 0 && (uri.Scheme != "ssh" || !Regex.IsMatch(uri.UserInfo, "^[a-zA-Z0-9_][a-zA-Z0-9_.-]*$"))) throw Invalid();
        }
        else if (!Regex.IsMatch(url, "^(?:[a-zA-Z0-9_][a-zA-Z0-9_.-]*@)?[a-zA-Z0-9][a-zA-Z0-9.-]*:[^:/\\\\].*$") || Regex.IsMatch(url, "^[a-zA-Z]:")) throw Invalid();
    }
    public static string RelativePath(string root, string path, bool absent)
    {
        if (string.IsNullOrWhiteSpace(path) || Path.IsPathRooted(path) || path.Any(char.IsControl)) throw Invalid();
        var parts = path.Replace('\\', '/').Split('/');
        if (parts.Any(part => part.Length == 0 || part is "." or ".." || part.StartsWith('-') || part.Equals(".git", StringComparison.OrdinalIgnoreCase)
            || part.Equals(".gitmodules", StringComparison.OrdinalIgnoreCase) || Regex.IsMatch(part, @"^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\.|$)", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)
            || part.IndexOfAny(Path.GetInvalidFileNameChars()) >= 0 || part.EndsWith('.') || part.EndsWith(' '))) throw Invalid();
        var full = Path.GetFullPath(Path.Combine(root, Path.Combine(parts)));
        if (!full.StartsWith(Path.TrimEndingDirectorySeparator(Path.GetFullPath(root)) + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase)) throw Invalid();
        for (var current = new DirectoryInfo(full); current is not null; current = current.Parent)
            if (current.LinkTarget is not null || current.Exists && current.Attributes.HasFlag(FileAttributes.ReparsePoint)) throw Invalid();
        if (absent && Path.Exists(full)) throw new ConflictAppException(LocalizedText.Get("clone.destination_exists"));
        return full;
    }
    public async Task<RepositoryBranchPlan> PrepareAsync(string root, RepositoryBranchRequest request, CancellationToken token)
    {
        if (!Handles(request.Operation) || request.IsRemote) throw Invalid();
        var modules = await Modules(root, token); var state = await Read(root, ["status", "--porcelain=v2", "--branch", "-z", "--untracked-files=all"], token);
        var config = await Read(root, ["config", "--null", "--local", "--list"], token);
        var index = await Read(root, ["ls-files", "--stage", "-z"], token);
        var gitDir = (await Read(root, ["rev-parse", "--absolute-git-dir"], token)).Trim();
        if (new[] { "MERGE_HEAD", "rebase-merge", "rebase-apply", "CHERRY_PICK_HEAD", "REVERT_HEAD", "BISECT_LOG" }.Any(item => Path.Exists(Path.Combine(gitDir, item)))) throw new ConflictAppException(LocalizedText.Get("edit.in_progress"));
        var moduleStates = new List<string>();
        if (request.Operation == "addRemote")
        {
            ValidateUrl(request.Url);
            var valid = await reader.RunLimitedAsync(root, ["check-ref-format", "refs/remotes/" + request.Name + "/check"], 256, token);
            if (valid.ExitCode != 0 || valid.Truncated) throw Invalid();
            var names = (await Read(root, ["remote"], token)).Split('\n').Select(name => name.TrimEnd('\r'));
            if (names.Contains(request.Name, StringComparer.Ordinal)) throw new ConflictAppException(LocalizedText.Get("branch.exists"));
        }
        else if (request.Operation == "addSubmodule") { ValidateUrl(request.Url); RelativePath(root, request.Destination, true); }
        else
        {
            if (modules.Count == 0) throw Invalid();
            foreach (var module in modules)
            {
                ValidateUrl((await Read(root, ["config", "--file", ".gitmodules", "--get", module.Key], token)).Trim());
                // A local URL override is also a real network destination and must be reviewed.
                var localUrl = (await Read(root, ["config", "--local", "--get", module.Key], token, true)).Trim(); if (localUrl.Length > 0) ValidateUrl(localUrl);
                var path = RelativePath(root, module.Path, false);
                if (!Directory.Exists(path)) continue;
                if (!Path.Exists(Path.Combine(path, ".git"))) { if (Directory.EnumerateFileSystemEntries(path).Any()) throw Invalid(); continue; }
                var status = await Read(path, ["status", "--porcelain=v2", "-z", "--untracked-files=all"], token);
                if (status.Length > 0) throw new ConflictAppException(LocalizedText.Get("branch.checkout_blocked"));
                moduleStates.Add(await Read(path, ["rev-parse", "--verify", "HEAD"], token));
            }
        }
        var moduleText = File.Exists(Path.Combine(root, ".gitmodules")) ? await File.ReadAllTextAsync(Path.Combine(root, ".gitmodules"), token) : "";
        var fingerprint = JsonSerializer.Serialize(new { Profile = GitCosmos.Application.Common.Profiles.GitProfileExecution.Fingerprint,  Root = root, Request = request, State = state, Config = config, Index = index, Modules = moduleText, ModuleStates = moduleStates });
        return new(Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(fingerprint))), request.Operation, request.Name, "", "")
        { Target = request.Operation == "addRemote" ? request.Name : request.Operation == "addSubmodule" ? request.Destination : string.Join(", ", modules.Select(item => item.Path)) };
    }
    public async Task<string> ExecuteAsync(string root, RepositoryBranchRequest request, CancellationToken token)
    {
        string[] args = request.Operation switch
        {
            "addRemote" => ["remote", "add", "--", request.Name, request.Url],
            "addSubmodule" => ["submodule", "add", "--", request.Url, request.Destination],
            "updateSubmodules" => ["submodule", "update", "--init", "--checkout", .. request.FetchNested ? new[] { "--recursive" } : Array.Empty<string>(), "--", .. (await Modules(root, token)).Select(item => item.Path)],
            _ => throw Invalid()
        };
        var result = await writer.RunAsync(root, ["-c", "protocol.file.allow=never", "-c", "protocol.ext.allow=never", "-c", "submodule.recurse=false", .. args], token);
        if (result.ExitCode != 0 || result.Truncated) throw GitFailure.From(result);
        if (request.Operation == "addSubmodule" && request.FetchNested)
        {
            var nested = await writer.RunAsync(root, ["-c", "protocol.file.allow=never", "-c", "protocol.ext.allow=never", "submodule", "update", "--init", "--checkout", "--recursive", "--", request.Destination], token);
            if (nested.ExitCode != 0 || nested.Truncated) throw GitFailure.From(nested);
        }
        return request.Name;
    }
    private static ValidationAppException Invalid() => new(LocalizedText.Get("branch.invalid"));
    private static OperationFailedAppException Failed() => new(LocalizedText.Get("branch.operation_failed"));
}
