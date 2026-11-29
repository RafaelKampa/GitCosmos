using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.Interfaces.Git;
using GitCosmos.Infrastructure.Git;
using Moq;
namespace GitCosmos.Application.Tests;
public class RepositoryStashTests
{
    private const string Sha = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
    private const string Parent = "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";
    private const string Index = "cccccccccccccccccccccccccccccccccccccccc";
    private sealed class Fixture : IDisposable
    {
        public string Root = Directory.CreateTempSubdirectory("GitCosmos-stash-").FullName;
        public string List = Entry(); public string Parents = Parent + " " + Index; public string Tree = ""; public string Staged = "M\0a.cs\0"; public string Working = "D\0b.cs\0";
        public bool Failed; public bool Truncated;
        public Mock<IBoundedGitProcessRunner> Runner = new(); public Mock<IGitRepositoryInspector> Inspector = new(); public RepositoryStashReader Service;
        public Fixture()
        {
            Inspector.Setup(x => x.InspectAsync(Root, It.IsAny<CancellationToken>())).ReturnsAsync(new LocalGitRepository("repo", Root, Root));
            Runner.Setup(x => x.RunLimitedAsync(Root, It.IsAny<IReadOnlyList<string>>(), It.IsAny<int>(), It.IsAny<CancellationToken>())).ReturnsAsync((string _, IReadOnlyList<string> args, int _, CancellationToken _) => new LimitedGitOutput(Failed ? 1 : 0, args.Contains("--git-common-dir") ? Root : args.Contains("list") ? List : args.Contains("show") ? Parents : args.Contains("ls-tree") ? Tree : args.Contains(Sha) ? Working : Staged, Truncated));
            Service = new(Runner.Object, Inspector.Object);
        }
        public void Dispose() => Directory.Delete(Root, true);
    }
    private static string Entry(string sha = Sha, string date = "2026-11-28T12:30:00-03:00") => sha + "\0On main: seleção 'nova'\0" + date + "\0";
    [Fact]
    public async Task ListsNativeReflogInOrderWithOrdinalReferencesAndExplicitLimit()
    {
        using var f = new Fixture(); var list = await f.Service.ReadAsync(f.Root, default); Assert.Equal("stash@{0}", Assert.Single(list.Entries).Reference); Assert.Contains("seleção", list.Entries[0].Message); Assert.False(list.HasMore);
        f.List = ""; Assert.Empty((await f.Service.ReadAsync(f.Root, default)).Entries);
        f.List = string.Concat(Enumerable.Repeat(Entry(), 501)); list = await f.Service.ReadAsync(f.Root, default); Assert.True(list.HasMore); Assert.Equal(500, list.Entries.Count); Assert.Equal("stash@{499}", list.Entries[^1].Reference);
        f.Runner.Verify(x => x.RunLimitedAsync(f.Root, It.Is<IReadOnlyList<string>>(a => a.Contains("--max-count=501") && a.Contains("-z")), 1000000, It.IsAny<CancellationToken>()), Times.Exactly(3));
    }
    [Theory]
    [InlineData("missing terminator")] [InlineData("a\0b\0")] [InlineData("\0\0\0")]
    public async Task RejectsMalformedReflog(string output) { using var f = new Fixture(); f.List = output; await Assert.ThrowsAsync<OperationFailedAppException>(() => f.Service.ReadAsync(f.Root, default)); }
    [Fact]
    public async Task RejectsInvalidDatesExcessEntriesAndFailedOrTruncatedCommands()
    {
        using var f = new Fixture(); f.List = Entry(date: "invalid"); await Assert.ThrowsAsync<OperationFailedAppException>(() => f.Service.ReadAsync(f.Root, default));
        f.List = string.Concat(Enumerable.Repeat(Entry(), 502)); await Assert.ThrowsAsync<OperationFailedAppException>(() => f.Service.ReadAsync(f.Root, default));
        f.Failed = true; await Assert.ThrowsAsync<OperationFailedAppException>(() => f.Service.ReadAsync(f.Root, default)); f.Failed = false; f.Truncated = true; await Assert.ThrowsAsync<OperationFailedAppException>(() => f.Service.ReadAsync(f.Root, default));
        f.Inspector.Setup(x => x.InspectAsync(f.Root, It.IsAny<CancellationToken>())).ReturnsAsync(new LocalGitRepository("other", f.Root + "other", "")); await Assert.ThrowsAsync<ValidationAppException>(() => f.Service.ReadAsync(f.Root, default));
    }
    [Fact]
    public async Task ReadsIndexWorkingAndThirdParentWithoutHidingNewFiles()
    {
        using var f = new Fixture(); f.Parents += " " + Sha; f.Tree = $"100644 blob {Sha}\tnew.vue\0";
        var files = await f.Service.ReadFilesAsync(f.Root, Sha, default); Assert.Equal(new[] { "staged", "working", "untracked" }, files.Select(x => x.Area)); Assert.Equal("new.vue", files[^1].Path); Assert.Equal("A", files[^1].Status);
        f.Runner.Verify(x => x.RunLimitedAsync(f.Root, It.Is<IReadOnlyList<string>>(a => a.Contains("diff") && a.Contains(Index) && a.Contains(Sha)), 1000000, It.IsAny<CancellationToken>()), Times.Once);
        f.Staged = f.Working = ""; Assert.Equal("untracked", Assert.Single(await f.Service.ReadFilesAsync(f.Root, Sha, default)).Area);
        f.Parents = Parent + " " + Index; Assert.Empty(await f.Service.ReadFilesAsync(f.Root, Sha, default));
    }
    [Theory]
    [InlineData("bad")] [InlineData("bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb")]
    public async Task RejectsObjectsOutsideCurrentStashes(string sha) { using var f = new Fixture(); await Assert.ThrowsAsync<NotFoundAppException>(() => f.Service.ReadFilesAsync(f.Root, sha, default)); }
    [Theory]
    [InlineData("")] [InlineData("invalid invalid")] [InlineData("aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa")]
    public async Task RejectsMalformedParents(string parents) { using var f = new Fixture(); f.Parents = parents; await Assert.ThrowsAsync<OperationFailedAppException>(() => f.Service.ReadFilesAsync(f.Root, Sha, default)); }
    [Theory]
    [InlineData("no tab\0")] [InlineData("100644 blob bad\tfile\0")] [InlineData("100644\tfile\0")] [InlineData("040000 tree aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa\tdir\0")] [InlineData("100644 tree aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa\tfile\0")] [InlineData("100644 blob aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa\tfile")]
    public async Task RejectsMalformedUntrackedTrees(string tree) { using var f = new Fixture(); f.Parents += " " + Sha; f.Tree = tree; await Assert.ThrowsAsync<OperationFailedAppException>(() => f.Service.ReadFilesAsync(f.Root, Sha, default)); }
    [Fact]
    public async Task BoundsFileCountValidatesPathsAndReleasesLockAfterCancellation()
    {
        using var f = new Fixture(); f.Staged = string.Concat(Enumerable.Range(0, 10001).Select(i => $"A\0{i}.cs\0")); await Assert.ThrowsAsync<OperationFailedAppException>(() => f.Service.ReadFilesAsync(f.Root, Sha, default));
        f.Staged = "A\0../outside\0"; await Assert.ThrowsAsync<ValidationAppException>(() => f.Service.ReadFilesAsync(f.Root, Sha, default));
        using var cancelled = new CancellationTokenSource(); cancelled.Cancel(); await Assert.ThrowsAnyAsync<OperationCanceledException>(() => f.Service.ReadAsync(f.Root, cancelled.Token)); f.Staged = ""; Assert.Single((await f.Service.ReadAsync(f.Root, default)).Entries);
    }
}
