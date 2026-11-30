using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.Common.Localization;
using GitCosmos.Application.Interfaces.Git;

namespace GitCosmos.Infrastructure.Git;

public static class GitFailure
{
    public static OperationFailedAppException From(LimitedGitOutput result)
    {
        // Classify diagnostics internally; raw stderr may contain credentials or private remote addresses.
        var message = result.Error.ToLowerInvariant();
        var key = message.Contains("could not resolve host") || message.Contains("name or service not known") ? "git.dns"
            : message.Contains("authentication failed") || message.Contains("permission denied") || message.Contains("permission to") && message.Contains("denied to") || message.Contains("could not read username") || message.Contains("terminal prompts disabled") || message.Contains("requested url returned error: 403") || message.Contains("requested url returned error: 401") || message.Contains("write access to repository not granted") ? "git.authentication"
            : message.Contains("non-fast-forward") || message.Contains("fetch first") || message.Contains("[rejected]") ? "git.rejected"
            : message.Contains("hook declined") || message.Contains("pre-push hook") ? "git.hook"
            : message.Contains("failed to connect") || message.Contains("unable to access") || message.Contains("connection refused") || message.Contains("timed out") ? "git.connection"
            : "branch.operation_failed";
        return new(LocalizedText.Get(key), key=="git.authentication"?"git_authentication":"operation_failed", key=="git.authentication"?403:500);
    }
}
