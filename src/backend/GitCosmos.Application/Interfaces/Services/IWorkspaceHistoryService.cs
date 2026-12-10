using GitCosmos.Application.Common;
using GitCosmos.Application.Interfaces.Repositories;
namespace GitCosmos.Application.Interfaces.Services;

public interface IWorkspaceHistoryService
{
    Task<CustomResponse<WorkspaceHistoryBatches>> GetAsync(int workspaceId, CancellationToken ct, IReadOnlyList<WorkspaceBatchIdentity>? selection = null);
    Task<CustomResponse<WorkspaceBatchPreferences>> GetPreferencesAsync(CancellationToken ct);
    Task<CustomResponse<WorkspaceBatchPreferences>> SavePreferencesAsync(WorkspaceBatchPreferences preferences, CancellationToken ct);
}
