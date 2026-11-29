using GitCosmos.Application.Common;
using GitCosmos.Application.DTOs.Requests.Repository;
using GitCosmos.Application.Interfaces.Git;
using GitCosmos.Application.Interfaces.Services;
using GitCosmos.Application.UseCases.Repositories;
using GitCosmos.Domain.Interfaces.Repositories;
namespace GitCosmos.Application.Services;
public class RepositoryStashService(IRepositoryCatalogRepository catalog, IWorkspaceRepository workspaces, IRepositoryLinkRepository links, IRepositoryStashReader reader) : IRepositoryStashService
{
    private readonly RepositoryStashUseCase _useCase = new(catalog, workspaces, links, reader);
    public Task<CustomResponse<GitStashList>> ReadAsync(RepositoryStashRequest request, CancellationToken ct) => _useCase.ReadAsync(request, ct);
    public Task<CustomResponse<IReadOnlyList<GitStashFile>>> ReadFilesAsync(RepositoryStashFilesRequest request, CancellationToken ct) => _useCase.ReadFilesAsync(request, ct);
}
