using GitCosmos.Application.Common;
using GitCosmos.Application.Interfaces.FileSystem;

namespace GitCosmos.Application.Interfaces.Services;

public interface IRepositoryWatchService
{
    Task<CustomResponse<RepositoryUpdates>> GetUpdatesAsync(string? session, long cursor, CancellationToken cancellationToken = default);
}
