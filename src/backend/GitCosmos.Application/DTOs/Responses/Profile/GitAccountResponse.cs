namespace GitCosmos.Application.DTOs.Responses.Profile;

public record GitAccountResponse(int Id, string Name, string Provider, string ServerUrl, string Username, string Revision, bool Connected);
public record GitHostedRepository(string Name, string CloneUrl, string WebUrl);
public record GitHostedRepositoryPage(IReadOnlyList<GitHostedRepository> Items, int Page, bool HasMore);
