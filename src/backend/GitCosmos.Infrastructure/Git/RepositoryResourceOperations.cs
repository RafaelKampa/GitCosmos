using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.Common.Localization;
using GitCosmos.Application.DTOs.Requests.Repository;
using GitCosmos.Application.Interfaces.Git;
namespace GitCosmos.Infrastructure.Git;
public class RepositoryResourceOperations(IBoundedGitProcessRunner reader, IGitMutationRunner writer)
{
    public static bool Handles(string operation) => operation is "tagDetails" or "tagPush" or "tagDelete" or "submoduleDetails" or "submoduleUpdate" or "submoduleMove" or "submoduleDelete";
    private async Task<string> Read(string root, string[] args, CancellationToken ct)
    { var value = await reader.RunLimitedAsync(root, args, 1_000_000, ct); if (value.ExitCode != 0 || value.Truncated) throw GitFailure.From(value); return value.Output; }
    public async Task<RepositoryBranchPlan> PrepareAsync(string root, RepositoryBranchRequest request, CancellationToken ct)
    {
        if (!Handles(request.Operation)) throw Invalid(); var sha = ""; var target = ""; var details = ""; var publishHash = ""; var states = new List<string>();
        if (request.Operation.StartsWith("tag", StringComparison.Ordinal))
        {
            var reference = "refs/tags/" + request.Name;
            var valid = await reader.RunLimitedAsync(root, ["check-ref-format", reference], 256, ct); if (valid.ExitCode != 0 || valid.Truncated) throw Invalid();
            sha = (await Read(root, ["rev-parse", "--verify", "--end-of-options", reference], ct)).Trim(); if (!GitHistoryParser.IsSha(sha)) throw Invalid();
            details = await Read(root, ["for-each-ref", "--format=%(refname)%0a%(objectname)%0a%(taggername) %(taggeremail)%0a%(taggerdate:iso8601)%0a%(contents)", reference], ct);
            if (request.Operation == "tagPush") publishHash = await TagPublication.Validate(reader, root, request.Remote, ct);
        }
        else
        {
            var groups = new RepositoryGroupOperations(reader, writer); var module = (await groups.Modules(root, ct)).SingleOrDefault(item => item.Path == request.Name);
            if (module.Path is null) throw Invalid(); target = RepositoryGroupOperations.RelativePath(root, module.Path, false);
            if (request.Operation != "submoduleDetails")
            {
                if (request.Operation == "submoduleUpdate")
                { RepositoryGroupOperations.ValidateUrl((await Read(root, ["config", "--file", ".gitmodules", "--get", module.Key], ct)).Trim()); var local = await reader.RunLimitedAsync(root, ["config", "--local", "--get", module.Key], 100_000, ct); if (local.ExitCode is not (0 or 1) || local.Truncated) throw Invalid(); if (local.Output.Trim().Length > 0) RepositoryGroupOperations.ValidateUrl(local.Output.Trim()); }
                if (Directory.Exists(target) && Path.Exists(Path.Combine(target, ".git")))
                { var childState = await Read(target, ["status", "--porcelain=v2", "--untracked-files=all", "--ignored"], ct); if (childState.Length > 0) throw Blocked(); states.Add(await Read(target, ["rev-parse", "--verify", "HEAD"], ct)); var childGit = (await Read(target, ["rev-parse", "--absolute-git-dir"], ct)).Trim(); if (new[] { "MERGE_HEAD", "rebase-merge", "rebase-apply", "CHERRY_PICK_HEAD", "REVERT_HEAD" }.Any(name => Path.Exists(Path.Combine(childGit, name)))) throw Blocked(); }
                else if (Directory.Exists(target) && Directory.EnumerateFileSystemEntries(target).Any()) throw Invalid();
                if (request.Operation is "submoduleMove" or "submoduleDelete")
                { if ((await Read(root, ["--literal-pathspecs", "status", "--porcelain=v2", "--", ".gitmodules", request.Name], ct)).Length > 0) throw Blocked(); }
                if (request.Operation == "submoduleMove") { var destination = RepositoryGroupOperations.RelativePath(root, request.Destination, true); if (!Directory.Exists(Path.GetDirectoryName(destination))) throw Invalid(); }
                states.Add(await Read(root, ["ls-files", "--stage", "-z"], ct));
                states.Add(await Read(root, ["config", "--local", "--null", "--list"], ct));
                var head = await reader.RunLimitedAsync(root, ["rev-parse", "--verify", "HEAD"], 256, ct); if (head.Truncated || head.ExitCode is not (0 or 1 or 128)) throw Invalid(); states.Add(head.Output);
                var gitDir = (await Read(root, ["rev-parse", "--absolute-git-dir"], ct)).Trim();
                if (new[] { "MERGE_HEAD", "rebase-apply", "rebase-merge", "CHERRY_PICK_HEAD", "REVERT_HEAD" }.Any(name => Path.Exists(Path.Combine(gitDir, name)))) throw Blocked();
            }
            states.Add(File.Exists(Path.Combine(root, ".gitmodules")) ? await File.ReadAllTextAsync(Path.Combine(root, ".gitmodules"), ct) : ""); details = request.Name;
        }
        var token = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(JsonSerializer.Serialize(new { Profile = GitCosmos.Application.Common.Profiles.GitProfileExecution.Fingerprint,  root, request, sha, target, details, publishHash, states }))));
        return new(token, request.Operation, request.Name, "", sha) { Target = target, Details = details, PublishTargetHash = publishHash };
    }
    public async Task<string> ExecuteAsync(string root, RepositoryBranchRequest request, RepositoryBranchPlan plan, CancellationToken ct)
    {
        if (request.Operation == "tagPush") { await TagPublication.Publish(reader, writer, root, request.Remote, request.Name, plan.PublishTargetHash, ct); return request.Name; }
        string[] args = request.Operation switch
        {
            "tagDelete" => ["update-ref", "-d", "refs/tags/" + request.Name, plan.Sha],
            "submoduleMove" => ["mv", "--", request.Name, request.Destination],
            "submoduleDelete" => ["rm", "--", request.Name],
            "submoduleUpdate" => ["-c", "protocol.file.allow=never", "-c", "protocol.ext.allow=never", "submodule", "update", "--init", "--checkout", .. request.FetchNested ? new[] { "--recursive" } : Array.Empty<string>(), "--", request.Name],
            _ => throw Invalid()
        };
        var result = await writer.RunAsync(root, args, ct); if (result.ExitCode != 0 || result.Truncated) throw GitFailure.From(result); return request.Name;
    }
    private static ValidationAppException Invalid() => new(LocalizedText.Get("branch.invalid"));
    private static ConflictAppException Blocked() => new(LocalizedText.Get("branch.checkout_blocked"));
}
