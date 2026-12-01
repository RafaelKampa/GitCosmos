using System.Text.Json;
using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.DTOs.Requests.Repository;
using GitCosmos.Application.Interfaces.Git;
using GitCosmos.Infrastructure.Git;
using Moq;

namespace GitCosmos.Application.Tests;

public class InteractiveRebaseMessageTests
{
    private const string First = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", Second = "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";

    [Theory]
    [InlineData("empty")][InlineData("sha")][InlineData("action")]
    public async Task RejectsInvalidSequenceBeforeCreatingBackupOrRunningGit(string failure)
    {
        var writer = new Mock<IGitMutationRunner>(MockBehavior.Strict);
        RebaseStep[] steps = failure == "empty" ? [] : [new(failure == "sha" ? "invalid" : First, failure == "action" ? "exec" : "pick")];
        await Assert.ThrowsAsync<ValidationAppException>(() => InteractiveRebase.ExecuteAsync("unused", First, steps, writer.Object, default, backupHead: First));
        writer.VerifyNoOtherCalls();
    }

    [Fact]
    public async Task RejectsInvalidBackupHeadAndDoesNotStartRebaseAfterTruncatedBackupResult()
    {
        var writer = new Mock<IGitMutationRunner>(MockBehavior.Strict);
        await Assert.ThrowsAsync<ValidationAppException>(() => InteractiveRebase.ExecuteAsync("unused", First, [new(First, "pick")], writer.Object, default, backupHead: "invalid"));
        writer.VerifyNoOtherCalls();
        writer.Setup(item => item.RunAsync("unused", It.IsAny<IReadOnlyList<string>>(), default)).ReturnsAsync(new LimitedGitOutput(0, "incomplete backup result", true));
        await Assert.ThrowsAsync<OperationFailedAppException>(() => InteractiveRebase.ExecuteAsync("unused", First, [new(First, "pick")], writer.Object, default, backupHead: First));
        Assert.Single(writer.Invocations);
        Assert.Equal("branch", ((IReadOnlyList<string>)writer.Invocations[0].Arguments[1])[0]);
    }

    [Theory]
    [InlineData("oversizedFile")][InlineData("tooManyCommits")][InlineData("longMessage")]
    [InlineData("nulMessage")][InlineData("nullMessage")]
    public async Task RejectsInvalidRecoveryDataBeforeExecutingGitAndPreservesPendingState(string failure)
    {
        var root = Directory.CreateTempSubdirectory("gitcosmos-recovery-boundaries-").FullName;
        var writer = new Mock<IGitMutationRunner>(MockBehavior.Strict);
        try
        {
            Directory.CreateDirectory(Path.Combine(root, "rebase-apply"));
            var file = Path.Combine(root, "gitcosmos-rebase-messages.json");
            if (failure == "oversizedFile")
            {
                using var stream = File.Create(file); stream.SetLength(16_000_001);
            }
            else
            {
                var messages = failure == "tooManyCommits"
                    ? Enumerable.Range(1, 201).ToDictionary(index => index.ToString("x40"), _ => (string?)"Message")
                    : new Dictionary<string, string?> { [First] = failure == "longMessage" ? new string('m', 10001) : failure == "nulMessage" ? "bad\0message" : null };
                await File.WriteAllTextAsync(file, JsonSerializer.Serialize(messages));
            }
            await Assert.ThrowsAsync<ValidationAppException>(() => InteractiveRebase.RecoverAsync(root, root, "continue", writer.Object, default));
            writer.VerifyNoOtherCalls(); Assert.True(File.Exists(file)); Assert.True(Directory.Exists(Path.Combine(root, "rebase-apply")));
        }
        finally { Directory.Delete(root, true); }
    }

    [Theory]
    [InlineData(false)][InlineData(true)]
    public async Task RecoveryWithoutSavedMessagesUsesTheDefaultEditorAndDoesNotRetryGit(bool failure)
    {
        var root = Directory.CreateTempSubdirectory("gitcosmos-recovery-default-").FullName;
        var writer = new Mock<IGitMutationRunner>();
        writer.Setup(item => item.RunAsync(root, It.IsAny<IReadOnlyList<string>>(), default)).ReturnsAsync(new LimitedGitOutput(failure ? 1 : 0, failure ? "rebase cannot continue" : "", false));
        try
        {
            if (failure) await Assert.ThrowsAsync<OperationFailedAppException>(() => InteractiveRebase.RecoverAsync(root, root, "continue", writer.Object, default));
            else await InteractiveRebase.RecoverAsync(root, root, "continue", writer.Object, default);
            var args = (IReadOnlyList<string>)Assert.Single(writer.Invocations).Arguments[1];
            Assert.Equal(new[] { "-c", "core.editor=true", "rebase", "--continue" }, args);
        }
        finally { Directory.Delete(root, true); }
    }
    [Theory]
    [InlineData(false)][InlineData(true)]
    public async Task PreservesMessagesDuringPausedRebaseAndCleansThemAfterContinueOrAbort(bool abort)
    {
        var root = Directory.CreateTempSubdirectory("gitcosmos-message-test-").FullName;
        var git = Directory.CreateDirectory(Path.Combine(root, ".git")).FullName;
        var writer = new Mock<IGitMutationRunner>();
        writer.Setup(x => x.RunAsync(root, It.IsAny<IReadOnlyList<string>>(), It.IsAny<CancellationToken>())).ReturnsAsync((string _, IReadOnlyList<string> args, CancellationToken _) =>
        {
            if (args.Contains("--interactive")) {
                Directory.CreateDirectory(Path.Combine(git, "rebase-merge"));
                Assert.Contains(args, value => value.StartsWith("core.editor=", StringComparison.Ordinal) && value.Contains("message."));
            }
            else if (args.Contains("--continue") || args.Contains("--abort")) Directory.Delete(Path.Combine(git, "rebase-merge"));
            return new LimitedGitOutput(0, "", false);
        });
        try
        {
            await InteractiveRebase.ExecuteAsync(root, First, [new(First,"reword","First message\n\nBody"), new(Second,"reword","Second message 'quoted'")], writer.Object, default, gitDirectory:git);
            var file = Path.Combine(git,"gitcosmos-rebase-messages.json"); Assert.True(File.Exists(file));
            var saved = JsonSerializer.Deserialize<Dictionary<string,string>>(await File.ReadAllTextAsync(file))!; Assert.Equal("First message\n\nBody", saved[First]); Assert.Contains("quoted",saved[Second]);
            await InteractiveRebase.RecoverAsync(root,git,abort?"abort":"continue",writer.Object,default); Assert.False(File.Exists(file));
        }
        finally { Directory.Delete(root,true); }
    }
    [Theory]
    [InlineData("{")][InlineData("null")][InlineData("{\"bad\":\"message\"}")][InlineData("{\"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa\":\" \"}")]
    public async Task RejectsInvalidPersistedMessageDataWithoutRunningGit(string json)
    {
        var root=Directory.CreateTempSubdirectory("gitcosmos-message-validation-").FullName; Directory.CreateDirectory(Path.Combine(root,"rebase-merge")); var writer=new Mock<IGitMutationRunner>(MockBehavior.Strict);
        try { await File.WriteAllTextAsync(Path.Combine(root,"gitcosmos-rebase-messages.json"),json); await Assert.ThrowsAsync<ValidationAppException>(()=>InteractiveRebase.RecoverAsync(root,root,"continue",writer.Object,default)); writer.VerifyNoOtherCalls(); }
        finally { Directory.Delete(root,true); }
    }
    [Fact]
    public async Task RefusesUnknownRecoveryOperationAndStopsIfBackupCannotBeCreated()
    {
        var writer=new Mock<IGitMutationRunner>();
        await Assert.ThrowsAsync<ValidationAppException>(()=>InteractiveRebase.RecoverAsync("unused","unused","exec",writer.Object,default)); writer.VerifyNoOtherCalls();
        writer.Setup(x=>x.RunAsync("unused",It.IsAny<IReadOnlyList<string>>(),default)).ReturnsAsync(new LimitedGitOutput(1,"backup failed",false));
        await Assert.ThrowsAsync<OperationFailedAppException>(()=>InteractiveRebase.ExecuteAsync("unused",First,[new(First,"pick")],writer.Object,default,backupHead:First));
        Assert.Single(writer.Invocations); Assert.Equal("branch",((IReadOnlyList<string>)writer.Invocations[0].Arguments[1])[0]);
    }
    [Fact]
    public async Task CleansMessageStateAfterFailureWithoutAnActiveRebase()
    {
        var root=Directory.CreateTempSubdirectory("gitcosmos-message-failure-").FullName; var writer=new Mock<IGitMutationRunner>();
        writer.Setup(x=>x.RunAsync(root,It.IsAny<IReadOnlyList<string>>(),default)).ReturnsAsync(new LimitedGitOutput(1,"rebase failed",false));
        try { await Assert.ThrowsAsync<OperationFailedAppException>(()=>InteractiveRebase.ExecuteAsync(root,First,[new(First,"reword","New message")],writer.Object,default,gitDirectory:root)); Assert.False(File.Exists(Path.Combine(root,"gitcosmos-rebase-messages.json"))); }
        finally { Directory.Delete(root,true); }
    }
}
