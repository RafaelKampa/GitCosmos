using GitCosmos.Application.Common;
using GitCosmos.Application.DTOs.Requests.Repository;
using GitCosmos.Application.Interfaces.Git;
using GitCosmos.Application.Interfaces.Services;
using GitCosmos.Application.UseCases.Repositories;
using GitCosmos.Domain.Interfaces.Repositories;
namespace GitCosmos.Application.Services;
public class RepositoryAdvancedService(IRepositoryCatalogRepository catalog,IWorkspaceRepository workspaces,IRepositoryLinkRepository links,IRepositoryAdvanced git):IRepositoryAdvancedService
{
    private readonly RepositoryAdvancedUseCase useCase=new(catalog,workspaces,links,git);
    public Task<CustomResponse<AdvancedInfo>> ReadAsync(RepositoryAdvancedRequest request,CancellationToken ct)=>useCase.ReadAsync(request,ct);
    public Task<CustomResponse<AdvancedPlan>> PrepareAsync(RepositoryAdvancedRequest request,CancellationToken ct)=>useCase.PrepareAsync(request,ct);
    public Task<CustomResponse<AdvancedResult>> ExecuteAsync(ExecuteRepositoryAdvancedRequest request,CancellationToken ct)=>useCase.ExecuteAsync(request,ct);
}
