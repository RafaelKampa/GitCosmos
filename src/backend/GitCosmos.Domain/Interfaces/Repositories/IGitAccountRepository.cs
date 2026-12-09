using GitCosmos.Domain.Entities;
namespace GitCosmos.Domain.Interfaces.Repositories;

public interface IGitAccountRepository
{
    Task<IReadOnlyList<GitAccount>> GetAllAsync(CancellationToken ct);
    Task<GitAccount?> FindAsync(int id, CancellationToken ct);
    Task<GitAccount> SaveAsync(GitAccount account, CancellationToken ct);
    Task DeleteAsync(GitAccount account, CancellationToken ct);
}
