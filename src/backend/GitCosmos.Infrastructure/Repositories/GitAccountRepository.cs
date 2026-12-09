using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.Common.Localization;
using GitCosmos.Domain.Entities;
using GitCosmos.Domain.Interfaces.Repositories;
using GitCosmos.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;
namespace GitCosmos.Infrastructure.Repositories;

public class GitAccountRepository(GitCosmosDbContext db) : IGitAccountRepository
{
    public async Task<IReadOnlyList<GitAccount>> GetAllAsync(CancellationToken ct) => await db.GitAccounts.AsNoTracking().Where(x => x.Active).OrderBy(x => x.Name).ToListAsync(ct);
    public Task<GitAccount?> FindAsync(int id, CancellationToken ct) => db.GitAccounts.SingleOrDefaultAsync(x => x.Id == id && x.Active, ct);
    public async Task<GitAccount> SaveAsync(GitAccount account, CancellationToken ct)
    {
        if (account.Id == 0) db.GitAccounts.Add(account);
        try { await db.SaveChangesAsync(ct); }
        catch (DbUpdateConcurrencyException) { throw new ConflictAppException(LocalizedText.Get("profile.stale")); }
        return account;
    }
    public async Task DeleteAsync(GitAccount account, CancellationToken ct)
    {
        if (await db.GitProfiles.AnyAsync(x => x.GitAccountId == account.Id && x.Active, ct)) throw new ConflictAppException(LocalizedText.Get("profile.in_use"));
        account.Deactivate(); account.Revision = Guid.NewGuid().ToString("N"); await SaveAsync(account, ct);
    }
}
