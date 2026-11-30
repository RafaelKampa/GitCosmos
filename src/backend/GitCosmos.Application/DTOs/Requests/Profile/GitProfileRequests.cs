namespace GitCosmos.Application.DTOs.Requests.Profile;

public record SaveGitProfileRequest(int Id, string Name, string AuthorName, string AuthorEmail, string Authentication = "system", string Host = "", string Username = "", string SshKeyPath = "", string Revision = "");
public record GitProfileScopeRequest(int RepositoryId = 0, int WorkspaceId = 0);
public record BindGitProfileRequest(int RepositoryId, int WorkspaceId, string Mode, int? ProfileId = null);
