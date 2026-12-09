using GitCosmos.Application.DTOs.Responses.Repository;
namespace GitCosmos.Application.Interfaces.Repositories;

public interface IOperationHistoryRepository
{
    Task SaveAsync(OperationSnapshot snapshot, string requestHash, CancellationToken ct);
    Task<(OperationSnapshot Snapshot, string Hash)?> FindAsync(Guid id, CancellationToken ct);
    Task<IReadOnlyList<OperationSnapshot>> ListAsync(int skip, int take, CancellationToken ct);
    Task RecoverAsync(CancellationToken ct);
    Task PruneAsync(CancellationToken ct);
}
