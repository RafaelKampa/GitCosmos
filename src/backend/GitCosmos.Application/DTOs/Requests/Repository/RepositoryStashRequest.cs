namespace GitCosmos.Application.DTOs.Requests.Repository;
public record RepositoryStashRequest(int RepositoryId, int WorkspaceId = 0);
public record RepositoryStashFilesRequest(int RepositoryId, string Sha, int WorkspaceId = 0);
