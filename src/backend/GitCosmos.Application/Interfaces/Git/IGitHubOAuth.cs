using GitCosmos.Domain.Entities;
namespace GitCosmos.Application.Interfaces.Git;

public sealed record GitHubDeviceCode(string DeviceCode, string UserCode, int ExpiresIn, int Interval)
{
    public override string ToString() => "GitHub device authorization [redacted]";
}
public sealed record GitHubOAuthToken(string AccessToken, string RefreshToken, DateTimeOffset? ExpiresAt, DateTimeOffset? RefreshExpiresAt)
{
    public override string ToString() => "GitHub OAuth credential [redacted]";
}
public sealed record GitHubOAuthResult(string State, GitHubOAuthToken? Token = null);
public sealed record GitHubIdentity(string Id, string Login);
public interface IGitHubOAuthClient
{
    Task<GitHubDeviceCode> BeginAsync(CancellationToken ct);
    Task<GitHubOAuthResult> PollAsync(string deviceCode, CancellationToken ct);
    Task<GitHubOAuthToken> RefreshAsync(string refreshToken, CancellationToken ct);
    Task<GitHubIdentity> IdentifyAsync(string accessToken, CancellationToken ct);
}
public interface IGitAccountTokens
{
    Task<string?> ReadAsync(GitAccount account, CancellationToken ct);
    Task DeleteAsync(string key, CancellationToken ct);
}
