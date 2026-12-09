namespace GitCosmos.Application.DTOs.Responses.Profile;

public sealed record GitHubLoginResponse(Guid SessionId, string UserCode, string VerificationUri, DateTimeOffset ExpiresAt, int Interval);
public sealed record GitHubLoginStatus(string State, int Interval, GitAccountResponse? Account = null);
