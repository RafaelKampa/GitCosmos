using GitCosmos.Application.Interfaces.Git;
namespace GitCosmos.Application.Interfaces.Repositories;

public record WorkspaceBatchMember(int RepositoryId, GitCommit Commit);
public record WorkspaceCommitBatch(Guid BatchCommitId, bool Inferred, IReadOnlyList<WorkspaceBatchMember> Members);
public record WorkspaceHistoryBatches(IReadOnlyList<WorkspaceCommitBatch> Batches);
public record WorkspaceBatchPreferences(int Minutes = 5, int SimilarityPercent = 80);
public record WorkspaceBatchIdentity(int RepositoryId, string Sha);
public record WorkspaceBatchQuery(int WorkspaceId, WorkspaceBatchIdentity[] Commits);
public interface IWorkspaceHistoryRepository
{
    Task<WorkspaceHistoryBatches> RefreshAsync(int workspaceId, CancellationToken ct, IReadOnlyList<WorkspaceBatchIdentity>? selection = null);
    Task<WorkspaceBatchPreferences> GetPreferencesAsync(CancellationToken ct);
    Task SavePreferencesAsync(WorkspaceBatchPreferences preferences, CancellationToken ct);
}
