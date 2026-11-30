namespace GitCosmos.Application.DTOs.Requests.Workspace;

public record CreateWorkspaceRequest(string Name, int[]? RepositoryIds = null);

