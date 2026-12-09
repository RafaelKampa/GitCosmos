namespace GitCosmos.Application.DTOs.Requests.Profile;

public sealed record GitHubLoginRequest(string Name, int AccountId = 0, string Revision = "");
public sealed record GitHubLoginSessionRequest(Guid SessionId);
