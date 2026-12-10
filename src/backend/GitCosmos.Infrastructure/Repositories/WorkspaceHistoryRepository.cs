using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using GitCosmos.Application.Common;
using GitCosmos.Application.Interfaces.Git;
using GitCosmos.Application.Interfaces.Repositories;
using GitCosmos.Domain.Entities;
using GitCosmos.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;
namespace GitCosmos.Infrastructure.Repositories;

public class WorkspaceHistoryRepository(GitCosmosDbContext db, IWorkspaceHistoryIndexReader reader) : IWorkspaceHistoryRepository
{
    private static readonly SemaphoreSlim Gate = new(1, 1);
    public async Task<WorkspaceBatchPreferences> GetPreferencesAsync(CancellationToken ct)
    {
        var value = await db.WorkspaceHistoryPreferences.AsNoTracking().SingleOrDefaultAsync(x => x.Id == 1, ct);
        return value is null ? new() : new(value.Minutes, value.SimilarityPercent);
    }
    public async Task SavePreferencesAsync(WorkspaceBatchPreferences preferences, CancellationToken ct)
    {
        var value = await db.WorkspaceHistoryPreferences.FindAsync([1], ct);
        if (value is null) { value = new(); db.WorkspaceHistoryPreferences.Add(value); }
        value.Minutes = preferences.Minutes; value.SimilarityPercent = preferences.SimilarityPercent;
        await db.SaveChangesAsync(ct);
    }
    public async Task<WorkspaceHistoryBatches> RefreshAsync(int workspaceId, CancellationToken ct, IReadOnlyList<WorkspaceBatchIdentity>? selection = null)
    {
        await Gate.WaitAsync(ct);
        try { return await RefreshCore(workspaceId, ct, selection); }
        finally { Gate.Release(); }
    }
    private async Task<WorkspaceHistoryBatches> RefreshCore(int workspaceId, CancellationToken ct, IReadOnlyList<WorkspaceBatchIdentity>? selection)
    {
        var sources = await db.WorkspaceRepositories.AsNoTracking().Where(x => x.WorkspaceId == workspaceId).Select(x => x.GitRepository).OrderBy(x => x.Id).ToListAsync(ct);
        var policy = await GetPreferencesAsync(ct);
        var membership = string.Join(',', sources.Select(x => x.Id)) + $"|{policy.Minutes}|{policy.SimilarityPercent}|dice-author-email-v2";
        var checkpoints = await db.WorkspaceHistoryCheckpoints.Where(x => x.WorkspaceId == workspaceId).ToListAsync(ct);
        var regroup = checkpoints.Count != sources.Count || checkpoints.Any(x => x.Membership != membership);
        var updates = new List<(int RepositoryId, HistoryIndexDelta Delta)>();
        foreach (var group in sources.Chunk(3))
        {
            var deltas = await Task.WhenAll(group.Select(async source =>
            {
                var checkpoint = checkpoints.SingleOrDefault(x => x.RepositoryId == source.Id);
                return (source.Id, await reader.ReadAsync(source.LocalPath, checkpoint is null ? [] : JsonSerializer.Deserialize<string[]>(checkpoint.Tips)!, ct));
            }));
            updates.AddRange(deltas);
        }
        // Git reads happen before the write transaction. Cursors and membership updates commit atomically.
        await using var transaction = await db.Database.BeginTransactionAsync(ct);
        var added = new List<WorkspaceHistoryCommit>();
        foreach (var (repositoryId, delta) in updates)
        {
            if (delta.Rebuilt)
            {
                foreach (var entry in db.ChangeTracker.Entries<WorkspaceHistoryCommit>().Where(x => x.Entity.WorkspaceId == workspaceId && x.Entity.RepositoryId == repositoryId).ToArray()) entry.State = EntityState.Detached;
                await db.WorkspaceHistoryCommits.Where(x => x.WorkspaceId == workspaceId && x.RepositoryId == repositoryId).ExecuteDeleteAsync(ct);
                regroup = true;
            }
            foreach (var commit in delta.Commits)
            {
                var value = new WorkspaceHistoryCommit { WorkspaceId = workspaceId, RepositoryId = repositoryId, Sha = commit.Sha,
                    Timestamp = DateTimeOffset.Parse(commit.AuthoredAt, System.Globalization.CultureInfo.InvariantCulture).ToUnixTimeSeconds(), Metadata = JsonSerializer.Serialize(commit) };
                added.Add(value); db.WorkspaceHistoryCommits.Add(value);
            }
            var checkpoint = checkpoints.SingleOrDefault(x => x.RepositoryId == repositoryId);
            if (checkpoint is null) { checkpoint = new() { WorkspaceId = workspaceId, RepositoryId = repositoryId }; db.WorkspaceHistoryCheckpoints.Add(checkpoint); }
            checkpoint.Tips = JsonSerializer.Serialize(delta.Tips); checkpoint.Membership = membership;
            if (delta.Rebuilt || delta.LastCommitSha.Length > 0) checkpoint.LastCommitSha = delta.LastCommitSha;
        }
        await db.SaveChangesAsync(ct);
        var repositoryIds = sources.Select(x => x.Id).ToArray();
        var native = await (from commit in db.WorkspaceHistoryCommits
                            join member in db.BatchCommitMembers on new { commit.RepositoryId, commit.Sha } equals new { member.RepositoryId, member.Sha }
                            where commit.WorkspaceId == workspaceId && repositoryIds.Contains(commit.RepositoryId) && (commit.Inferred || commit.BatchCommitId != member.BatchCommitId)
                            select new { Commit = commit, member.BatchCommitId }).ToListAsync(ct);
        foreach (var member in native)
        {
            var commit = member.Commit;
            regroup |= commit.Inferred; commit.BatchCommitId = member.BatchCommitId; commit.Inferred = false;
        }
        if (regroup)
        {
            var all = await db.WorkspaceHistoryCommits.Where(x => x.WorkspaceId == workspaceId).ToListAsync(ct);
            foreach (var commit in all.Where(x => x.Inferred)) { commit.BatchCommitId = null; commit.Inferred = false; }
            Infer(all, all, policy, ct);
        }
        else
        {
            // Compare only new commits and their temporal neighbours. Existing pairs are not rescanned.
            foreach (var value in added.OrderBy(x => x.Timestamp).ThenBy(x => x.RepositoryId).ThenBy(x => x.Sha, StringComparer.Ordinal))
            {
                var window = policy.Minutes * 60L;
                var candidates = await db.WorkspaceHistoryCommits.Where(x => x.WorkspaceId == workspaceId && x.Timestamp >= value.Timestamp - window && x.Timestamp <= value.Timestamp + window).ToListAsync(ct);
                var neighbourBatchIds = candidates.Where(x => x.Inferred).Select(x => x.BatchCommitId).Distinct().ToArray();
                if (neighbourBatchIds.Length > 0) candidates.AddRange(await db.WorkspaceHistoryCommits.Where(x => x.WorkspaceId == workspaceId && x.Inferred && neighbourBatchIds.Contains(x.BatchCommitId)).ToListAsync(ct));
                Infer([value], candidates.Distinct().ToList(), policy, ct);
            }
        }
        await db.SaveChangesAsync(ct);
        // Return only batches intersecting the displayed commits, including complete members across page boundaries.
        var selectedShas = selection?.Select(x => x.Sha).Distinct().ToArray() ?? [];
        var selected = await db.WorkspaceHistoryCommits.AsNoTracking().Where(x => x.WorkspaceId == workspaceId && x.BatchCommitId != null && selectedShas.Contains(x.Sha)).ToListAsync(ct);
        var identities = selection?.Select(value => (value.RepositoryId, value.Sha)).ToHashSet() ?? [];
        var batchIds = selected.Where(x => identities.Contains((x.RepositoryId, x.Sha))).Select(x => x.BatchCommitId).Distinct().ToArray();
        var grouped = await db.WorkspaceHistoryCommits.AsNoTracking().Where(x => x.WorkspaceId == workspaceId && batchIds.Contains(x.BatchCommitId)).ToListAsync(ct);
        var batches = grouped.GroupBy(x => x.BatchCommitId!.Value).Where(group => !group.First().Inferred || group.Select(x => x.RepositoryId).Distinct().Count() > 1)
            .Select(group => new WorkspaceCommitBatch(group.Key, group.First().Inferred, group.OrderBy(x => x.RepositoryId).Select(x => new WorkspaceBatchMember(x.RepositoryId, JsonSerializer.Deserialize<GitCommit>(x.Metadata)!)).ToArray())).ToArray();
        await transaction.CommitAsync(ct);
        return new(batches);
    }
    private static void Infer(IReadOnlyList<WorkspaceHistoryCommit> incoming, IReadOnlyList<WorkspaceHistoryCommit> candidates, WorkspaceBatchPreferences policy, CancellationToken ct)
    {
        var metadata = new Dictionary<WorkspaceHistoryCommit, GitCommit>();
        var ordered = candidates.OrderBy(x => x.Timestamp).ThenBy(x => x.RepositoryId).ThenBy(x => x.Sha, StringComparer.Ordinal).ToArray();
        var memberships = candidates.Where(x => x.BatchCommitId.HasValue).GroupBy(x => x.BatchCommitId!.Value).ToDictionary(group => group.Key, group => group.ToArray());
        int LowerBound(long timestamp)
        {
            var low = 0; var high = ordered.Length;
            while (low < high) { var middle = low + (high - low) / 2; if (ordered[middle].Timestamp < timestamp) low = middle + 1; else high = middle; }
            return low;
        }
        GitCommit Metadata(WorkspaceHistoryCommit value)
        {
            if (!metadata.TryGetValue(value, out var commit)) { commit = JsonSerializer.Deserialize<GitCommit>(value.Metadata)!; metadata[value] = commit; }
            return commit;
        }
        string Message(WorkspaceHistoryCommit value) => Metadata(value).Message;
        foreach (var value in incoming.OrderBy(x => x.Timestamp).ThenBy(x => x.RepositoryId).ThenBy(x => x.Sha, StringComparer.Ordinal))
        {
            ct.ThrowIfCancellationRequested();
            if (value.BatchCommitId is not null || string.IsNullOrWhiteSpace(Message(value))) continue;
            var group = new List<WorkspaceHistoryCommit> { value };
            var window = policy.Minutes * 60L;
            for (var index = LowerBound(value.Timestamp - window); index < ordered.Length && ordered[index].Timestamp <= value.Timestamp + window; index++)
            {
                var candidate = ordered[index];
                if (candidate == value || string.IsNullOrWhiteSpace(Message(candidate)) || (candidate.BatchCommitId is not null && !candidate.Inferred)) continue;
                var members = candidate.BatchCommitId is { } id ? memberships[id] : [candidate];
                if (members.Any(member => group.Any(existing => existing.RepositoryId == member.RepositoryId))) continue;
                if (members.Any(member => group.Any(existing => Math.Abs(existing.Timestamp - member.Timestamp) > policy.Minutes * 60L || !WorkspaceCommitMatching.SameAuthor(Metadata(existing), Metadata(member)) || WorkspaceCommitMatching.Similarity(Message(existing), Message(member)) < policy.SimilarityPercent / 100d))) continue;
                group.AddRange(members);
            }
            if (group.Count < 2) continue;
            var existingId = group.FirstOrDefault(x => x.BatchCommitId.HasValue)?.BatchCommitId;
            var batchId = existingId ?? new Guid(SHA256.HashData(Encoding.UTF8.GetBytes(value.WorkspaceId + ":" + string.Join('|', group.OrderBy(x => x.RepositoryId).Select(x => x.RepositoryId + ":" + x.Sha))))[..16]);
            foreach (var member in group) { member.BatchCommitId = batchId; member.Inferred = true; }
            memberships[batchId] = group.ToArray();
        }
    }
}
