using System.Text.Json;
using GitCosmos.Application.Interfaces.Git;
namespace GitCosmos.Application.Common.Profiles;

// Serialized only inside the OS credential vault, never in DTOs/database/logs.
public sealed record GitHubStoredCredential(GitHubOAuthToken Token, string SubjectId, string Login)
{
    public const string Prefix = "gitcosmos-github-oauth:";
    public string Encode() => Prefix + JsonSerializer.Serialize(this);
    public override string ToString() => "GitHub stored credential [redacted]";
}
