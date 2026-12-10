using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.Interfaces.Git;
using GitCosmos.Infrastructure.Git;
using Moq;
namespace GitCosmos.Application.Tests;

public class WorkspaceHistoryIndexReaderTests
{
    private static readonly string Root = Path.GetFullPath("history-index-fixture");
    private const string Sha = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
    private const string Previous = "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";
    private static string Record(string sha = Sha) => string.Join('\0', sha, "", "Author", "author@example.invalid", "2026-12-09T12:00:00Z", "subject", "refs/heads/main", "message") + '\0';
    private static (WorkspaceHistoryIndexReader Reader, Mock<IBoundedGitProcessRunner> Runner, Mock<IGitRepositoryInspector> Inspector) Fake()
    {
        var runner = new Mock<IBoundedGitProcessRunner>(); var inspector = new Mock<IGitRepositoryInspector>();
        inspector.Setup(x => x.InspectAsync(Root, It.IsAny<CancellationToken>())).ReturnsAsync(new LocalGitRepository("Repo", Root, Root));
        runner.Setup(x => x.RunLimitedAsync(Root, It.IsAny<IReadOnlyList<string>>(), It.IsAny<int>(), It.IsAny<CancellationToken>())).ReturnsAsync(new LimitedGitOutput(0, "", false));
        runner.Setup(x => x.RunLimitedAsync(Root, It.Is<IReadOnlyList<string>>(args => args[0] == "for-each-ref"), It.IsAny<int>(), It.IsAny<CancellationToken>())).ReturnsAsync(new LimitedGitOutput(0, Sha + "\n" + Sha, false));
        runner.Setup(x => x.RunLimitedAsync(Root, It.Is<IReadOnlyList<string>>(args => args[0] == "rev-parse"), It.IsAny<int>(), It.IsAny<CancellationToken>())).ReturnsAsync(new LimitedGitOutput(0, Sha, false));
        runner.Setup(x => x.RunLimitedAsync(Root, It.Is<IReadOnlyList<string>>(args => args[0] == "log"), It.IsAny<int>(), It.IsAny<CancellationToken>())).ReturnsAsync(new LimitedGitOutput(0, Record(), false));
        return (new(runner.Object, inspector.Object), runner, inspector);
    }
    [Fact]
    public async Task UnchangedTipsSkipLogAndAncestryAndNewTipsExcludePreviouslyIndexedAncestry()
    {
        var f = Fake(); var stable = await f.Reader.ReadAsync(Root, [Sha], default); Assert.Empty(stable.Commits); Assert.False(stable.Rebuilt);
        f.Runner.Verify(x => x.RunLimitedAsync(Root, It.Is<IReadOnlyList<string>>(args => args[0] == "log" || args[0] == "rev-list"), It.IsAny<int>(), It.IsAny<CancellationToken>()), Times.Never);
        var delta = await f.Reader.ReadAsync(Root, [Previous], default); Assert.False(delta.Rebuilt); Assert.Equal(Sha, delta.LastCommitSha); Assert.Single(delta.Commits);
        f.Runner.Verify(x => x.RunLimitedAsync(Root, It.Is<IReadOnlyList<string>>(args => args[0] == "log" && args.Contains("--not") && args.Contains(Previous)), It.IsAny<int>(), It.IsAny<CancellationToken>()), Times.Once);
    }
    [Theory]
    [InlineData(0, "removed ancestry", false)] [InlineData(128, "missing object", false)] [InlineData(0, "", true)]
    public async Task RemovedOrUnavailableAncestryRebuildsTheAffectedRepository(int code, string output, bool truncated)
    {
        var f = Fake(); f.Runner.Setup(x => x.RunLimitedAsync(Root, It.Is<IReadOnlyList<string>>(args => args[0] == "rev-list"), It.IsAny<int>(), It.IsAny<CancellationToken>())).ReturnsAsync(new LimitedGitOutput(code, output, truncated));
        Assert.True((await f.Reader.ReadAsync(Root, [Previous], default)).Rebuilt);
        f.Runner.Verify(x => x.RunLimitedAsync(Root, It.Is<IReadOnlyList<string>>(args => args[0] == "log" && !args.Contains("--not")), It.IsAny<int>(), It.IsAny<CancellationToken>()), Times.Once);
    }
    [Fact]
    public async Task InitialIndexPaginatesAllHistoricalCommitsAndNeverIncludesStashReferences()
    {
        var f = Fake();
        f.Runner.SetupSequence(x => x.RunLimitedAsync(Root, It.Is<IReadOnlyList<string>>(args => args[0] == "log"), It.IsAny<int>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(new LimitedGitOutput(0, string.Concat(Enumerable.Repeat(Record(), 100)), false)).ReturnsAsync(new LimitedGitOutput(0, Record(Previous), false));
        var result = await f.Reader.ReadAsync(Root, [], default); Assert.True(result.Rebuilt); Assert.Equal(101, result.Commits.Count);
        f.Runner.Verify(x => x.RunLimitedAsync(Root, It.Is<IReadOnlyList<string>>(args => args[0] == "log" && args.Contains("--skip=100") && !args.Contains("--all")), It.IsAny<int>(), It.IsAny<CancellationToken>()), Times.Once);
        f.Runner.Verify(x => x.RunLimitedAsync(Root, It.Is<IReadOnlyList<string>>(args => args[0] == "for-each-ref" && !args.Contains("refs/stash")), It.IsAny<int>(), It.IsAny<CancellationToken>()), Times.Exactly(2));
    }
    [Theory]
    [InlineData("for-each-ref", 128, false)] [InlineData("for-each-ref", 0, true)] [InlineData("rev-parse", 128, false)] [InlineData("rev-parse", 0, true)] [InlineData("log", 128, false)] [InlineData("log", 0, true)]
    public async Task GitErrorsAndTruncationNeverAdvanceTheIndex(string command, int code, bool truncated)
    {
        var f = Fake(); f.Runner.Setup(x => x.RunLimitedAsync(Root, It.Is<IReadOnlyList<string>>(args => args[0] == command), It.IsAny<int>(), It.IsAny<CancellationToken>())).ReturnsAsync(new LimitedGitOutput(code, "bounded diagnostic", truncated));
        await Assert.ThrowsAsync<OperationFailedAppException>(() => f.Reader.ReadAsync(Root, [], default));
    }
    [Fact]
    public async Task EmptyRepositoriesAndDeletedLastReferencesDoNotRunLog()
    {
        var f = Fake(); f.Runner.Setup(x => x.RunLimitedAsync(Root, It.Is<IReadOnlyList<string>>(args => args[0] == "for-each-ref"), It.IsAny<int>(), It.IsAny<CancellationToken>())).ReturnsAsync(new LimitedGitOutput(0, "", false));
        f.Runner.Setup(x => x.RunLimitedAsync(Root, It.Is<IReadOnlyList<string>>(args => args[0] == "rev-parse"), It.IsAny<int>(), It.IsAny<CancellationToken>())).ReturnsAsync(new LimitedGitOutput(1, "", false));
        Assert.Empty((await f.Reader.ReadAsync(Root, [], default)).Commits); Assert.True((await f.Reader.ReadAsync(Root, [Previous], default)).Rebuilt);
        f.Runner.Verify(x => x.RunLimitedAsync(Root, It.Is<IReadOnlyList<string>>(args => args[0] == "log"), It.IsAny<int>(), It.IsAny<CancellationToken>()), Times.Never);
    }
    [Fact]
    public async Task ChangedRootsOrConcurrentReferencesRejectTheRead()
    {
        var f = Fake(); f.Inspector.Setup(x => x.InspectAsync(Root, It.IsAny<CancellationToken>())).ReturnsAsync(new LocalGitRepository("Other", Root + "other", Root + "other"));
        await Assert.ThrowsAsync<ValidationAppException>(() => f.Reader.ReadAsync(Root, [], default));
        var changed = Fake(); changed.Runner.SetupSequence(x => x.RunLimitedAsync(Root, It.Is<IReadOnlyList<string>>(args => args[0] == "for-each-ref"), It.IsAny<int>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(new LimitedGitOutput(0, Sha, false)).ReturnsAsync(new LimitedGitOutput(0, Previous, false));
        await Assert.ThrowsAsync<ConflictAppException>(() => changed.Reader.ReadAsync(Root, [], default));
    }
}
