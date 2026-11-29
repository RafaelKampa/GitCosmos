using GitCosmos.Application.Common;
using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.Common.Localization;
using GitCosmos.Application.DTOs.Requests.Repository;
using GitCosmos.Application.Interfaces.Git;
using GitCosmos.Application.Validators;
using GitCosmos.Application.Validators.Repository;
using GitCosmos.Domain.Interfaces.Repositories;
namespace GitCosmos.Application.UseCases.Repositories;
public class RepositoryStashUseCase(IRepositoryCatalogRepository catalog, IWorkspaceRepository workspaces, IRepositoryLinkRepository links, IRepositoryStashReader reader)
{
    private async Task<string> Root(RepositoryStashRequest request, CancellationToken ct)
    {
        new RepositoryStashRequestValidator().ValidateAndThrowApp(request); string root;
        if (request.WorkspaceId == 0) root = (await catalog.FindAsync(request.RepositoryId, ct) ?? throw Missing()).LocalPath;
        else
        {
            if (!await workspaces.ExistsAsync(request.WorkspaceId, ct)) throw new NotFoundAppException(LocalizedText.Get("workspace.not_found"));
            root = (await links.GetAllAsync(request.WorkspaceId, ct)).SingleOrDefault(repo => repo.Id == request.RepositoryId)?.LocalPath ?? throw Missing();
        }
        return root;
    }
    public async Task<CustomResponse<GitStashList>> ReadAsync(RepositoryStashRequest request, CancellationToken ct) => CustomResponse<GitStashList>.Ok(await reader.ReadAsync(await Root(request, ct), ct));
    public async Task<CustomResponse<IReadOnlyList<GitStashFile>>> ReadFilesAsync(RepositoryStashFilesRequest request, CancellationToken ct)
    {
        if (request.Sha is not { Length: 40 or 64 } || !request.Sha.All(Uri.IsHexDigit)) throw new ValidationAppException(LocalizedText.Get("history.invalid"));
        return CustomResponse<IReadOnlyList<GitStashFile>>.Ok(await reader.ReadFilesAsync(await Root(new(request.RepositoryId, request.WorkspaceId), ct), request.Sha, ct));
    }
    private static NotFoundAppException Missing() => new(LocalizedText.Get("repository.link_not_found"));
}
