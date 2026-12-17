using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.Common.Localization;
using GitCosmos.Application.Interfaces.Git;
using System.Text.RegularExpressions;

namespace GitCosmos.Infrastructure.Git;

public static class GitFailure
{
    private const int MaximumDiagnosticCharacters = 12_000;
    private static readonly Regex UrlCredentials = new(@"(?i)((?:https?|ssh|git)://)[^/\s@]+@", RegexOptions.Compiled);
    private static readonly Regex AuthorizationHeader = new(@"(?im)^(\s*authorization\s*:\s*(?:basic|bearer)\s+).+$", RegexOptions.Compiled);
    private static readonly Regex SecretAssignment = new(@"(?i)((?:access[_-]?token|refresh[_-]?token|password|passwd|pat|token)\s*[=:]\s*)[^\s&]+", RegexOptions.Compiled);

    public static OperationFailedAppException From(LimitedGitOutput result)
    {
        var combined = string.Join(Environment.NewLine, new[] { result.Output.TrimEnd(), result.Error.Trim() }.Where(value => value.Length > 0));
        var message = combined.ToLowerInvariant();
        var key = message.Contains("could not resolve host") || message.Contains("name or service not known") ? "git.dns"
            : message.Contains("authentication failed") || message.Contains("permission denied (") || message.Contains("permission denied, please try again") || Regex.IsMatch(message, @"(?m)^\s*(?:fatal:\s*)?[^\s/@]+@[^\s:]+:\s*permission denied\.?\s*$") || message.Contains("permission to") && message.Contains("denied to") || message.Contains("could not read username") || message.Contains("terminal prompts disabled") || message.Contains("requested url returned error: 403") || message.Contains("requested url returned error: 401") || message.Contains("write access to repository not granted") ? "git.authentication"
            : message.Contains("non-fast-forward") || message.Contains("fetch first") || message.Contains("[rejected]") ? "git.rejected"
            : message.Contains("hook declined") || message.Contains("pre-push hook") ? "git.hook"
            : message.Contains("failed to connect") || message.Contains("unable to access") || message.Contains("connection refused") || message.Contains("timed out") ? "git.connection"
            : "branch.operation_failed";
        var diagnostics = combined;
        diagnostics = UrlCredentials.Replace(diagnostics, "$1[redacted]@");
        diagnostics = AuthorizationHeader.Replace(diagnostics, "$1[redacted]");
        diagnostics = SecretAssignment.Replace(diagnostics, "$1[redacted]");
        if (diagnostics.Length > MaximumDiagnosticCharacters) diagnostics = diagnostics[..MaximumDiagnosticCharacters];
        if (diagnostics.Length == 0) diagnostics = LocalizedText.Get(key);
        return key == "git.authentication"
            ? new OperationFailedAppException(diagnostics, "git_authentication", 403)
            : new OperationFailedAppException(diagnostics, "git_operation_failed");
    }

    public static OperationFailedAppException FromCommand(GitCommandResult result) =>
        From(new LimitedGitOutput(result.ExitCode, result.Output, false) { Error = result.Error });
}
