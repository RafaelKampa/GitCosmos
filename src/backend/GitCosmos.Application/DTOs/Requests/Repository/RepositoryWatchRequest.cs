namespace GitCosmos.Application.DTOs.Requests.Repository;

public record RepositoryWatchRequest(string? Session, long Cursor);
