using GitCosmos.Application.Common;
using GitCosmos.Application.Interfaces.FileSystem;
using GitCosmos.Application.DTOs.Requests.Repository;
using GitCosmos.Application.Validators;
using GitCosmos.Application.Validators.Repository;
using GitCosmos.Domain.Interfaces.Repositories;

namespace GitCosmos.Application.UseCases.Repositories;

public class RepositoryWatchUseCase(IRepositoryCatalogRepository catalog, IRepositoryChangeMonitor monitor)
{
    public async Task<CustomResponse<RepositoryUpdates>> GetUpdatesAsync(string? session, long cursor, CancellationToken cancellationToken = default)
    {
        new RepositoryWatchRequestValidator().ValidateAndThrowApp(new(session, cursor));
        var snapshot = await catalog.GetAsync(cancellationToken);
        monitor.Synchronize(snapshot.Repositories.Select(item => new RepositoryWatchRoot(item.Id, item.LocalPath)).ToArray());
        return CustomResponse<RepositoryUpdates>.Ok(await monitor.WaitAsync(session, cursor, cancellationToken));
    }
}
