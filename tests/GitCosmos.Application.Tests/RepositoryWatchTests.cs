using GitCosmos.API.Controllers;
using GitCosmos.Application.Common;
using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.DTOs.Responses.Repository;
using GitCosmos.Application.Interfaces.FileSystem;
using GitCosmos.Application.Interfaces.Git;
using GitCosmos.Application.Interfaces.Services;
using GitCosmos.Application.Services;
using GitCosmos.Domain.Entities;
using GitCosmos.Domain.Interfaces.Repositories;
using GitCosmos.Infrastructure.FileSystem;
using Microsoft.AspNetCore.Mvc;
using Moq;

namespace GitCosmos.Application.Tests;

public class RepositoryWatchTests
{
    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task WatchControllerPreservesEnvelopesAndCancellation(bool success)
    {
        using var source = new CancellationTokenSource();
        var response = new CustomResponse<RepositoryUpdates> { Success = success, Result = new("s", 4, [2]) };
        var service = new Mock<IRepositoryWatchService>(); service.Setup(x => x.GetUpdatesAsync("s", 3, source.Token)).ReturnsAsync(response);
        var result = await new RepositoryWatchController(service.Object).GetUpdates("s", 3, source.Token);
        Assert.Same(response, Assert.IsAssignableFrom<ObjectResult>(result).Value);
        Assert.Equal(success ? 200 : 400, ((ObjectResult)result).StatusCode);
        service.VerifyAll();
    }

    [Fact]
    public async Task WatchServiceUsesOnlyPersistedRootsAndPassesTheCursorAndToken()
    {
        using var source = new CancellationTokenSource();
        var catalog = new Mock<IRepositoryCatalogRepository>();
        catalog.Setup(x => x.GetAsync(source.Token)).ReturnsAsync(new RepositoryCatalog([], [new GitRepository { Id = 2, LocalPath = "persisted" }]));
        var monitor = new Mock<IRepositoryChangeMonitor>(); var updates = new RepositoryUpdates("s", 5, [2]);
        monitor.Setup(x => x.WaitAsync("s", 4, source.Token)).ReturnsAsync(updates);
        var response = await new RepositoryWatchService(catalog.Object, monitor.Object).GetUpdatesAsync("s", 4, source.Token);
        Assert.Same(updates, response.Result); Assert.True(response.Success);
        monitor.Verify(x => x.Synchronize(It.Is<IReadOnlyList<RepositoryWatchRoot>>(roots => roots.Count == 1 && roots[0].Id == 2 && roots[0].LocalPath == "persisted")));
        catalog.VerifyAll(); monitor.VerifyAll();
        var service = new RepositoryWatchService(catalog.Object, monitor.Object);
        await Assert.ThrowsAsync<ValidationAppException>(() => service.GetUpdatesAsync("s", -1));
        await Assert.ThrowsAsync<ValidationAppException>(() => service.GetUpdatesAsync(new string('s', 65), 0));
        await Assert.ThrowsAsync<ValidationAppException>(() => service.GetUpdatesAsync("s\n", 0));
        monitor.Setup(x => x.WaitAsync(null, 0, source.Token)).ReturnsAsync(updates);
        Assert.True((await service.GetUpdatesAsync(null, 0, source.Token)).Success);
    }

    [Theory]
    [InlineData(0, 0, "clean")]
    [InlineData(2, 0, "modified")]
    [InlineData(2, 1, "conflicted")]
    public async Task ScopedStatusReadsOnlyTheRegisteredRepository(int count, int conflicts, string state)
    {
        var catalog = new Mock<IRepositoryCatalogRepository>(); var status = new Mock<IRepositoryStatusReader>();
        catalog.Setup(x => x.FindAsync(2, default)).ReturnsAsync(new GitRepository { Id = 2, Name = "Repo", LocalPath = "persisted" });
        var snapshot = new GitWorkingTreeStatus("main", false, true, count, count, 0, 0, 0, 0, conflicts, 0, count);
        status.Setup(x => x.ReadAsync("persisted", default)).ReturnsAsync(snapshot);
        var service = new RepositoryCatalogService(catalog.Object, status.Object, Mock.Of<IRepositoryChangesReader>(), Mock.Of<IGitRepositoryInspector>(), Mock.Of<IChildFolderReader>(), Mock.Of<IRepositoryCloner>());
        var response = await service.GetStatusAsync(2); Assert.Equal(state, response.Result!.State); Assert.Same(snapshot, response.Result.Status);
        Assert.Equal("persisted", response.Result.LocalPath); Assert.Empty(response.Result.WorkspaceIds);
        await Assert.ThrowsAsync<ValidationAppException>(() => service.GetStatusAsync(0));
        await Assert.ThrowsAsync<NotFoundAppException>(() => service.GetStatusAsync(3));
        status.Setup(x => x.ReadAsync("persisted", default)).ThrowsAsync(new OperationFailedAppException("Unavailable"));
        await Assert.ThrowsAsync<OperationFailedAppException>(() => service.GetStatusAsync(2));
        catalog.Verify(x => x.GetAsync(It.IsAny<CancellationToken>()), Times.Never);
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task ScopedStatusControllerUsesTheStandardEnvelope(bool success)
    {
        var response = new CustomResponse<CatalogRepository> { Success = success };
        var service = new Mock<IRepositoryCatalogService>(); service.Setup(x => x.GetStatusAsync(2, default)).ReturnsAsync(response);
        var result = Assert.IsAssignableFrom<ObjectResult>(await new RepositoryCatalogController(service.Object).GetStatus(2, default));
        Assert.Equal(success ? 200 : 400, result.StatusCode); Assert.Same(response, result.Value);
    }

    [Theory]
    [InlineData("C:/repo/.git/objects/ab/cd", false, false)]
    [InlineData("C:/repo/.git/logs/HEAD", false, false)]
    [InlineData("C:/repo/.git/logs/refs/stash", false, true)]
    [InlineData("C:/repo/.git/index.lock", false, false)]
    [InlineData("C:/metadata/objects/ab/cd", true, false)]
    [InlineData("C:/metadata/index.lock", true, false)]
    [InlineData("C:/repo/package.lock", false, true)]
    [InlineData("C:/repo/src/objects/model.cs", false, true)]
    [InlineData("C:/repo/.git/index", false, true)]
    [InlineData("C:\\repo\\.git\\refs\\heads\\main", false, true)]
    public void FiltersOnlyGitInternalNoise(string path, bool metadata, bool expected) => Assert.Equal(expected, RepositoryChangeMonitor.Relevant(path, metadata));

    [Fact]
    public void DiscoversWorktreeAndSharedMetadataDirectoriesWithoutRunningGit()
    {
        using var fixture = new Folder(); var root = fixture.Path; var git = System.IO.Path.Combine(root, "metadata"); Directory.CreateDirectory(git);
        Assert.Equal([root], RepositoryChangeMonitor.WatchDirectories(root));
        File.WriteAllText(System.IO.Path.Combine(root, ".git"), "invalid pointer"); Assert.Equal([root], RepositoryChangeMonitor.WatchDirectories(root));
        File.WriteAllText(System.IO.Path.Combine(root, ".git"), "gitdir: metadata\n"); Assert.Equal([root, git], RepositoryChangeMonitor.WatchDirectories(root));
        File.WriteAllText(System.IO.Path.Combine(git, "commondir"), "..\n"); Assert.Equal([root, git], RepositoryChangeMonitor.WatchDirectories(root));
        var shared = System.IO.Path.Combine(root, "shared"); Directory.CreateDirectory(shared); File.WriteAllText(System.IO.Path.Combine(git, "commondir"), "../shared\n"); Assert.Equal([root, git, shared], RepositoryChangeMonitor.WatchDirectories(root));
    }

    [Fact]
    public async Task CoalescesNativeEventsKeepsIndependentCursorsAndReconnectsAfterServerRestart()
    {
        using var fixture = new Folder(); var watchers = new List<TestWatcher>();
        using var monitor = new RepositoryChangeMonitor(path => { var watcher = new TestWatcher(path); watchers.Add(watcher); return watcher; }, TimeSpan.Zero, TimeSpan.Zero);
        monitor.Synchronize([new(1, fixture.Path), new(2, fixture.Path)]); var initial = await monitor.WaitAsync(null, 0, default);
        Assert.Equal([1, 2], initial.RepositoryIds); Assert.Equal(2, watchers.Count);
        monitor.Synchronize([new(1, fixture.Path), new(2, fixture.Path)]); Assert.Equal(2, watchers.Count);
        foreach (var type in new[] { WatcherChangeTypes.Changed, WatcherChangeTypes.Created, WatcherChangeTypes.Deleted, WatcherChangeTypes.Renamed }) watchers[0].Emit(type);
        var update = await monitor.WaitAsync(initial.Session, initial.Cursor, default); Assert.Equal([1], update.RepositoryIds); Assert.True(update.Cursor > initial.Cursor);
        Assert.Empty((await monitor.WaitAsync(initial.Session, update.Cursor, default)).RepositoryIds);
    }

    [Fact]
    public async Task TracksMultipleReadersAndRetriesOverflowedAndChangedWatchRoots()
    {
        using var fixture = new Folder(); var watchers = new List<TestWatcher>();
        using var monitor = new RepositoryChangeMonitor(path => { var watcher = new TestWatcher(path); watchers.Add(watcher); return watcher; }, TimeSpan.Zero, TimeSpan.Zero);
        monitor.Synchronize([new(1, fixture.Path)]); var first = await monitor.WaitAsync(null, 0, default);
        monitor.Notify(1, "file.cs"); monitor.Notify(999, "file.cs"); monitor.Notify(1, "C:/repo/.git/index.lock");
        var second = await monitor.WaitAsync(first.Session, first.Cursor, default); Assert.Equal([1], second.RepositoryIds);
        Assert.Equal([1], (await monitor.WaitAsync(first.Session, first.Cursor, default)).RepositoryIds);
        Assert.Empty((await monitor.WaitAsync(second.Session, second.Cursor, default)).RepositoryIds);
        Assert.Equal([1], (await monitor.WaitAsync("previous-server", second.Cursor, default)).RepositoryIds);
        Assert.Equal([1], (await monitor.WaitAsync(second.Session, long.MaxValue, default)).RepositoryIds);
        watchers[0].Overflow(); monitor.Synchronize([new(1, fixture.Path)]); Assert.Equal(2, watchers.Count);
        var child = System.IO.Path.Combine(fixture.Path, "child"); Directory.CreateDirectory(child); monitor.Synchronize([new(1, child)]); Assert.Equal(3, watchers.Count);
        monitor.Synchronize([]); Assert.Empty((await monitor.WaitAsync(null, 0, default)).RepositoryIds);
        monitor.Dispose(); monitor.Dispose(); monitor.Notify(1, "file.cs");
        Assert.Throws<ObjectDisposedException>(() => monitor.Synchronize([])); await Assert.ThrowsAsync<ObjectDisposedException>(() => monitor.WaitAsync(null, 0, default));
    }

    [Fact]
    public async Task RecoversMissingDirectoriesAndCancelsBothIdleWaitAndDebounce()
    {
        using var fixture = new Folder(); var missing = System.IO.Path.Combine(fixture.Path, "missing");
        using var monitor = new RepositoryChangeMonitor(quietWindow: TimeSpan.Zero, waitTimeout: TimeSpan.Zero);
        monitor.Synchronize([new(1, missing)]); Directory.CreateDirectory(missing); monitor.Synchronize([new(1, missing)]);
        var initial = await monitor.WaitAsync(null, 0, default); Assert.Equal([1], initial.RepositoryIds);
        using var cancelled = new CancellationTokenSource(); cancelled.Cancel();
        using var waiting = new RepositoryChangeMonitor(quietWindow: TimeSpan.Zero);
        var empty = await waiting.WaitAsync(null, 0, default); await Assert.ThrowsAnyAsync<OperationCanceledException>(() => waiting.WaitAsync(empty.Session, empty.Cursor, cancelled.Token));
        using var debounce = new RepositoryChangeMonitor(); await Assert.ThrowsAnyAsync<OperationCanceledException>(() => debounce.WaitAsync(null, 0, cancelled.Token));
    }

    [Fact]
    public async Task WakesIdleReadersAndCancelsWaitersOnDisposal()
    {
        using var fixture = new Folder(); using var monitor = new RepositoryChangeMonitor(quietWindow: TimeSpan.Zero);
        monitor.Synchronize([new(1, fixture.Path)]); var initial = await monitor.WaitAsync(null, 0, default);
        var first = monitor.WaitAsync(initial.Session, initial.Cursor, default); var second = monitor.WaitAsync(initial.Session, initial.Cursor, default);
        monitor.Notify(1, System.IO.Path.Combine(fixture.Path, "file.cs"));
        Assert.Equal([1], (await first.WaitAsync(TimeSpan.FromSeconds(5))).RepositoryIds); var update = await second.WaitAsync(TimeSpan.FromSeconds(5)); Assert.Equal([1], update.RepositoryIds);
        var pending = monitor.WaitAsync(update.Session, update.Cursor, default); monitor.Dispose(); await Assert.ThrowsAnyAsync<OperationCanceledException>(() => pending);
    }

    [Fact]
    public async Task WatchesExternalWorktreeMetadataAndRebuildsWhenTheGitPointerChanges()
    {
        using var fixture = new Folder(); var git = System.IO.Path.Combine(fixture.Path, "metadata"); Directory.CreateDirectory(git); File.WriteAllText(System.IO.Path.Combine(fixture.Path, ".git"), "gitdir: metadata");
        var watchers = new List<TestWatcher>(); using var monitor = new RepositoryChangeMonitor(path => { var watcher = new TestWatcher(path); watchers.Add(watcher); return watcher; }, TimeSpan.Zero, TimeSpan.Zero);
        monitor.Synchronize([new(1, fixture.Path)]); Assert.Equal(2, watchers.Count); var initial = await monitor.WaitAsync(null, 0, default);
        watchers[1].Emit(WatcherChangeTypes.Changed); Assert.Equal([1], (await monitor.WaitAsync(initial.Session, initial.Cursor, default)).RepositoryIds);
        monitor.Notify(1, System.IO.Path.Combine(fixture.Path, ".git")); monitor.Synchronize([new(1, fixture.Path)]); Assert.Equal(4, watchers.Count);
    }

    private sealed class TestWatcher(string path) : FileSystemWatcher(path)
    {
        public void Emit(WatcherChangeTypes type)
        {
            var args = new FileSystemEventArgs(type, Path, "file.cs");
            if (type == WatcherChangeTypes.Changed) OnChanged(args);
            else if (type == WatcherChangeTypes.Created) OnCreated(args);
            else if (type == WatcherChangeTypes.Deleted) OnDeleted(args);
            else OnRenamed(new RenamedEventArgs(type, Path, "new.cs", "old.cs"));
        }
        public void Overflow() => OnError(new ErrorEventArgs(new InternalBufferOverflowException()));
    }
    private sealed class Folder : IDisposable
    {
        public string Path { get; } = Directory.CreateTempSubdirectory("gitcosmos-watch-tests-").FullName;
        public void Dispose() => Directory.Delete(Path, true);
    }
}
