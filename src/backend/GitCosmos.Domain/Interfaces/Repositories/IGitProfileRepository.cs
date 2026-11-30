using GitCosmos.Domain.Entities;
namespace GitCosmos.Domain.Interfaces.Repositories;

public interface IGitProfileRepository
{
    Task<IReadOnlyList<GitProfile>> GetAllAsync(CancellationToken ct);
    Task<GitProfile?> FindAsync(int id, CancellationToken ct);
    Task<GitProfile> SaveAsync(GitProfile profile, CancellationToken ct);
    Task DeleteAsync(GitProfile profile, CancellationToken ct);
    Task<GitProfileBinding?> GetBindingAsync(int repositoryId, int workspaceId, CancellationToken ct);
    Task SetBindingAsync(GitProfileBinding binding, CancellationToken ct);
}
