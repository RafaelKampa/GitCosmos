using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.Interfaces.Git;
using GitCosmos.Infrastructure.Git;
using Moq;
namespace GitCosmos.Application.Tests;
public class RepositoryStashHistoryTests
{
    private const string Stash = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", Base = "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb", Index = "cccccccccccccccccccccccccccccccccccccccc", Untracked = "dddddddddddddddddddddddddddddddddddddddd", Old = "eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee";
    private static string Record(string sha, string parents = "", string subject = "Subject") => $"{sha}\0{parents}\0Author\0mail@example.invalid\02026-11-28T12:00:00Z\0{subject}\0\0{subject}\0";
    private sealed class Fixture
    {
        public string Root = Path.Combine(Path.GetTempPath(), "GitCosmos-stash-history");
        public string Stashes = Record(Stash, Base + " " + Index + " " + Untracked, "Saved new file") + Record(Old, Base + " " + Index, "Older stash");
        public string Log = Record(Stash, Base + " " + Index + " " + Untracked) + Record(Untracked) + Record(Index, Base) + Record(Old, Base + " " + Index) + Record(Base);
        public Mock<IBoundedGitProcessRunner> Runner = new(); public RepositoryHistoryReader Reader;
        public Fixture()
        {
            var inspector = new Mock<IGitRepositoryInspector>(); inspector.Setup(x => x.InspectAsync(Root, It.IsAny<CancellationToken>())).ReturnsAsync(new LocalGitRepository("Repo", Root, Root));
            Runner.Setup(x => x.RunLimitedAsync(Root, It.IsAny<IReadOnlyList<string>>(), It.IsAny<int>(), It.IsAny<CancellationToken>())).ReturnsAsync((string _, IReadOnlyList<string> args, int _, CancellationToken _) => new LimitedGitOutput(0, args.Contains("stash") ? Stashes : args.Contains("log") ? Log : args.Contains("show") ? Record(Stash, Base + " " + Index + " " + Untracked) : args.Contains("--name-status") ? args.Contains(Untracked) ? "A\0new.vue\0" : "M\0tracked.cs\0" : args.Contains("--numstat") ? "1\t0\tnew.vue\0" : args.Contains("--patch") ? "@@ -0,0 +1 @@\n+new code\n" : "", false));
            Reader = new(Runner.Object, inspector.Object);
        }
    }
    [Fact]
    public async Task ListsAllStashesAsSingleNodesWithoutIndexOrUntrackedCommitsAndPaginatesVisibleRows()
    {
        var f = new Fixture(); var first = await f.Reader.ReadAsync(f.Root, 0, 1, null); Assert.True(first.HasMore); var stash = Assert.Single(first.Commits); Assert.Equal(Stash, stash.Sha); Assert.Equal("stash@{0}", stash.StashReference); Assert.Equal(new[] { Base }, stash.Parents);
        var second = await f.Reader.ReadAsync(f.Root, 1, 1, first.Snapshot); Assert.Equal(Old, Assert.Single(second.Commits).Sha); Assert.Equal("stash@{1}", second.Commits[0].Refs);
        var last = await f.Reader.ReadAsync(f.Root, 2, 1, second.Snapshot); Assert.Equal(Base, Assert.Single(last.Commits).Sha); Assert.False(last.HasMore);
        f.Runner.Verify(x => x.RunLimitedAsync(f.Root, It.Is<IReadOnlyList<string>>(a => a.Contains("log") && a.Contains(Old) && a.Contains("--all")), 2000000, It.IsAny<CancellationToken>()), Times.Exactly(3));
    }
    [Fact]
    public async Task UsesRenamedReflogMessagesInGraphDetailsAndSearchWithoutChangingTheSnapshotObject()
    {
        var f = new Fixture(); f.Stashes = Record(Stash, Base + " " + Index + " " + Untracked, "Renamed stash"); var page = await f.Reader.ReadFilteredAsync(f.Root, 0, 50, null, null, "Renamed", default); Assert.Equal("Renamed stash", Assert.Single(page.Commits).Subject); var details = await f.Reader.ReadCommitAsync(f.Root, Stash); Assert.Equal(Stash, details.Commit.Sha); Assert.Equal("Renamed stash", details.Commit.Subject); Assert.Equal(3, details.Commit.Parents.Count); Assert.Contains(details.Files, file => file.Path == "new.vue"); f.Runner.Verify(x => x.RunLimitedAsync(f.Root, It.Is<IReadOnlyList<string>>(args => args.Contains("stash") && args.Any(argument => argument.Contains("%gs"))), It.IsAny<int>(), It.IsAny<CancellationToken>()), Times.AtLeastOnce);
    }
    [Fact]
    public async Task KeepsMultipleOrdinalReferencesForTheSameObjectAndDetectsOlderReflogChanges()
    {
        var f = new Fixture(); f.Stashes += Record(Stash, Base + " " + Index + " " + Untracked); var first = await f.Reader.ReadAsync(f.Root, 0, 50, null); Assert.Contains("stash@{2}", first.Commits[0].Refs);
        f.Stashes = Record(Stash, Base + " " + Index + " " + Untracked); await Assert.ThrowsAsync<ConflictAppException>(() => f.Reader.ReadAsync(f.Root, 1, 50, first.Snapshot));
        f.Runner.SetupSequence(x => x.RunLimitedAsync(f.Root, It.Is<IReadOnlyList<string>>(a => a.Contains("stash")), It.IsAny<int>(), It.IsAny<CancellationToken>())).ReturnsAsync(new LimitedGitOutput(0, f.Stashes, false)).ReturnsAsync(new LimitedGitOutput(0, "", false)); await Assert.ThrowsAsync<ConflictAppException>(() => f.Reader.ReadAsync(f.Root, 0, 50, null));
    }
    [Fact]
    public async Task ReadsUntrackedFilesAndDiffsFromTheirRealSnapshot()
    {
        var f = new Fixture(); var details = await f.Reader.ReadCommitAsync(f.Root, Stash); Assert.Equal("stash@{0}", details.Commit.StashReference); Assert.Contains(details.Files, file => file.Path == "new.vue" && file.SourceSha == Untracked && file.Status == "A");
        var diff = await f.Reader.ReadDiffAsync(f.Root, Stash, "new.vue"); Assert.Equal("text", diff.Kind); Assert.Contains("+new code", diff.Patch);
        f.Runner.Verify(x => x.RunLimitedAsync(f.Root, It.Is<IReadOnlyList<string>>(a => a.Contains("--patch") && a.Contains(Untracked) && !a.Contains(Base)), It.IsAny<int>(), It.IsAny<CancellationToken>()), Times.Once);
        f.Stashes = Record(Stash, Base + " " + Index); f.Runner.Setup(x => x.RunLimitedAsync(f.Root, It.Is<IReadOnlyList<string>>(a => a.Contains("show")), It.IsAny<int>(), It.IsAny<CancellationToken>())).ReturnsAsync(new LimitedGitOutput(0, Record(Stash, Base + " " + Index), false)); Assert.Single((await f.Reader.ReadCommitAsync(f.Root, Stash)).Files);
    }
    [Fact]
    public async Task RejectsMalformedOrExcessiveStashMetadata()
    {
        var f = new Fixture(); f.Stashes = "invalid"; await Assert.ThrowsAsync<OperationFailedAppException>(() => f.Reader.ReadAsync(f.Root, 0, 50, null));
        f.Stashes = Record(Stash); await Assert.ThrowsAsync<OperationFailedAppException>(() => f.Reader.ReadAsync(f.Root, 0, 50, null));
        f.Stashes = string.Concat(Enumerable.Repeat(Record(Stash, Base + " " + Index), 501)); await Assert.ThrowsAsync<OperationFailedAppException>(() => f.Reader.ReadAsync(f.Root, 0, 50, null));
    }
    [Fact]
    public async Task IncludesStagedOnlyContentThatWasRevertedInTheWorkingSnapshot()
    {
        var f = new Fixture();
        f.Runner.Setup(x => x.RunLimitedAsync(f.Root, It.Is<IReadOnlyList<string>>(a => a.Contains("--name-status") && a.Contains(Index)), It.IsAny<int>(), It.IsAny<CancellationToken>())).ReturnsAsync(new LimitedGitOutput(0, "A\0staged-only.cs\0", false));
        var details = await f.Reader.ReadCommitAsync(f.Root, Stash); var staged = Assert.Single(details.Files, file => file.Path == "staged-only.cs"); Assert.Equal(Index, staged.SourceSha); Assert.Equal(Base, staged.SourceBaseSha);
        await f.Reader.ReadDiffAsync(f.Root, Stash, staged.Path);
        f.Runner.Verify(x => x.RunLimitedAsync(f.Root, It.Is<IReadOnlyList<string>>(a => a.Contains("--patch") && a.Contains(Index) && a.Contains(Base) && !a.Contains(Stash)), It.IsAny<int>(), It.IsAny<CancellationToken>()), Times.Once);
    }
    [Fact]
    public async Task RealGitShowsTwoStashesWithoutTheirHelperCommitsAndReadsNewFilesInAllViews()
    {
        await using var f = await GitTestDirectory.CreateAsync(); var root = f.RepositoryPath;
        foreach (var setting in new[] { ("user.name", "Tests"), ("user.email", "test@example.invalid"), ("commit.gpgsign", "false"), ("core.autocrlf", "false"), ("core.hooksPath", Path.Combine(f.Root, "no-hooks")) }) await f.RunAsync(root, "config", setting.Item1, setting.Item2);
        await File.WriteAllTextAsync(Path.Combine(root, "tracked.cs"), "base\n"); await f.RunAsync(root, "add", "--all"); await f.RunAsync(root, "commit", "-qm", "Base"); var basis = (await f.RunAsync(root, "rev-parse", "HEAD")).Trim(); var branch = (await f.RunAsync(root, "branch", "--show-current")).Trim();
        await File.WriteAllTextAsync(Path.Combine(root, "first.vue"), "<template>first</template>\n"); await f.RunAsync(root, "stash", "push", "-u", "-m", "Older stash", "--", "first.vue"); var old = (await f.RunAsync(root, "rev-parse", "refs/stash")).Trim();
        await File.WriteAllTextAsync(Path.Combine(root, "tracked.cs"), "changed\n"); await File.WriteAllTextAsync(Path.Combine(root, "second.vue"), "second\n"); await f.RunAsync(root, "stash", "push", "-u", "-m", "Newest stash", "--", "tracked.cs", "second.vue"); var latest = (await f.RunAsync(root, "rev-parse", "refs/stash")).Trim();
        var runner = new GitProcessRunner("git", TimeSpan.FromSeconds(10)); var inspector = new GitRepositoryInspector(runner); var history = new RepositoryHistoryReader(runner, inspector); var result = await history.ReadAsync(root, 0, 50, null);
        Assert.Equal(3, result.Commits.Count); Assert.Equal(new[] { basis, latest, old }.Order(), result.Commits.Select(commit => commit.Sha).Order()); Assert.All(result.Commits.Where(commit => commit.StashReference != null), commit => Assert.Equal(new[] { basis }, commit.Parents));
        Assert.Equal(basis, Assert.Single((await history.ReadFilteredAsync(root, 0, 50, null, branch, null)).Commits).Sha);
        Assert.Equal(old, Assert.Single((await history.ReadFilteredAsync(root, 0, 50, null, null, "Older stash")).Commits).Sha);
        var details = await history.ReadCommitAsync(root, old); Assert.Equal("first.vue", Assert.Single(details.Files).Path); Assert.Contains("+<template>first</template>", (await history.ReadDiffAsync(root, old, "first.vue")).Patch);
        var explorer = new CommitExplorer(runner, inspector, history, new GitBlobReader("git", TimeSpan.FromSeconds(10)), Mock.Of<ICommitFileDesktop>()); Assert.Contains(await explorer.TreeAsync(root, old, default), entry => entry.Path == "first.vue"); Assert.Equal("<template>first</template>\n", (await explorer.FileAsync(root, old, "first.vue", default)).Text);
        Assert.Equal(basis, (await f.RunAsync(root, "rev-parse", "HEAD")).Trim()); Assert.Equal("base\n", await File.ReadAllTextAsync(Path.Combine(root, "tracked.cs"))); Assert.False(File.Exists(Path.Combine(root, "first.vue"))); Assert.False(File.Exists(Path.Combine(root, "second.vue")));
    }
}
