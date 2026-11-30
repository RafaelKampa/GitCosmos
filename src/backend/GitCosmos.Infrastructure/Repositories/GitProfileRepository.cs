using GitCosmos.Domain.Entities;
using GitCosmos.Domain.Interfaces.Repositories;
using GitCosmos.Infrastructure.Data;
using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.Common.Localization;
using Microsoft.EntityFrameworkCore;
namespace GitCosmos.Infrastructure.Repositories;

public class GitProfileRepository(GitCosmosDbContext db) : IGitProfileRepository
{
    public async Task<IReadOnlyList<GitProfile>> GetAllAsync(CancellationToken ct) => await db.GitProfiles.AsNoTracking().Where(x => x.Active).OrderBy(x => x.NameKey).ToListAsync(ct);
    public Task<GitProfile?> FindAsync(int id, CancellationToken ct) => db.GitProfiles.SingleOrDefaultAsync(x => x.Id == id && x.Active, ct);
    public async Task<GitProfile> SaveAsync(GitProfile profile, CancellationToken ct) { if (profile.Id == 0) db.GitProfiles.Add(profile); await Save(ct); return profile; }
    public async Task DeleteAsync(GitProfile profile, CancellationToken ct)
    {
        if (await db.GitProfileBindings.AnyAsync(x => x.GitProfileId == profile.Id && (x.GitRepositoryId != null || db.Workspaces.Any(w => w.Id == x.WorkspaceId && w.Active)), ct)) throw new ConflictAppException(LocalizedText.Get("profile.in_use"));
        profile.Deactivate(); profile.Revision = Guid.NewGuid().ToString("N"); await Save(ct);
    }
    public Task<GitProfileBinding?> GetBindingAsync(int repositoryId, int workspaceId, CancellationToken ct) => workspaceId > 0 ? db.GitProfileBindings.SingleOrDefaultAsync(x => x.WorkspaceId == workspaceId, ct) : db.GitProfileBindings.SingleOrDefaultAsync(x => x.GitRepositoryId == repositoryId, ct);
    public async Task SetBindingAsync(GitProfileBinding binding, CancellationToken ct)
    {
        var old = await GetBindingAsync(binding.GitRepositoryId ?? 0, binding.WorkspaceId ?? 0, ct);
        if (binding.Mode == "inherit") { if (old != null) db.GitProfileBindings.Remove(old); }
        else if (old == null) db.GitProfileBindings.Add(binding);
        else { old.Mode = binding.Mode; old.GitProfileId = binding.GitProfileId; old.Revision = Guid.NewGuid().ToString("N"); old.RefreshUpdatedAt(); }
        await Save(ct);
    }
    private async Task Save(CancellationToken ct) { try { await db.SaveChangesAsync(ct); } catch (DbUpdateConcurrencyException) { throw new ConflictAppException(LocalizedText.Get("profile.stale")); } }
}
