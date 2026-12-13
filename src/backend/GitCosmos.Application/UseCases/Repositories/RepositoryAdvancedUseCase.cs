using GitCosmos.Application.Common;
using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.Common.Localization;
using GitCosmos.Application.DTOs.Requests.Repository;
using GitCosmos.Application.Interfaces.Git;
using GitCosmos.Application.Validators;
using GitCosmos.Application.Validators.Repository;
using GitCosmos.Domain.Interfaces.Repositories;
namespace GitCosmos.Application.UseCases.Repositories;
public class RepositoryAdvancedUseCase(IRepositoryCatalogRepository catalog, IWorkspaceRepository workspaces, IRepositoryLinkRepository links, IRepositoryAdvanced git)
{
    private async Task<string> Root(RepositoryAdvancedRequest request, CancellationToken ct)
    {
        new RepositoryAdvancedRequestValidator().ValidateAndThrowApp(request);
        if(request.WorkspaceId == 0) return (await catalog.FindAsync(request.RepositoryId,ct) ?? throw Missing()).LocalPath;
        if(!await workspaces.ExistsAsync(request.WorkspaceId,ct)) throw Missing();
        return (await links.GetAllAsync(request.WorkspaceId,ct)).SingleOrDefault(repo=>repo.Id==request.RepositoryId)?.LocalPath ?? throw Missing();
    }
    private static NotFoundAppException Missing()=>new(LocalizedText.Get("repository.link_not_found"));
    public async Task<CustomResponse<AdvancedInfo>> ReadAsync(RepositoryAdvancedRequest request,CancellationToken ct)=>CustomResponse<AdvancedInfo>.Ok(await git.ReadAsync(await Root(request,ct),request,ct));
    public async Task<CustomResponse<AdvancedPlan>> PrepareAsync(RepositoryAdvancedRequest request,CancellationToken ct)=>CustomResponse<AdvancedPlan>.Ok(await git.PrepareAsync(await Root(request,ct),request,ct));
    public async Task<CustomResponse<AdvancedResult>> ExecuteAsync(ExecuteRepositoryAdvancedRequest request,CancellationToken ct)
    {
        if(request.Request is null || request.Token is not {Length:64} || !request.Token.All(Uri.IsHexDigit)) throw new ValidationAppException(LocalizedText.Get("advanced.invalid"));
        return CustomResponse<AdvancedResult>.Ok(await git.ExecuteAsync(await Root(request.Request,ct),request,ct));
    }
}
