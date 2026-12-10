using GitCosmos.Application.Common;
using GitCosmos.Application.Interfaces.Repositories;
using GitCosmos.Application.Interfaces.Services;
using GitCosmos.Application.UseCases.Workspaces;
using GitCosmos.Domain.Interfaces.Repositories;
namespace GitCosmos.Application.Services;

public class WorkspaceHistoryService(IWorkspaceRepository workspaces, IWorkspaceHistoryRepository history) : IWorkspaceHistoryService
{
    private readonly WorkspaceHistoryUseCase useCase = new(workspaces, history);
    public Task<CustomResponse<WorkspaceHistoryBatches>> GetAsync(int workspaceId, CancellationToken ct, IReadOnlyList<WorkspaceBatchIdentity>? selection = null) => useCase.GetAsync(workspaceId, ct, selection);
    public Task<CustomResponse<WorkspaceBatchPreferences>> GetPreferencesAsync(CancellationToken ct) => useCase.GetPreferencesAsync(ct);
    public Task<CustomResponse<WorkspaceBatchPreferences>> SavePreferencesAsync(WorkspaceBatchPreferences preferences, CancellationToken ct) => useCase.SavePreferencesAsync(preferences, ct);
}
