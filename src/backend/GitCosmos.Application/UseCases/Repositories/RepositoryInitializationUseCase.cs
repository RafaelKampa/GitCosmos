using GitCosmos.Application.Common;
using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.Common.Localization;
using GitCosmos.Application.DTOs.Requests.Repository;
using GitCosmos.Application.Interfaces.Git;
using GitCosmos.Domain.Entities;
using GitCosmos.Domain.Interfaces.Repositories;
namespace GitCosmos.Application.UseCases.Repositories;

public class RepositoryInitializationUseCase(IRepositoryInitializer initializer, IRepositoryCatalogRepository catalog, IWorkspaceRepository workspaces, IRepositoryLinkRepository links)
{
    public async Task<CustomResponse<int>> InitializeAsync(InitializeRepositoryRequest request, CancellationToken ct)
    {
        if (request.WorkspaceId < 0 || request.LocalPath is null || request.LocalPath.Length > 32767) throw new ValidationAppException(LocalizedText.Get("init.invalid"));
        if (request.WorkspaceId > 0 && !await workspaces.ExistsAsync(request.WorkspaceId, ct)) throw new NotFoundAppException(LocalizedText.Get("workspace.not_found"));
        var root = await initializer.InitializeAsync(request.LocalPath, request.Branch, ct); var candidate = new GitRepository { Name = root.Name, LocalPath = root.LocalPath, PathKey = root.LocalPath.ToUpperInvariant() };
        try
        {
            if (request.WorkspaceId > 0) { var result = await links.AddAsync(request.WorkspaceId, candidate, ct); if (result.Repository == null) throw new InvalidOperationException(); return CustomResponse<int>.Ok(result.Repository.Id); }
            return CustomResponse<int>.Ok((await catalog.RegisterAsync(candidate, ct)).Repository.Id);
        }
        catch (Exception cause) when (cause is not OperationCanceledException) { throw new OperationFailedAppException(LocalizedText.Get("init.registration_failed")); }
    }
}
