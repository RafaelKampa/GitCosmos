namespace GitCosmos.Application.DTOs.Requests.Repository;
public record RepositoryConsoleRequest(int RepositoryId, int WorkspaceId = 0, string Tool = "", string SubmodulePath = "");
