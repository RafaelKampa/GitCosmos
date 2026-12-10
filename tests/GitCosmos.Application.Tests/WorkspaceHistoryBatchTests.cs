using GitCosmos.API.Controllers;
using GitCosmos.Application.Common;
using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.Interfaces.Git;
using GitCosmos.Application.Interfaces.Repositories;
using GitCosmos.Application.Services;
using GitCosmos.Domain.Entities;
using GitCosmos.Domain.Interfaces.Repositories;
using GitCosmos.Infrastructure.Data;
using GitCosmos.Infrastructure.Repositories;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Moq;
namespace GitCosmos.Application.Tests;

public class WorkspaceHistoryBatchTests
{
    [Fact]
    public async Task IndexReadsUseAtMostThreeRepositoriesAtOnceBeforePersistingCheckpoints()
    {
        await using var f = new Fixture(); await f.Initialize();
        for (var id = 4; id <= 7; id++) f.Db.WorkspaceRepositories.Add(new() { WorkspaceId = 1, GitRepository = new() { Id = id, Name = "Repo" + id, LocalPath = "path" + id, PathKey = "PATH" + id } });
        await f.Db.SaveChangesAsync();
        var gates = Enumerable.Range(1, 7).ToDictionary(id => id, _ => new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously));
        var waves = Enumerable.Range(1, 3).Select(_ => new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously)).ToArray();
        var calls = 0; var active = 0; var maximum = 0;
        f.Reader.Setup(reader => reader.ReadAsync(It.IsAny<string>(), It.IsAny<string[]>(), It.IsAny<CancellationToken>()))
            .Returns(async (string path, string[] tips, CancellationToken ct) =>
            {
                var current = Interlocked.Increment(ref active); maximum = Math.Max(maximum, current);
                var count = Interlocked.Increment(ref calls);
                if (count is 3 or 6 or 7) waves[count == 3 ? 0 : count == 6 ? 1 : 2].TrySetResult();
                await gates[int.Parse(path[4..])].Task.WaitAsync(ct); Interlocked.Decrement(ref active);
                return new HistoryIndexDelta(tips, "", false, []);
            });
        var refresh = f.Repository.RefreshAsync(1, default);
        try
        {
            await waves[0].Task.WaitAsync(TimeSpan.FromSeconds(10)); Assert.Equal(3, calls); Assert.Empty(await f.Db.WorkspaceHistoryCheckpoints.ToListAsync());
            for (var id = 1; id <= 3; id++) gates[id].TrySetResult();
            await waves[1].Task.WaitAsync(TimeSpan.FromSeconds(10)); Assert.Equal(6, calls);
            for (var id = 4; id <= 6; id++) gates[id].TrySetResult();
            await waves[2].Task.WaitAsync(TimeSpan.FromSeconds(10)); Assert.Equal(7, calls); gates[7].TrySetResult();
            await refresh; Assert.Equal(3, maximum); Assert.Equal(7, await f.Db.WorkspaceHistoryCheckpoints.CountAsync());
        }
        finally { foreach (var gate in gates.Values) gate.TrySetResult(); await refresh; }
    }
    private static GitCommit Commit(char sha, int seconds = 0, string message = "feat: implement the product category filters") =>
        new(new string(sha, 40), [], "Author", "author@example.invalid", DateTimeOffset.UnixEpoch.AddSeconds(1_800_000_000 + seconds).ToString("O"), message, "refs/heads/main", message);
    [Theory]
    [InlineData("author@example.invalid", " AUTHOR@example.invalid ", true)]
    [InlineData("one@example.invalid", "two@example.invalid", false)]
    [InlineData("", "", false)]
    [InlineData(" ", "author@example.invalid", false)]
    [InlineData("author@example.invalid", "", false)]
    public void AuthorIdentityUsesNonemptyEmailRatherThanDisplayName(string left, string right, bool expected)
    {
        var first = Commit('a') with { Email = left };
        var second = Commit('b') with { Email = right, Author = "Another display name" };
        Assert.Equal(expected, WorkspaceCommitMatching.SameAuthor(first, second));
        Assert.Equal(expected, WorkspaceCommitMatching.SameAuthor(second, first));
    }
    private sealed class Fixture : IAsyncDisposable
    {
        public SqliteConnection Connection { get; } = new("Data Source=:memory:");
        public GitCosmosDbContext Db { get; }
        public Mock<IWorkspaceHistoryIndexReader> Reader { get; } = new();
        public WorkspaceHistoryRepository Repository { get; }
        private readonly Dictionary<string, Queue<HistoryIndexDelta>> updates = [];
        public Fixture()
        {
            Db = new(new DbContextOptionsBuilder<GitCosmosDbContext>().UseSqlite(Connection).Options); Repository = new(Db, Reader.Object);
            Reader.Setup(x => x.ReadAsync(It.IsAny<string>(), It.IsAny<string[]>(), It.IsAny<CancellationToken>()))
                .ReturnsAsync((string path, string[] tips, CancellationToken _) => updates.TryGetValue(path, out var values) && values.Count > 0 ? values.Dequeue() : new(tips, "", false, []));
        }
        public async Task Initialize()
        {
            await Connection.OpenAsync(); await Db.Database.EnsureCreatedAsync();
            Db.Workspaces.Add(new() { Id = 1, Name = "Test", NameKey = "TEST" });
            for (var id = 1; id <= 3; id++) Db.WorkspaceRepositories.Add(new() { WorkspaceId = 1, GitRepository = new() { Id = id, Name = "Repo" + id, LocalPath = "path" + id, PathKey = "PATH" + id } });
            await Db.SaveChangesAsync();
        }
        public void Add(int repository, bool rebuild, params GitCommit[] commits)
        {
            var key = "path" + repository;
            if (!updates.ContainsKey(key)) updates[key] = new();
            updates[key].Enqueue(new(commits.Select(x => x.Sha).ToArray(), commits.FirstOrDefault()?.Sha ?? "", rebuild, commits));
        }
        public Task<WorkspaceHistoryBatches> Refresh(params GitCommit[] commits) => Repository.RefreshAsync(1, default,
            commits.SelectMany(commit => Enumerable.Range(1, 3).Select(repository => new WorkspaceBatchIdentity(repository, commit.Sha))).ToArray());
        public async ValueTask DisposeAsync() { await Db.DisposeAsync(); await Connection.DisposeAsync(); }
    }
    [Theory]
    [InlineData("", "", 0)] [InlineData("A", "a", 1)] [InlineData("a", "b", 0)]
    [InlineData("fix  login\nflow", " FIX login flow ", 1)] [InlineData("abc", "xyz", 0)]
    public void SimilarityNormalizesCaseWhitespaceAndRejectsEmptyMessages(string left, string right, double expected)
    { Assert.Equal(expected, WorkspaceCommitMatching.Similarity(left, right)); Assert.Equal(expected, WorkspaceCommitMatching.Similarity(right, left)); }
    [Fact]
    public void SimilarMessagesRetainEightyPercentWithoutRequiringIdenticalText()
    {
        var score = WorkspaceCommitMatching.Similarity("feat: implement the product category filters for API", "feat: implement the product category filters for Web");
        Assert.InRange(score, .8, .999); Assert.True(WorkspaceCommitMatching.Similarity("aaaaaa", "aaa") < 1);
    }
    [Fact]
    public async Task IndexesHistoricalCommitsAndReusesCursorsWithoutDuplicateMemberships()
    {
        await using var f = new Fixture(); await f.Initialize(); var first = Commit('a'); var other = Commit('b', 300);
        f.Add(1, true, first); f.Add(2, true, other);
        var batch = Assert.Single((await f.Refresh(first)).Batches); Assert.True(batch.Inferred); Assert.Equal(2, batch.Members.Count);
        var savedId = batch.BatchCommitId; Assert.Equal(savedId, Assert.Single((await f.Refresh(first)).Batches).BatchCommitId);
        Assert.Equal(2, await f.Db.WorkspaceHistoryCommits.CountAsync()); Assert.Equal(first.Sha, (await f.Db.WorkspaceHistoryCheckpoints.FindAsync(1, 1))!.LastCommitSha);
        f.Reader.Verify(x => x.ReadAsync("path1", It.Is<string[]>(tips => tips.SequenceEqual(new[] { first.Sha })), It.IsAny<CancellationToken>()), Times.Once);
        Assert.Empty((await f.Repository.RefreshAsync(1, default)).Batches); // warmup does not return the entire historical index
    }
    [Fact]
    public async Task AddsOnlyNewCommitsToExistingBatchesAndKeepsRepositoryIdentityWithSharedShas()
    {
        await using var f = new Fixture(); await f.Initialize(); var first = Commit('a'); var other = Commit('a', 120); var next = Commit('c', 240);
        f.Add(1, true, first); f.Add(2, true, other); var id = Assert.Single((await f.Refresh(first)).Batches).BatchCommitId;
        f.Add(3, false, next); var joined = Assert.Single((await f.Refresh(first, next)).Batches);
        Assert.Equal(id, joined.BatchCommitId); Assert.Equal([1, 2, 3], joined.Members.Select(x => x.RepositoryId));
        Assert.Equal(3, await f.Db.WorkspaceHistoryCommits.CountAsync());
    }
    [Fact]
    public async Task DoesNotChainTimeWindowsOrGroupTwoCommitsFromTheSameRepository()
    {
        await using var f = new Fixture(); await f.Initialize(); var first = Commit('a'); var duplicate = Commit('d', 10); var middle = Commit('b', 300); var last = Commit('c', 600);
        f.Add(1, true, first, duplicate); f.Add(2, true, middle); f.Add(3, true, last);
        var batch = Assert.Single((await f.Refresh(first, duplicate, middle, last)).Batches);
        Assert.Equal(2, batch.Members.Count); Assert.DoesNotContain(batch.Members, x => x.Commit.Sha == last.Sha); Assert.DoesNotContain(batch.Members, x => x.Commit.Sha == duplicate.Sha);
    }
    [Fact]
    public async Task SettingsAreDurableAndRecomputeCachedMessagesWithoutRereadingGitHistory()
    {
        await using var f = new Fixture(); await f.Initialize(); Assert.Equal(new WorkspaceBatchPreferences(), await f.Repository.GetPreferencesAsync(default));
        var first = Commit('a'); var other = Commit('b', 301); f.Add(1, true, first); f.Add(2, true, other);
        Assert.Empty((await f.Refresh(first, other)).Batches); await f.Repository.SavePreferencesAsync(new(6, 80), default);
        Assert.Equal(new WorkspaceBatchPreferences(6, 80), await f.Repository.GetPreferencesAsync(default)); Assert.Single((await f.Refresh(first, other)).Batches);
        await f.Repository.SavePreferencesAsync(new(0, 100), default); Assert.Empty((await f.Refresh(first, other)).Batches);
        Assert.Equal(2, await f.Db.WorkspaceHistoryCommits.CountAsync());
    }
    [Fact]
    public async Task ZeroSimilarityStillRequiresNonemptyMessagesAndDifferentRepositories()
    {
        await using var f = new Fixture(); await f.Initialize(); await f.Repository.SavePreferencesAsync(new(0, 0), default);
        var first = Commit('a', message: "first"); var other = Commit('b', message: "unrelated"); var blank = Commit('c', message: " ");
        f.Add(1, true, first); f.Add(2, true, other); f.Add(3, true, blank);
        Assert.Equal(2, Assert.Single((await f.Refresh(first, other, blank)).Batches).Members.Count);
    }
    [Fact]
    public async Task FuzzyMatchingHonoursTheConfiguredThresholdAndDoesNotAbsorbAnUnrelatedNewCommit()
    {
        await using var f = new Fixture(); await f.Initialize();
        var first = Commit('a', message: "feat: implement the product category filters for API"); var other = Commit('b', 30, "feat: implement the product category filters for Web");
        f.Add(1, true, first); f.Add(2, true, other); Assert.Single((await f.Refresh(first, other)).Batches);
        var unrelated = Commit('c', 60, "docs: explain a completely unrelated workflow"); f.Add(3, false, unrelated);
        Assert.Equal(2, Assert.Single((await f.Refresh(first, other, unrelated)).Batches).Members.Count);
        await f.Repository.SavePreferencesAsync(new(5, 100), default); Assert.Empty((await f.Refresh(first, other)).Batches);
        await f.Repository.SavePreferencesAsync(new(5, 80), default); Assert.Single((await f.Refresh(first, other)).Batches);
    }
    [Fact]
    public async Task RewritesAndWorkspaceMembershipChangesRemoveStaleAssociations()
    {
        await using var f = new Fixture(); await f.Initialize(); var first = Commit('a'); var other = Commit('b', 20);
        f.Add(1, true, first); f.Add(2, true, other); Assert.Single((await f.Refresh(first)).Batches);
        await f.Db.WorkspaceRepositories.Where(x => x.WorkspaceId == 1 && x.GitRepositoryId == 2).ExecuteDeleteAsync();
        f.Db.ChangeTracker.Clear();
        Assert.Empty((await f.Refresh(first)).Batches); Assert.Single(await f.Db.WorkspaceHistoryCommits.ToListAsync());
        f.Db.WorkspaceRepositories.Add(new() { WorkspaceId = 1, GitRepositoryId = 2 }); await f.Db.SaveChangesAsync();
        f.Add(2, true, other); Assert.Single((await f.Refresh(first)).Batches);
        var rewritten = Commit('c', message: "different"); f.Add(1, true, rewritten);
        Assert.Empty((await f.Refresh(rewritten, other)).Batches); Assert.DoesNotContain(await f.Db.WorkspaceHistoryCommits.ToListAsync(), x => x.Sha == first.Sha);
    }
    [Fact]
    public async Task NativeBatchIdsWinOverHeuristicsAndSurviveOperationRetention()
    {
        await using var f = new Fixture(); await f.Initialize(); var first = Commit('a'); var other = Commit('b'); f.Add(1, true, first); f.Add(2, true, other);
        Assert.True(Assert.Single((await f.Refresh(first)).Batches).Inferred);
        var id = Guid.NewGuid(); var snapshot = new GitCosmos.Application.DTOs.Responses.Repository.OperationSnapshot(id, 1, "completed", DateTimeOffset.UtcNow.AddDays(-40), DateTimeOffset.UtcNow.AddDays(-40), 1,
            [new(1, 1, 1, "Repo1", "commit", "success", "Machine", "", ResultSha: first.Sha), new(2, 2, 1, "Repo2", "commit", "failed", "Machine", "", ResultSha: other.Sha)]);
        var history = new OperationHistoryRepository(f.Db); await history.SaveAsync(snapshot, "hash", default); await history.SaveAsync(snapshot, "hash", default); await history.PruneAsync(default);
        Assert.Null(await history.FindAsync(id, default)); var batch = Assert.Single((await f.Refresh(first, other)).Batches);
        Assert.Equal(id, batch.BatchCommitId); Assert.False(batch.Inferred); Assert.Single(batch.Members); Assert.Single(await f.Db.BatchCommitMembers.ToListAsync());
    }
    [Fact]
    public async Task FailedIndexingDoesNotAdvanceCursorsOrCommitPartialHistory()
    {
        await using var f = new Fixture(); await f.Initialize(); f.Add(1, true, Commit('a'));
        f.Reader.Setup(x => x.ReadAsync("path2", It.IsAny<string[]>(), It.IsAny<CancellationToken>())).ThrowsAsync(new IOException("unavailable"));
        await Assert.ThrowsAsync<IOException>(() => f.Refresh()); Assert.Empty(await f.Db.WorkspaceHistoryCheckpoints.ToListAsync()); Assert.Empty(await f.Db.WorkspaceHistoryCommits.ToListAsync());
    }
    [Fact]
    public async Task ServiceAndControllerValidateContextsAndSliderBounds()
    {
        var workspaces = new Mock<IWorkspaceRepository>(); var repository = new Mock<IWorkspaceHistoryRepository>(); var service = new WorkspaceHistoryService(workspaces.Object, repository.Object);
        await Assert.ThrowsAsync<NotFoundAppException>(() => service.GetAsync(1, default));
        workspaces.Setup(x => x.ExistsAsync(1, It.IsAny<CancellationToken>())).ReturnsAsync(true);
        foreach (var invalid in new WorkspaceBatchPreferences[] { new(-1, 80), new(61, 80), new(5, -1), new(5, 101) }) await Assert.ThrowsAsync<ValidationAppException>(() => service.SavePreferencesAsync(invalid, default));
        foreach (var invalid in new WorkspaceBatchIdentity[] { new(0, new string('a', 40)), new(1, "bad"), new(1, new string('z', 40)), null! }) await Assert.ThrowsAsync<ValidationAppException>(() => service.GetAsync(1, default, [invalid]));
        await Assert.ThrowsAsync<ValidationAppException>(() => service.GetAsync(1, default, Enumerable.Repeat(new WorkspaceBatchIdentity(1, new string('a',40)),10001).ToArray()));
        repository.Setup(x => x.GetPreferencesAsync(It.IsAny<CancellationToken>())).ReturnsAsync(new WorkspaceBatchPreferences());
        repository.Setup(x => x.RefreshAsync(1, It.IsAny<CancellationToken>(), It.IsAny<IReadOnlyList<WorkspaceBatchIdentity>?>())).ReturnsAsync(new WorkspaceHistoryBatches([]));
        var controller = new WorkspaceHistoryController(service); Assert.IsType<OkObjectResult>(await controller.GetPreferences(default));
        Assert.IsType<OkObjectResult>(await controller.SavePreferences(new(60, 100), default)); Assert.IsType<OkObjectResult>(await controller.SavePreferences(new(0, 0), default));
        Assert.IsType<OkObjectResult>(await controller.GetBatches(new(1, []), default));
        repository.Verify(x => x.SavePreferencesAsync(new WorkspaceBatchPreferences(60, 100), It.IsAny<CancellationToken>()), Times.Once);
    }
    [Fact]
    public async Task AuthorIdentityIsRequiredEvenAtZeroMessageSimilarityAndTheLargestTimeWindow()
    {
        await using var f = new Fixture(); await f.Initialize(); await f.Repository.SavePreferencesAsync(new(60, 0), default);
        var first = Commit('a');
        var homonym = Commit('b', 30) with { Email = "someone-else@example.invalid" };
        var sameAuthor = Commit('c', 60, "unrelated message") with { Author = "Different display name", Email = " AUTHOR@example.invalid " };
        f.Add(1, true, first); f.Add(2, true, homonym); f.Add(3, true, sameAuthor);
        var batch = Assert.Single((await f.Refresh(first, homonym, sameAuthor)).Batches);
        Assert.Equal([1, 3], batch.Members.Select(member => member.RepositoryId));
    }
    [Fact]
    public async Task IncrementalInferenceDoesNotAddAnotherAuthorToAnExistingBatch()
    {
        await using var f = new Fixture(); await f.Initialize(); var first = Commit('a'); var second = Commit('b', 30);
        f.Add(1, true, first); f.Add(2, true, second); var id = Assert.Single((await f.Refresh(first)).Batches).BatchCommitId;
        var unrelatedAuthor = Commit('c', 60) with { Email = "another@example.invalid" }; f.Add(3, false, unrelatedAuthor);
        var batch = Assert.Single((await f.Refresh(first, second, unrelatedAuthor)).Batches);
        Assert.Equal(id, batch.BatchCommitId); Assert.Equal([1, 2], batch.Members.Select(member => member.RepositoryId));
    }
    [Fact]
    public async Task CachedBatchesFromThePreviousPolicyAreReevaluatedWithoutRescanningOldCommits()
    {
        await using var f = new Fixture(); await f.Initialize(); var first = Commit('a'); var second = Commit('b', 30) with { Email = "another@example.invalid" };
        f.Add(1, true, first); f.Add(2, true, second); Assert.Empty((await f.Refresh(first, second)).Batches);
        var oldId = Guid.NewGuid();
        foreach (var cached in await f.Db.WorkspaceHistoryCommits.ToListAsync()) { cached.BatchCommitId = oldId; cached.Inferred = true; }
        foreach (var checkpoint in await f.Db.WorkspaceHistoryCheckpoints.ToListAsync()) checkpoint.Membership = "1,2,3|5|80|dice-v1";
        await f.Db.SaveChangesAsync(); f.Reader.Invocations.Clear();
        Assert.Empty((await f.Refresh(first, second)).Batches);
        Assert.All(await f.Db.WorkspaceHistoryCommits.ToListAsync(), cached => { Assert.Null(cached.BatchCommitId); Assert.False(cached.Inferred); });
        f.Reader.Verify(reader => reader.ReadAsync("path1", It.Is<string[]>(tips => tips.SequenceEqual(new[] { first.Sha })), It.IsAny<CancellationToken>()), Times.Once);
        Assert.All(await f.Db.WorkspaceHistoryCheckpoints.ToListAsync(), checkpoint => Assert.EndsWith("dice-author-email-v2", checkpoint.Membership));
    }
    [Fact]
    public async Task MigrationBackfillsOnlyConfirmedCommitShasFromThePreviousOperationHistorySchema()
    {
        await using var connection = new SqliteConnection("Data Source=:memory:"); await connection.OpenAsync();
        await using var db = new GitCosmosDbContext(new DbContextOptionsBuilder<GitCosmosDbContext>().UseSqlite(connection).Options);
        var migrator = Microsoft.EntityFrameworkCore.Infrastructure.AccessorExtensions.GetService<Microsoft.EntityFrameworkCore.Migrations.IMigrator>(db);
        await migrator.MigrateAsync("20261209014923_OperationHistory");
        var id = Guid.NewGuid(); var snapshot = new GitCosmos.Application.DTOs.Responses.Repository.OperationSnapshot(id, 1, "completed", DateTimeOffset.UtcNow, DateTimeOffset.UtcNow, 1,
            [new(1, 1, 0, "One", "commit", "success", "Machine", "", ResultSha: new string('a', 40)), new(2, 2, 0, "Two", "commit", "failed", "Machine", "", ResultSha: new string('b', 40)), new(3, 3, 0, "Three", "fetch", "success", "Machine", "", ResultSha: new string('c', 40)), new(4, 4, 0, "Four", "commit", "success", "Machine", "", ResultSha: "bad")]);
        db.OperationHistory.Add(new() { Id = id, Snapshot = System.Text.Json.JsonSerializer.Serialize(snapshot), CreatedAt = snapshot.CreatedAt, FinishedAt = snapshot.FinishedAt }); await db.SaveChangesAsync();
        await migrator.MigrateAsync(); var member = Assert.Single(await db.BatchCommitMembers.ToListAsync()); Assert.Equal(id, member.BatchCommitId); Assert.Equal(new string('a', 40), member.Sha); Assert.Equal(1, member.RepositoryId);
        Assert.Empty(await db.WorkspaceHistoryCommits.ToListAsync()); Assert.Empty(await db.WorkspaceHistoryCheckpoints.ToListAsync());
    }
}
