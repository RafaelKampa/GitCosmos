namespace GitCosmos.Application.DTOs.Requests.Repository;

public record CatalogAddRequest(string LocalPath);
public record CatalogCloneRequest(string RemoteUrl, string ParentPath, string? DestinationPath = null, int? ProfileId = null);
public record CatalogDiffRequest(int RepositoryId, string Path, string Area);
