using GitCosmos.Application.Common;
using GitCosmos.Application.DTOs.Requests.Repository;
using GitCosmos.Application.Interfaces.FileSystem;
using GitCosmos.Application.Interfaces.Git;
using GitCosmos.Application.Interfaces.Services;
using GitCosmos.Application.UseCases.Repositories;
using GitCosmos.Domain.Interfaces.Repositories;
namespace GitCosmos.Application.Services;
public class RepositoryConsoleService(IRepositoryCatalogRepository catalog, IWorkspaceRepository workspaces, IRepositoryLinkRepository links, IGitRepositoryInspector inspector, IRepositoryConsole console, IRepositoryBranches? branches = null) : IRepositoryConsoleService
{
    private readonly RepositoryConsoleUseCase _useCase = new(catalog, workspaces, links, inspector, console, branches);
    public Task<CustomResponse<IReadOnlyList<RepositoryConsoleTool>>> ToolsAsync(RepositoryConsoleRequest request, CancellationToken ct) => _useCase.ToolsAsync(request, ct);
    public Task<CustomResponse<bool>> OpenAsync(RepositoryConsoleRequest request, CancellationToken ct) => _useCase.OpenAsync(request, ct);
    public Task<CustomResponse<bool>> RevealAsync(RepositoryConsoleRequest request, CancellationToken ct) => _useCase.RevealAsync(request, ct);
}
