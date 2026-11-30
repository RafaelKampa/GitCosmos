namespace GitCosmos.Application.DTOs.Requests.Repository;

public record InitializeRepositoryRequest(string LocalPath, string Branch = "main", int WorkspaceId = 0);
