using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.DTOs.Requests.Repository;
using GitCosmos.Application.Interfaces.Git;
using GitCosmos.Application.Validators.Repository;
using GitCosmos.Infrastructure.Git;
using Moq;
namespace GitCosmos.Application.Tests;
public class RepositoryRemoteOperationsTests
{
    private sealed class Fixture
    {
        public string Root = Path.GetTempPath(), Names = "origin\nbackup\n", Url = "https://example.com/old.git\n", Config = "remote config";
        public Mock<IBoundedGitProcessRunner> Reader = new(); public Mock<IGitMutationRunner> Writer = new(); public RepositoryRemoteOperations Engine;
        public Fixture()
        {
            Reader.Setup(x => x.RunLimitedAsync(Root, It.IsAny<IReadOnlyList<string>>(), It.IsAny<int>(), It.IsAny<CancellationToken>())).ReturnsAsync((string _, IReadOnlyList<string> args, int _, CancellationToken _) => new LimitedGitOutput(0, args[0] == "remote" ? Names : args.Contains("--get-all") ? Url : args.Contains("--list") ? Config : "", false));
            Writer.Setup(x => x.RunAsync(Root, It.IsAny<IReadOnlyList<string>>(), It.IsAny<CancellationToken>())).ReturnsAsync(new LimitedGitOutput(0, "", false)); Engine = new(Reader.Object, Writer.Object);
        }
        public RepositoryBranchRequest Request(string operation = "remoteEdit") => new(1, 0, operation, "origin", "upstream", Url: "https://example.com/new.git");
    }
    [Theory]
    [InlineData("https://user:secret@example.com/old.git", "https://example.com/old.git")]
    [InlineData("https://example.com/old.git", "https://example.com/old.git")]
    [InlineData("git@example.com:team/old.git", "git@example.com:team/old.git")]
    public async Task ReadsConfigurationWithoutExposingEmbeddedPasswordsOrWriting(string url, string expected)
    {
        var f = new Fixture { Url = url }; var plan = await f.Engine.PrepareAsync(f.Root, f.Request("remoteDetails"), default); Assert.Equal(expected, plan.Url); Assert.DoesNotContain("secret", plan.Token); f.Writer.VerifyNoOtherCalls();
    }
    [Theory]
    [InlineData("origin", 1)][InlineData("new-origin", 2)]
    public async Task EditsTheFetchUrlAndOptionallyRenamesTheRemoteWithoutFetchingOrChangingPushUrls(string name, int writes)
    {
        var f = new Fixture(); var request = f.Request() with { NewName = name }; var plan = await f.Engine.PrepareAsync(f.Root, request, default); f.Writer.VerifyNoOtherCalls(); await f.Engine.ExecuteAsync(f.Root, request, default);
        Assert.Equal(writes, f.Writer.Invocations.Count); var args = (IReadOnlyList<string>)f.Writer.Invocations.Last().Arguments[1]; Assert.Equal(new[] { "remote", "set-url", "--", name, request.Url }, args); Assert.DoesNotContain("--push", args);
        if (writes == 2) Assert.Equal(new[] { "remote", "rename", "--", "origin", name }, (IReadOnlyList<string>)f.Writer.Invocations.First().Arguments[1]);
    }
    [Theory]
    [InlineData("https://example.com/new.git")][InlineData("https://RafaelKampa@github.com/team/repo.git")][InlineData("git@example.com:team/repo.git")]
    public async Task TestsOnlyTheProposedUrlWithoutChangingConfigurationOrReferences(string url)
    {
        var f = new Fixture(); var request = f.Request("remoteTest") with { Url = url }; await f.Engine.PrepareAsync(f.Root, request, default);
        f.Reader.Verify(x => x.RunLimitedAsync(f.Root, It.Is<IReadOnlyList<string>>(args => args.Contains("ls-remote") && args.Contains("protocol.file.allow=never") && args.Contains("protocol.ext.allow=never") && args.Contains(url) && args.Last() == "HEAD"), It.IsAny<int>(), It.IsAny<CancellationToken>()), Times.Once); f.Writer.VerifyNoOtherCalls();
        await Assert.ThrowsAsync<ValidationAppException>(() => f.Engine.ExecuteAsync(f.Root, request, default));
    }
    [Theory]
    [InlineData("file:///C:/repo")][InlineData("ext::command")][InlineData("https://user:secret@example.com/repo")][InlineData("https://user%3Asecret@example.com/repo")][InlineData("https://example.com/a\n")][InlineData("")][InlineData("ssh://user:secret@example.com/repo")]
    public async Task RejectsUnsafeDestinationsBeforeAnyNetworkAccess(string url)
    {
        var f = new Fixture(); await Assert.ThrowsAsync<ValidationAppException>(() => f.Engine.PrepareAsync(f.Root, f.Request("remoteTest") with { Url = url }, default)); f.Reader.Verify(x => x.RunLimitedAsync(f.Root, It.Is<IReadOnlyList<string>>(args => args.Contains("ls-remote")), It.IsAny<int>(), It.IsAny<CancellationToken>()), Times.Never); f.Writer.VerifyNoOtherCalls();
    }
    [Fact]
    public async Task RejectsMissingAndAmbiguousRemotesAndBindsThePlanToConfigurationAndRequest()
    {
        var f = new Fixture(); var request = f.Request(); var plan = await f.Engine.PrepareAsync(f.Root, request, default); f.Config = "changed"; Assert.NotEqual(plan.Token, (await f.Engine.PrepareAsync(f.Root, request, default)).Token);
        await Assert.ThrowsAsync<ConflictAppException>(() => f.Engine.PrepareAsync(f.Root, request with { NewName = "BACKUP" }, default));
        await Assert.ThrowsAsync<ValidationAppException>(() => f.Engine.PrepareAsync(f.Root, request with { Name = "missing" }, default));
        f.Url += "https://example.com/second.git\n"; await Assert.ThrowsAsync<ValidationAppException>(() => f.Engine.PrepareAsync(f.Root, request, default));
        Assert.False(new RepositoryBranchRequestValidator().Validate(request with { AccountId = "future-account" }).IsValid); await Assert.ThrowsAsync<ValidationAppException>(() => f.Engine.PrepareAsync(f.Root, request with { AccountId = "future-account" }, default)); f.Writer.VerifyNoOtherCalls();
    }
    [Theory]
    [InlineData(1,false)][InlineData(0,true)]
    public async Task DoesNotReportConnectionSuccessWhenGitFailsOrTruncates(int exit, bool truncated)
    {
        var f = new Fixture(); f.Reader.Setup(x => x.RunLimitedAsync(f.Root, It.Is<IReadOnlyList<string>>(args => args.Contains("ls-remote")), It.IsAny<int>(), It.IsAny<CancellationToken>())).ReturnsAsync(new LimitedGitOutput(exit, "", truncated)); await Assert.ThrowsAsync<OperationFailedAppException>(() => f.Engine.PrepareAsync(f.Root, f.Request("remoteTest"), default)); f.Writer.VerifyNoOtherCalls();
    }
    [Theory]
    [InlineData(true)][InlineData(false)]
    public async Task ReportsWhetherRenameCompletedBeforeAnUrlWriteFailure(bool renamed)
    {
        var f = new Fixture(); f.Writer.Setup(x => x.RunAsync(f.Root, It.Is<IReadOnlyList<string>>(args => args.Contains("set-url")), It.IsAny<CancellationToken>())).ReturnsAsync(new LimitedGitOutput(1,"",false)); var error = await Assert.ThrowsAsync<OperationFailedAppException>(() => f.Engine.ExecuteAsync(f.Root, f.Request() with { NewName = renamed ? "upstream" : "origin" }, default)); Assert.NotEqual("remote.renamed_url_failed",error.Message); Assert.Equal(renamed ? 2 : 1, f.Writer.Invocations.Count);
    }

    [Theory]
    [InlineData("",0,false)][InlineData("-bad",0,false)][InlineData("invalid",1,false)][InlineData("invalid",0,true)]
    public async Task RejectsInvalidRemoteNamesBeforeWriting(string name, int exit, bool truncated)
    {
        var f = new Fixture(); f.Reader.Setup(x => x.RunLimitedAsync(f.Root, It.Is<IReadOnlyList<string>>(args => args.Contains("check-ref-format")), It.IsAny<int>(), It.IsAny<CancellationToken>())).ReturnsAsync(new LimitedGitOutput(exit,"",truncated));
        await Assert.ThrowsAsync<ValidationAppException>(() => f.Engine.PrepareAsync(f.Root,f.Request() with { NewName = name },default)); f.Writer.VerifyNoOtherCalls();
    }
    [Fact]
    public async Task RejectsUnknownActionsUnsupportedAccountsAndExcessiveUrls()
    {
        var f = new Fixture(); Assert.False(RepositoryRemoteOperations.Handles("checkout"));
        await Assert.ThrowsAsync<ValidationAppException>(() => f.Engine.PrepareAsync(f.Root,f.Request("unknown"),default));
        await Assert.ThrowsAsync<ValidationAppException>(() => f.Engine.ExecuteAsync(f.Root,f.Request() with { AccountId = "future" },default));
        await Assert.ThrowsAsync<ValidationAppException>(() => f.Engine.PrepareAsync(f.Root,f.Request("remoteTest") with { Url = "https://example.com/" + new string('a',3000) },default));
        f.Writer.VerifyNoOtherCalls();
    }
    [Theory]
    [InlineData(1,false)][InlineData(0,true)]
    public async Task StopsWhenTheNativeRenameFailsAndDoesNotAttemptSetUrl(int exit,bool truncated)
    {
        var f = new Fixture(); f.Writer.Setup(x => x.RunAsync(f.Root, It.Is<IReadOnlyList<string>>(args => args.Contains("rename")),It.IsAny<CancellationToken>())).ReturnsAsync(new LimitedGitOutput(exit,"",truncated));
        await Assert.ThrowsAsync<OperationFailedAppException>(() => f.Engine.ExecuteAsync(f.Root,f.Request(),default)); Assert.Single(f.Writer.Invocations);
    }
    [Fact]
    public async Task PropagatesCancellationWithoutWriting()
    {
        var f = new Fixture(); using var cancellation = new CancellationTokenSource(); cancellation.Cancel();
        f.Reader.Setup(x => x.RunLimitedAsync(f.Root,It.IsAny<IReadOnlyList<string>>(),It.IsAny<int>(),cancellation.Token)).ThrowsAsync(new OperationCanceledException(cancellation.Token));
        await Assert.ThrowsAsync<OperationCanceledException>(() => f.Engine.PrepareAsync(f.Root,f.Request("remoteTest"),cancellation.Token));f.Writer.VerifyNoOtherCalls();
    }
}
