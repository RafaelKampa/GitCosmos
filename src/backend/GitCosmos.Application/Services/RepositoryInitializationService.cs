using GitCosmos.Application.Common;
using GitCosmos.Application.DTOs.Requests.Repository;
using GitCosmos.Application.Interfaces.Git;
using GitCosmos.Application.Interfaces.Services;
using GitCosmos.Application.UseCases.Repositories;
using GitCosmos.Domain.Interfaces.Repositories;
namespace GitCosmos.Application.Services;

public class RepositoryInitializationService(IRepositoryInitializer initializer, IRepositoryCatalogRepository catalog, IWorkspaceRepository workspaces, IRepositoryLinkRepository links) : IRepositoryInitializationService
{
    private readonly RepositoryInitializationUseCase useCase = new(initializer, catalog, workspaces, links);
    public Task<CustomResponse<int>> InitializeAsync(InitializeRepositoryRequest request, CancellationToken ct = default) => useCase.InitializeAsync(request, ct);
}
