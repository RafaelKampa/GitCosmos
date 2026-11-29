using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.DTOs.Requests.Repository;
using GitCosmos.Application.Interfaces.Git;
using GitCosmos.Infrastructure.Git;
using Moq;
namespace GitCosmos.Application.Tests;
public class RepositoryResourceOperationsTests
{
    private const string Sha = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
    private sealed class Fixture : IDisposable
    {
        public string Root = Directory.CreateTempSubdirectory("GitCosmos-resource-tests-").FullName;
        public string ParentState = "", ChildState = "", Override = "", Url = "https://example.com/repo.git", Details = "refs/tags/v1\nTag message\n", Index = "index";
        public Mock<IBoundedGitProcessRunner> Reader = new(); public Mock<IGitMutationRunner> Writer = new(); public RepositoryResourceOperations Engine;
        public string Child => Path.Combine(Root, "libs", "module");
        public Fixture()
        {
            Directory.CreateDirectory(Path.Combine(Root, ".git")); Directory.CreateDirectory(Path.Combine(Child, ".git")); File.WriteAllText(Path.Combine(Root, ".gitmodules"), "[submodule \"module\"]\npath = libs/module\nurl = https://example.com/repo.git\n");
            Reader.Setup(x => x.RunLimitedAsync(It.IsAny<string>(), It.IsAny<IReadOnlyList<string>>(), It.IsAny<int>(), It.IsAny<CancellationToken>())).ReturnsAsync((string path, IReadOnlyList<string> args, int _, CancellationToken _) => new LimitedGitOutput(0, args[0] switch
            {
                "check-ref-format" => "", "remote" => args.Contains("get-url") ? Url + "\n" : "origin\n",
                "rev-parse" => args.Contains("--absolute-git-dir") ? Path.Combine(path, ".git") : Sha,
                "for-each-ref" => Details, "ls-files" => Index, "--literal-pathspecs" => ParentState, "status" => ChildState,
                "config" when args.Contains("--get-regexp") => "submodule.module.path\nlibs/module\0",
                "config" when args.Contains("--get") => args.Contains("--local") ? Override : Url,
                _ => "config"
            }, false));
            Writer.Setup(x => x.RunAsync(It.IsAny<string>(), It.IsAny<IReadOnlyList<string>>(), It.IsAny<CancellationToken>())).ReturnsAsync(new LimitedGitOutput(0, "done", false)); Engine = new(Reader.Object, Writer.Object);
        }
        public RepositoryBranchRequest Request(string operation) => new(1, 0, operation, operation.StartsWith("tag", StringComparison.Ordinal) ? "v1" : "libs/module", Remote: "origin", Destination: "libs/moved");
        public void Dispose() => Directory.Delete(Root, true);
    }
    [Theory]
    [InlineData("tagDetails")][InlineData("submoduleDetails")]
    public async Task ReadsOnlyTheSelectedResourceWithoutWriting(string operation)
    {
        using var f = new Fixture(); var plan = await f.Engine.PrepareAsync(f.Root, f.Request(operation), default); Assert.Equal(64, plan.Token.Length); f.Writer.VerifyNoOtherCalls();
        if (operation == "tagDetails") { Assert.Equal(Sha, plan.Sha); Assert.Contains("Tag message", plan.Details); } else { Assert.Equal(f.Child, plan.Target); Assert.Equal("libs/module", plan.Details); }
        await Assert.ThrowsAsync<ValidationAppException>(() => f.Engine.ExecuteAsync(f.Root, f.Request(operation), plan, default));
    }
    [Theory]
    [InlineData("tagPush", "push")][InlineData("tagDelete", "update-ref")][InlineData("submoduleMove", "mv")][InlineData("submoduleDelete", "rm")][InlineData("submoduleUpdate", "submodule")]
    public async Task MutatesOnlyTheSelectedReferenceOrModuleAndBindsTheReviewedState(string operation, string command)
    {
        using var f = new Fixture(); var request = f.Request(operation); var plan = await f.Engine.PrepareAsync(f.Root, request, default); f.Writer.VerifyNoOtherCalls(); await f.Engine.ExecuteAsync(f.Root, request, plan, default);
        var args = (IReadOnlyList<string>)f.Writer.Invocations.Single().Arguments[1]; Assert.Contains(command, args); Assert.DoesNotContain("--force", args);
        if (operation == "tagPush") { Assert.Contains(Sha + ":refs/tags/v1", args); Assert.DoesNotContain("--tags", args); }
        else if (operation == "tagDelete") { Assert.Contains("refs/tags/v1", args); Assert.Equal(Sha, args.Last()); }
        else Assert.Contains("libs/module", args);
        if (operation.StartsWith("submodule", StringComparison.Ordinal)) { f.Index = "changed index"; Assert.NotEqual(plan.Token, (await f.Engine.PrepareAsync(f.Root, request, default)).Token); }
    }
    [Theory]
    [InlineData("submoduleMove")][InlineData("submoduleDelete")][InlineData("submoduleUpdate")]
    public async Task RefusesToLoseDirtyIgnoredOrPendingSubmoduleChanges(string operation)
    {
        using var f = new Fixture(); f.ChildState = "!! ignored.txt\0"; await Assert.ThrowsAsync<ConflictAppException>(() => f.Engine.PrepareAsync(f.Root, f.Request(operation), default)); f.ChildState = "";
        File.WriteAllText(Path.Combine(f.Child, ".git", "MERGE_HEAD"), Sha); await Assert.ThrowsAsync<ConflictAppException>(() => f.Engine.PrepareAsync(f.Root, f.Request(operation), default)); File.Delete(Path.Combine(f.Child, ".git", "MERGE_HEAD"));
        File.WriteAllText(Path.Combine(f.Root, ".git", "MERGE_HEAD"), Sha); await Assert.ThrowsAsync<ConflictAppException>(() => f.Engine.PrepareAsync(f.Root, f.Request(operation), default)); f.Writer.VerifyNoOtherCalls();
    }
    [Theory]
    [InlineData("submoduleMove")][InlineData("submoduleDelete")]
    public async Task RefusesToOverwriteParentIndexChangesForTheSelectedModule(string operation)
    { using var f = new Fixture(); f.ParentState = "M .gitmodules"; await Assert.ThrowsAsync<ConflictAppException>(() => f.Engine.PrepareAsync(f.Root, f.Request(operation), default)); f.Writer.VerifyNoOtherCalls(); }
    [Fact]
    public async Task ValidatesMembershipDestinationUrlsAndRecursiveUpdate()
    {
        using var f = new Fixture(); await Assert.ThrowsAsync<ValidationAppException>(() => f.Engine.PrepareAsync(f.Root, f.Request("submoduleDetails") with { Name = "other" }, default));
        await Assert.ThrowsAsync<ValidationAppException>(() => f.Engine.PrepareAsync(f.Root, f.Request("submoduleMove") with { Destination = "missing/child" }, default));
        await Assert.ThrowsAsync<ValidationAppException>(() => f.Engine.PrepareAsync(f.Root, f.Request("unknown"), default));
        f.Override = "ext::unsafe"; await Assert.ThrowsAsync<ValidationAppException>(() => f.Engine.PrepareAsync(f.Root, f.Request("submoduleUpdate"), default)); f.Override = "https://example.com/override.git";
        var request = f.Request("submoduleUpdate") with { FetchNested = true }; var plan = await f.Engine.PrepareAsync(f.Root, request, default); await f.Engine.ExecuteAsync(f.Root, request, plan, default);
        Assert.Contains("--recursive", (IReadOnlyList<string>)f.Writer.Invocations.Single().Arguments[1]);
    }
    [Fact]
    public async Task SupportsUninitializedModulesButRejectsUnrelatedNonemptyFolders()
    {
        using var f = new Fixture(); Directory.Delete(Path.Combine(f.Child, ".git")); var request = f.Request("submoduleUpdate"); Assert.NotNull(await f.Engine.PrepareAsync(f.Root, request, default));
        File.WriteAllText(Path.Combine(f.Child, "unrelated.txt"), "keep"); await Assert.ThrowsAsync<ValidationAppException>(() => f.Engine.PrepareAsync(f.Root, request, default)); File.Delete(Path.Combine(f.Child, "unrelated.txt")); Directory.Delete(f.Child); Assert.NotNull(await f.Engine.PrepareAsync(f.Root, request, default));
    }
    [Fact]
    public async Task KeepsRemoteFailuresScopedAndNeverDeletesAResourceOnPushFailure()
    {
        using var f = new Fixture(); var request = f.Request("tagPush"); var plan = await f.Engine.PrepareAsync(f.Root, request, default); f.Writer.Setup(x => x.RunAsync(f.Root, It.IsAny<IReadOnlyList<string>>(), It.IsAny<CancellationToken>())).ReturnsAsync(new LimitedGitOutput(1, "", false));
        await Assert.ThrowsAsync<OperationFailedAppException>(() => f.Engine.ExecuteAsync(f.Root, request, plan, default)); Assert.Single(f.Writer.Invocations);
        request = f.Request("submoduleDelete"); plan = await f.Engine.PrepareAsync(f.Root, request, default); await Assert.ThrowsAsync<OperationFailedAppException>(() => f.Engine.ExecuteAsync(f.Root, request, plan, default));
    }
    [Fact]
    public async Task RejectsMalformedMetadataTruncatedInspectionAndChangedPublicationDestinations()
    {
        using var f = new Fixture(); var request = f.Request("tagPush"); var plan = await f.Engine.PrepareAsync(f.Root, request, default); f.Url = "https://example.com/changed.git"; await Assert.ThrowsAsync<ConflictAppException>(() => f.Engine.ExecuteAsync(f.Root, request, plan, default)); f.Writer.VerifyNoOtherCalls();
        f.Reader.Setup(x => x.RunLimitedAsync(f.Root, It.Is<IReadOnlyList<string>>(args => args[0] == "rev-parse"), It.IsAny<int>(), It.IsAny<CancellationToken>())).ReturnsAsync(new LimitedGitOutput(0, "bad sha", false));
        await Assert.ThrowsAsync<ValidationAppException>(() => f.Engine.PrepareAsync(f.Root, f.Request("tagDetails"), default));
        f.Reader.Setup(x => x.RunLimitedAsync(f.Root, It.Is<IReadOnlyList<string>>(args => args[0] == "check-ref-format"), It.IsAny<int>(), It.IsAny<CancellationToken>())).ReturnsAsync(new LimitedGitOutput(0, "", true));
        await Assert.ThrowsAsync<ValidationAppException>(() => f.Engine.PrepareAsync(f.Root, f.Request("tagDetails"), default));
    }
}
