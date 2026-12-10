using System.Text.Json;
using GitCosmos.Application.DTOs.Responses.Repository;
using GitCosmos.Application.Interfaces.Repositories;
using GitCosmos.Domain.Entities;
using GitCosmos.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;
namespace GitCosmos.Infrastructure.Repositories;

public class OperationHistoryRepository(GitCosmosDbContext db) : IOperationHistoryRepository
{
    public async Task SaveAsync(OperationSnapshot snapshot, string requestHash, CancellationToken ct)
    {
        var row = await db.OperationHistory.FindAsync([snapshot.Id], ct);
        if (row is null) { row = new OperationHistory { Id = snapshot.Id, RequestHash = requestHash }; db.OperationHistory.Add(row); }
        if (row.Revision > snapshot.Revision) return;
        row.Revision = snapshot.Revision; row.State = snapshot.State; row.CreatedAt = snapshot.CreatedAt; row.FinishedAt = snapshot.FinishedAt;
        var durable = snapshot with { Items = snapshot.Items.Select(item => item with { Diagnostic = null }).ToArray() };
        row.Snapshot = JsonSerializer.Serialize(durable);
        foreach (var item in durable.Items.Where(item => item.Operation == "commit" && item.State == "success" && item.ResultSha is { Length: 40 or 64 } sha && sha.All(Uri.IsHexDigit)))
        {
            var member = await db.BatchCommitMembers.FindAsync([item.RepositoryId, item.ResultSha!], ct);
            if (member is null) db.BatchCommitMembers.Add(new() { RepositoryId = item.RepositoryId, Sha = item.ResultSha!, BatchCommitId = snapshot.Id });
        }
        await db.SaveChangesAsync(ct);
    }
    public async Task<(OperationSnapshot Snapshot, string Hash)?> FindAsync(Guid id, CancellationToken ct)
    {
        var row = await db.OperationHistory.AsNoTracking().SingleOrDefaultAsync(x => x.Id == id, ct);
        return row is null ? null : (JsonSerializer.Deserialize<OperationSnapshot>(row.Snapshot)!, row.RequestHash);
    }
    public async Task<IReadOnlyList<OperationSnapshot>> ListAsync(int skip, int take, CancellationToken ct)
    {
        var active = await db.OperationHistory.AsNoTracking().Where(x => x.FinishedAt == null).Select(x => x.Snapshot).ToListAsync(ct);
        var terminal = await db.OperationHistory.AsNoTracking().Where(x => x.FinishedAt != null).OrderByDescending(x => x.CreatedAt).Skip(skip).Take(take).Select(x => x.Snapshot).ToListAsync(ct);
        return active.Concat(terminal).Select(json => JsonSerializer.Deserialize<OperationSnapshot>(json)!).OrderByDescending(x => x.CreatedAt).ToArray();
    }
    public async Task RecoverAsync(CancellationToken ct)
    {
        var rows = await db.OperationHistory.Where(x => x.FinishedAt == null).ToListAsync(ct);
        foreach (var row in rows)
        {
            var snapshot = JsonSerializer.Deserialize<OperationSnapshot>(row.Snapshot)!;
            var now = DateTimeOffset.UtcNow;
            var next = snapshot with { Revision = snapshot.Revision + 1, State = "interrupted", FinishedAt = now,
                Items = snapshot.Items.Select(item => item.State is "queued" or "running" ? item with { State = item.State == "running" ? "uncertain" : "cancelled", Code = item.State == "running" ? "interrupted" : "cancelled", FinishedAt = now } : item).ToArray() };
            row.Revision = next.Revision; row.State = next.State; row.FinishedAt = now; row.Snapshot = JsonSerializer.Serialize(next);
        }
        await db.SaveChangesAsync(ct);
    }
    public async Task PruneAsync(CancellationToken ct)
    {
        // Bound retained metadata: 30 days and at most 500 terminal executions. Never prune active work.
        var terminal = await db.OperationHistory.Where(x => x.FinishedAt != null).OrderByDescending(x => x.CreatedAt).ToListAsync(ct);
        db.OperationHistory.RemoveRange(terminal.Where((row, index) => index >= 500 || row.CreatedAt < DateTimeOffset.UtcNow.AddDays(-30)));
        await db.SaveChangesAsync(ct);
    }
}
