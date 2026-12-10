using GitCosmos.Application.Common;
using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.Common.Localization;
using GitCosmos.Application.Interfaces.Repositories;
using GitCosmos.Domain.Interfaces.Repositories;
namespace GitCosmos.Application.UseCases.Workspaces;

public class WorkspaceHistoryUseCase(IWorkspaceRepository workspaces, IWorkspaceHistoryRepository history)
{
    public async Task<CustomResponse<WorkspaceHistoryBatches>> GetAsync(int workspaceId, CancellationToken ct, IReadOnlyList<WorkspaceBatchIdentity>? selection = null)
    {
        if (!await workspaces.ExistsAsync(workspaceId, ct)) throw new NotFoundAppException(LocalizedText.Get("workspace.not_found"));
        if (selection is { Count: > 10000 } || selection?.Any(value => value is null || value.RepositoryId <= 0 || value.Sha is not { Length: 40 or 64 } || !value.Sha.All(Uri.IsHexDigit)) == true)
            throw new ValidationAppException(LocalizedText.Get("history.invalid"));
        return CustomResponse<WorkspaceHistoryBatches>.Ok(await history.RefreshAsync(workspaceId, ct, selection));
    }
    public async Task<CustomResponse<WorkspaceBatchPreferences>> GetPreferencesAsync(CancellationToken ct) => CustomResponse<WorkspaceBatchPreferences>.Ok(await history.GetPreferencesAsync(ct));
    public async Task<CustomResponse<WorkspaceBatchPreferences>> SavePreferencesAsync(WorkspaceBatchPreferences value, CancellationToken ct)
    {
        if (value.Minutes is < 0 or > 60 || value.SimilarityPercent is < 0 or > 100) throw new ValidationAppException(LocalizedText.Get("workspace.batch_preferences"));
        await history.SavePreferencesAsync(value, ct); return CustomResponse<WorkspaceBatchPreferences>.Ok(value);
    }
}
