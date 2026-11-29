using GitCosmos.Application.Common;
using GitCosmos.Application.Interfaces.FileSystem;
using GitCosmos.Application.Interfaces.Services;
using GitCosmos.Application.UseCases.Repositories;
using GitCosmos.Domain.Interfaces.Repositories;

namespace GitCosmos.Application.Services;

public class RepositoryWatchService(IRepositoryCatalogRepository catalog, IRepositoryChangeMonitor monitor) : IRepositoryWatchService
{
    private readonly RepositoryWatchUseCase _useCase = new(catalog, monitor);
    public Task<CustomResponse<RepositoryUpdates>> GetUpdatesAsync(string? session, long cursor, CancellationToken cancellationToken = default) => _useCase.GetUpdatesAsync(session, cursor, cancellationToken);
}
