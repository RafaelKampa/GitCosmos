using System.Security.Cryptography;
using System.Text;
using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.Common.Localization;
using GitCosmos.Application.Interfaces.Git;
namespace GitCosmos.Infrastructure.Git;
internal static class TagPublication
{
    public static async Task PublishCreated(IBoundedGitProcessRunner reader, IGitMutationRunner writer, string root, string remote, string name, string expected, CancellationToken ct)
    {
        try { await Publish(reader, writer, root, remote, name, expected, ct); }
        catch (Exception cause) when (cause is OperationFailedAppException or ConflictAppException or ValidationAppException)
        {
            var authenticationFailure = cause is AppException { ErrorCode: "git_authentication" };
            var message = cause is OperationFailedAppException { ErrorCode: "git_operation_failed" or "git_authentication" } ? LocalizedText.Get("tag.created_push_failed") + "\n\n" + cause.Message : LocalizedText.Get("tag.created_push_failed");
            var gitFailure = cause is AppException { ErrorCode: "git_operation_failed" or "git_authentication" };
            throw new OperationFailedAppException(message, authenticationFailure ? "git_authentication_partial" : gitFailure ? "git_operation_failed" : "operation_failed", authenticationFailure ? 403 : 500);
        }
    }
    public static async Task<string> Validate(IBoundedGitProcessRunner reader, string root, string remote, CancellationToken ct)
    {
        var names = await reader.RunLimitedAsync(root, ["remote"], 100_000, ct);
        if (string.IsNullOrWhiteSpace(remote) || names.ExitCode != 0 || names.Truncated || !names.Output.Split('\n', StringSplitOptions.RemoveEmptyEntries).Any(name => name.TrimEnd('\r') == remote)) throw new ValidationAppException(LocalizedText.Get("branch.invalid"));
        var urls = await reader.RunLimitedAsync(root, ["remote", "get-url", "--push", "--all", remote], 100_000, ct);
        if (urls.ExitCode != 0 || urls.Truncated || urls.Output.Split('\n', StringSplitOptions.RemoveEmptyEntries).Length != 1) throw new ValidationAppException(LocalizedText.Get("branch.invalid"));
        return Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(urls.Output)));
    }
    public static async Task Publish(IBoundedGitProcessRunner reader, IGitMutationRunner writer, string root, string remote, string name, string expected, CancellationToken ct)
    {
        if (await Validate(reader, root, remote, ct) != expected) throw new ConflictAppException(LocalizedText.Get("edit.stale"));
        var oid = await reader.RunLimitedAsync(root, ["rev-parse", "--verify", "--end-of-options", "refs/tags/" + name], 256, ct);
        if (oid.ExitCode != 0 || oid.Truncated || !GitHistoryParser.IsSha(oid.Output.Trim())) throw new OperationFailedAppException(LocalizedText.Get("branch.operation_failed"));
        var result = await writer.RunAsync(root, ["push", "--no-force", "--no-mirror", "--no-follow-tags", "--recurse-submodules=no", "--", remote, oid.Output.Trim() + ":refs/tags/" + name], ct);
        if (result.ExitCode != 0 || result.Truncated) throw GitFailure.From(result);
    }
}
