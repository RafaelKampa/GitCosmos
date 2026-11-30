using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.Common.Localization;
using GitCosmos.Application.DTOs.Requests.Repository;
using GitCosmos.Application.Interfaces.Git;

namespace GitCosmos.Infrastructure.Git;

public class RepositoryRemoteOperations(IBoundedGitProcessRunner reader, IGitMutationRunner writer)
{
    public static bool Handles(string operation) => operation is "remoteDetails" or "remoteEdit" or "remoteTest" or "remoteDelete";
    private async Task<string> Read(string root, string[] args, CancellationToken ct)
    {
        var result = await reader.RunLimitedAsync(root, args, 100_000, ct);
        if (result.ExitCode != 0 || result.Truncated) throw GitFailure.From(result);
        return result.Output;
    }
    private static string[] Lines(string value) => value.Split('\n', StringSplitOptions.RemoveEmptyEntries).Select(line => line.TrimEnd('\r')).ToArray();
    private static string PublicUrl(string value)
    {
        if (Uri.TryCreate(value, UriKind.Absolute, out var uri) && uri.UserInfo.Contains(':'))
            return new UriBuilder(uri) { UserName = "", Password = "" }.Uri.AbsoluteUri;
        return value;
    }
    private static void ValidateUrl(string value)
    {
        if (string.IsNullOrWhiteSpace(value) || value.Length > 3000 || value.Any(char.IsWhiteSpace) || value.Any(char.IsControl)) throw Invalid();
        var clean = value;
        if (Uri.TryCreate(value, UriKind.Absolute, out var uri) && uri.Scheme is "https" or "http" && uri.UserInfo.Length > 0)
        {
            if (!Regex.IsMatch(uri.UserInfo, "^[a-zA-Z0-9_][a-zA-Z0-9_.-]*$")) throw Invalid();
            clean = new UriBuilder(uri) { UserName = "", Password = "" }.Uri.AbsoluteUri;
        }
        RepositoryGroupOperations.ValidateUrl(clean);
    }
    public async Task<RepositoryBranchPlan> PrepareAsync(string root, RepositoryBranchRequest request, CancellationToken ct)
    {
        if (!Handles(request.Operation) || !GitCosmos.Application.Common.Profiles.GitProfileExecution.ValidAlternative(request.AccountId)) throw Invalid();
        var remotes = Lines(await Read(root, ["remote"], ct));
        if (!remotes.Contains(request.Name, StringComparer.Ordinal)) throw Invalid();
        var urls = Lines(await Read(root, ["config", "--local", "--get-all", "remote." + request.Name + ".url"], ct));
        if (urls.Length != 1) throw Invalid();
        if (request.Operation == "remoteEdit")
        {
            var valid = await reader.RunLimitedAsync(root, ["check-ref-format", "refs/remotes/" + request.NewName + "/check"], 256, ct);
            if (string.IsNullOrWhiteSpace(request.NewName) || request.NewName.StartsWith('-') || valid.ExitCode != 0 || valid.Truncated) throw Invalid();
            if (request.NewName != request.Name && remotes.Contains(request.NewName, StringComparer.OrdinalIgnoreCase)) throw new ConflictAppException(LocalizedText.Get("branch.exists"));
            ValidateUrl(request.Url);
        }
        if (request.Operation == "remoteTest")
        {
            ValidateUrl(request.Url);
            // Read the proposed destination without saving config, fetching or updating references.
            await Read(root, ["-c", "protocol.file.allow=never", "-c", "protocol.ext.allow=never", "ls-remote", "--symref", "--", request.Url, "HEAD"], ct);
        }
        var config = await Read(root, ["config", "--local", "--null", "--list"], ct);
        var token = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(JsonSerializer.Serialize(new { Profile = GitCosmos.Application.Common.Profiles.GitProfileExecution.Fingerprint,  root, request, config }))));
        return new(token, request.Operation, request.Name, request.NewName, "") { Url = PublicUrl(urls[0]) };
    }
    public async Task<string> ExecuteAsync(string root, RepositoryBranchRequest request, CancellationToken ct)
    {
        if (!GitCosmos.Application.Common.Profiles.GitProfileExecution.ValidAlternative(request.AccountId)) throw Invalid();
        if (request.Operation == "remoteDelete") { await Write(root,["remote","remove","--",request.Name],ct); return request.Name; }
        if (request.Operation != "remoteEdit") throw Invalid();
        var renamed = request.NewName != request.Name;
        if (renamed) await Write(root, ["remote", "rename", "--", request.Name, request.NewName], ct);
        try { await Write(root, ["remote", "set-url", "--", request.NewName, request.Url], ct); }
        catch (OperationFailedAppException exception) when (renamed) { throw new OperationFailedAppException(exception.Message, exception.ErrorCode, exception.StatusCode); }
        return request.NewName;
    }
    private async Task Write(string root, string[] args, CancellationToken ct)
    {
        var result = await writer.RunAsync(root, args, ct);
        if (result.ExitCode != 0 || result.Truncated) throw GitFailure.From(result);
    }
    private static ValidationAppException Invalid() => new(LocalizedText.Get("branch.invalid"));
}
