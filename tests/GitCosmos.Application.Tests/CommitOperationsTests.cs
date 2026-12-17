using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.Common.Localization;
using GitCosmos.Application.DTOs.Requests.Repository;
using GitCosmos.Application.Interfaces.Git;
using GitCosmos.API.Controllers;
using GitCosmos.Application.Common;
using GitCosmos.Application.Interfaces.Services;
using GitCosmos.Application.Services;
using GitCosmos.Domain.Entities;
using GitCosmos.Domain.Interfaces.Repositories;
using Microsoft.AspNetCore.Mvc;
using GitCosmos.Infrastructure.Git;
using Moq;

namespace GitCosmos.Application.Tests;

public class CommitOperationsTests
{
    [Theory]
    [InlineData("commitCheckout",false)][InlineData("commitCreate",true)][InlineData("commitCreate",false)]
    public async Task CommitCheckoutUsesTheExplicitSubmoduleOption(string operation,bool checkout)
    {
        using var f=new Fixture();var request=f.Request(operation) with{UpdateSubmodulesAfterCheckout=true,CheckoutAfterCreate=checkout};var plan=await f.Engine.PrepareAsync(f.Root,request,default);await f.Engine.ExecuteAsync(f.Root,request,plan,default);
        f.Writer.Verify(x=>x.RunAsync(f.Root,CheckoutSubmodules.Arguments,It.IsAny<CancellationToken>()),operation=="commitCheckout"||checkout?Times.Once():Times.Never());
    }
    [Fact]
    public async Task StashApplyLetsGitDiagnoseOverlappingLocalFilesAndPreservesTheStashOnFailure()
    {
        using var f = new Fixture { Status = "? file.cs\0", Stashes = Selected + "\0Saved\0" };
        var request = f.Request("stashApply") with { DropStashAfterApply = true }; var plan = await f.Engine.PrepareAsync(f.Root, request, default);
        f.Writer.Setup(x => x.RunAsync(f.Root, It.IsAny<IReadOnlyList<string>>(), default)).ReturnsAsync(new LimitedGitOutput(1, "file.cs already exists, no checkout\nerror: could not restore untracked files from stash", false));
        var error = await Assert.ThrowsAsync<OperationFailedAppException>(() => f.Engine.ExecuteAsync(f.Root, request, plan, default));
        Assert.Contains("could not restore untracked files", error.Message); Assert.Equal("git_operation_failed", error.ErrorCode);
        var args = (IReadOnlyList<string>)Assert.Single(f.Writer.Invocations).Arguments[1]; Assert.Contains("apply", args); Assert.Contains("--index", args); Assert.DoesNotContain("drop", args);
    }
    [Theory]
    [InlineData(false)][InlineData(true)]
    public async Task CreatesBranchAtCommitWithOptionalCheckout(bool checkout)
    {
        using var f = new Fixture(); var request = f.Request("commitCreate") with { CheckoutAfterCreate = checkout }; var plan = await f.Engine.PrepareAsync(f.Root, request, default); await f.Engine.ExecuteAsync(f.Root, request, plan, default);
        var calls=f.Writer.Invocations.Select(call=>(IReadOnlyList<string>)call.Arguments[1]).ToArray();Assert.Equal(checkout?2:1,calls.Length);Assert.Equal("branch",calls[0][0]);if(checkout)Assert.Equal("switch",calls[1][0]);
    }
    [Theory]
    [InlineData(false, false)][InlineData(false, true)][InlineData(true, false)][InlineData(true, true)]
    public async Task CherryPickHonorsCommitAndOriginOptionsWithoutASecondUserReview(bool noCommit, bool appendOrigin)
    {
        using var f = new Fixture(); var request = f.Request("commitCherryPick") with { NoCommit = noCommit, AppendOrigin = appendOrigin };
        var plan = await f.Engine.PrepareAsync(f.Root, request, default); f.Writer.VerifyNoOtherCalls(); await f.Engine.ExecuteAsync(f.Root, request, plan, default);
        var args = (IReadOnlyList<string>)f.Writer.Invocations.Single().Arguments[1]; Assert.Equal(noCommit, args.Contains("--no-commit")); Assert.Equal(appendOrigin, args.Contains("-x")); Assert.Equal(Selected, args.Last());
        Assert.NotEqual(plan.Token, (await f.Engine.PrepareAsync(f.Root, request with { NoCommit = !noCommit }, default)).Token);
    }
    [Theory]
    [InlineData(0, false, true)][InlineData(1, false, false)][InlineData(128, false, null)][InlineData(0, true, null)]
    public async Task CherryPickPreviewsTheCommitDeltaAgainstTheCorrectParent(int exit, bool truncated, bool? clean)
    {
        using var f = new Fixture { Merge = true };
        f.Reader.Setup(x => x.RunLimitedAsync(f.Root, It.Is<IReadOnlyList<string>>(args => args[0] == "merge-tree" && args.Contains("--merge-base=" + Grandparent)), It.IsAny<int>(), It.IsAny<CancellationToken>())).ReturnsAsync(new LimitedGitOutput(exit, "tree", truncated));
        var request = f.Request("commitCherryPick") with { Destination = "2" }; var plan = await f.Engine.PrepareAsync(f.Root, request, default); Assert.Equal(clean, plan.CanMerge); f.Writer.VerifyNoOtherCalls();
    }
    [Theory]
    [InlineData(0, false, true)][InlineData(1, false, false)][InlineData(128, false, null)][InlineData(0, true, null)]
    public async Task RevertPreviewsTheInverseDeltaAgainstTheSelectedMainline(int exit, bool truncated, bool? clean)
    {
        using var f = new Fixture { Merge = true };
        f.Reader.Setup(x => x.RunLimitedAsync(f.Root, It.Is<IReadOnlyList<string>>(args => args[0] == "merge-tree" && args.Contains("--merge-base=" + Selected) && args.Last() == Grandparent), It.IsAny<int>(), It.IsAny<CancellationToken>())).ReturnsAsync(new LimitedGitOutput(exit, "tree", truncated));
        var plan = await f.Engine.PrepareAsync(f.Root, f.Request("commitRevert") with { Destination = "2" }, default);
        Assert.Equal(clean, plan.CanMerge); f.Writer.VerifyNoOtherCalls();
    }
    [Fact]
    public async Task CreatesAnnotatedTagsAtTheExactCommitEvenWhenTheOptionalMessageIsEmpty()
    {
        using var f = new Fixture(); var request = f.Request("commitTag") with { AnnotatedTag = true, Message = "" }; var plan = await f.Engine.PrepareAsync(f.Root, request, default); await f.Engine.ExecuteAsync(f.Root, request, plan, default);
        Assert.Equal(new[] { "tag", "-a", "-m", "new-ref", "--", "new-ref", Selected }, (IReadOnlyList<string>)f.Writer.Invocations.Single().Arguments[1]);
    }
    [Theory]
    [InlineData("headTruncated")][InlineData("headExit")][InlineData("headSha")]
    [InlineData("branchTruncated")][InlineData("branchExit")]
    [InlineData("ancestorTruncated")][InlineData("ancestorExit")]
    public async Task RejectsIncompleteOrFailedContextDiscoveryWithoutDispatchingWrites(string failure)
    {
        using var f = new Fixture();
        var command = failure.StartsWith("head", StringComparison.Ordinal) ? new[] { "rev-parse", "--verify", "HEAD" }
            : failure.StartsWith("branch", StringComparison.Ordinal) ? new[] { "symbolic-ref", "--quiet", "--short", "HEAD" }
            : new[] { "merge-base", "--is-ancestor", Selected, Head };
        f.Reader.Setup(x => x.RunLimitedAsync(f.Root, It.Is<IReadOnlyList<string>>(args => args.SequenceEqual(command)), It.IsAny<int>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(new LimitedGitOutput(failure.EndsWith("Exit", StringComparison.Ordinal) ? 2 : 0, failure == "headSha" ? "invalid" : Head, failure.EndsWith("Truncated", StringComparison.Ordinal)));
        await Assert.ThrowsAsync<OperationFailedAppException>(() => f.Engine.ContextAsync(f.Root, Selected, default)); f.Writer.VerifyNoOtherCalls();
    }
    [Theory]
    [InlineData("")][InlineData("wrong commit")]
    public async Task RejectsEmptyOrMismatchedCommitLineage(string lineage)
    {
        using var f = new Fixture();
        f.Reader.Setup(x => x.RunLimitedAsync(f.Root, It.Is<IReadOnlyList<string>>(args => args[0] == "rev-list"), It.IsAny<int>(), It.IsAny<CancellationToken>())).ReturnsAsync(new LimitedGitOutput(0, lineage, false));
        await Assert.ThrowsAsync<ValidationAppException>(() => f.Engine.ContextAsync(f.Root, Selected, default)); f.Writer.VerifyNoOtherCalls();
    }
    [Theory]
    [InlineData("unterminated")][InlineData("odd")][InlineData("invalidSha")]
    public async Task RejectsMalformedStashRecordsInsteadOfInventingReferences(string failure)
    {
        using var f = new Fixture { Stashes = failure == "unterminated" ? Selected + "\0message" : failure == "odd" ? Selected + "\0" : "not-a-sha\0message\0" };
        await Assert.ThrowsAsync<ValidationAppException>(() => f.Engine.ContextAsync(f.Root, Selected, default)); f.Writer.VerifyNoOtherCalls();
    }
    [Fact]
    public async Task ResolvesAStashAfterAnUnrelatedEntryAndAcceptsGitExitOneForAnUnbornHead()
    {
        using var f = new Fixture { Stashes = Parent + "\0other\0" + Selected + "\0selected\0" };
        f.Reader.Setup(x => x.RunLimitedAsync(f.Root, It.Is<IReadOnlyList<string>>(args => args.SequenceEqual(new[] { "rev-parse", "--verify", "HEAD" })), It.IsAny<int>(), It.IsAny<CancellationToken>())).ReturnsAsync(new LimitedGitOutput(1, "", false));
        var result = await f.Engine.ContextAsync(f.Root, Selected, default); Assert.Equal("stash@{1}", result.StashReference); Assert.Equal("", result.Head); Assert.False(result.IsAncestor); f.Writer.VerifyNoOtherCalls();
    }
    private const string Selected = "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb", NewStash = "eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee", Parent = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", Head = "cccccccccccccccccccccccccccccccccccccccc", Grandparent = "dddddddddddddddddddddddddddddddddddddddd";
    [Theory]
    [InlineData(false)][InlineData(true)]
    public async Task RevertsWithOptionalNoCommit(bool noCommit)
    {
        using var f = new Fixture(); var request = f.Request("commitRevert") with { NoCommit = noCommit };
        var plan = await f.Engine.PrepareAsync(f.Root, request, default); await f.Engine.ExecuteAsync(f.Root, request, plan, default);
        var args = (IReadOnlyList<string>)f.Writer.Invocations.Single().Arguments[1]; Assert.Equal(noCommit, args.Contains("--no-commit"));
        Assert.NotEqual(plan.Token, (await f.Engine.PrepareAsync(f.Root, request with { NoCommit = !noCommit }, default)).Token);
    }
    [Theory]
    [InlineData("WIP on feature/source: abc Saved", "feature/source")]
    [InlineData("On main: Saved", "main")][InlineData("Renamed message", null)][InlineData("On HEAD: Saved", null)]
    public async Task ReportsOnlyAnExplicitStashSource(string subject, string? expected)
    {
        using var f = new Fixture { Stashes = Selected + "\0Saved\0", Patch = subject };
        var context = await f.Engine.ContextAsync(f.Root, Selected, default); Assert.Equal(expected, context.SourceBranch);
        var plan = await f.Engine.PrepareAsync(f.Root, f.Request("stashApply"), default); Assert.Equal(expected, plan.SourceBranch); Assert.Equal("stash@{0}", plan.StashReference);
    }

    [Fact]
    public async Task StashApplicationRejectsADifferentActiveBranchThanTheOneShown()
    {
        using var f = new Fixture { Stashes = Selected + "\0Saved\0" };
        var request=f.Request("stashApply") with { ExpectedCurrentBranch="main" }; await f.Engine.PrepareAsync(f.Root,request,default);
        f.Branch="develop"; await Assert.ThrowsAsync<ConflictAppException>(()=>f.Engine.PrepareAsync(f.Root,request,default)); f.Writer.VerifyNoOtherCalls();
    }
    private sealed class Fixture : IDisposable
    {
        public string Root = Directory.CreateTempSubdirectory("gitcosmos-commit-menu-tests-").FullName;
        public string Stashes = "", Status = "", Branch = "main", Config = "", Refs = "", Patch = "@@ -1 +1 @@\n-old\n+new\n";
        public bool Ancestor = true, Merge, RootCommit, EmptyRange, NoHead, Fail, Truncated, InvalidSha, BadParents;
        public Mock<IBoundedGitProcessRunner> Reader = new(); public Mock<IGitMutationRunner> Writer = new(); public CommitOperations Engine;
        public Fixture()
        {
            Directory.CreateDirectory(Path.Combine(Root, ".git"));
            Reader.Setup(x => x.RunLimitedAsync(It.IsAny<string>(), It.IsAny<IReadOnlyList<string>>(), It.IsAny<int>(), It.IsAny<CancellationToken>())).ReturnsAsync((string path, IReadOnlyList<string> args, int _, CancellationToken _) =>
            {
                if (Fail) return new LimitedGitOutput(128, "", false);
                if (args[0] == "merge-base") return new(Ancestor ? 0 : 1, "", Truncated);
                if (args[0] == "symbolic-ref") return new(Branch.Length == 0 ? 1 : 0, Branch, Truncated);
                if (args[0] == "rev-parse" && args.Contains("HEAD")) return new(NoHead ? 128 : 0, NoHead ? "" : Head, false);
                var output = args[0] switch
                {
                    "rev-parse" => args.Contains("--absolute-git-dir") || args.Contains("--git-common-dir") ? Path.Combine(Root, ".git") : InvalidSha ? "invalid" : args[^1].Replace("^{commit}", ""),
                    "rev-list" => args[^1] + (RootCommit ? "" : " " + (BadParents ? "invalid" : args[^1] == Parent ? Grandparent : Parent) + (Merge ? " " + Grandparent : "")),
                    "stash" when args[1] == "list" => Stashes,
                    "stash" => Patch,
                    "status" => Status,
                    "for-each-ref" => Refs,
                    "ls-files" => Config,
                    "diff" => args.Contains("--name-status") ? "M\0file.cs\0" : Patch,
                    "show" when args.Contains("--format=%T") => Parent,
                    "commit-tree" => NewStash + "\n",
                    "show" => Patch,
                    "log" => EmptyRange ? "" : args.Contains(Grandparent + ".." + Head) ? Log(Parent, Grandparent) + Log(Selected, Parent) + Log(Head, Selected) : args.Contains(Selected + ".." + Head) ? Log(Head, Selected) : Log(Selected, Parent) + Log(Head, Selected),
                    _ => ""
                };
                return new LimitedGitOutput(0, output, Truncated);
            });
            Writer.Setup(x => x.RunAsync(It.IsAny<string>(), It.IsAny<IReadOnlyList<string>>(), It.IsAny<CancellationToken>())).ReturnsAsync(new LimitedGitOutput(0, "", false)); Engine = new(Reader.Object, Writer.Object);
        }
        private static string Log(string sha, string parent) => string.Join('\0', new[] { sha, parent, "Author", "author@example.invalid", "2026-11-28T12:00:00Z", "Subject", "", "Subject\n" }) + "\0";
        public RepositoryBranchRequest Request(string operation) => new(1, 0, operation, Selected, "new-ref", Destination: operation == "commitReset" ? "mixed" : "1", Message: "New message", Confirmation: operation == "stashDelete" ? "stash@{0}" : Selected);
        public void Dispose() => Directory.Delete(Root, true);
    }
    [Theory]
    [InlineData(true)][InlineData(false)]
    public async Task ReadsAncestryParentsCurrentBranchAndOrdinalStashReferences(bool ancestor)
    { using var f = new Fixture { Ancestor = ancestor, Stashes = Selected + "\0On main: Saved\0" }; var context = await f.Engine.ContextAsync(f.Root, Selected, default); Assert.Equal(ancestor, context.IsAncestor); Assert.Equal([Parent], context.Parents); Assert.Equal("main", context.CurrentBranch); Assert.Equal("stash@{0}", context.StashReference); f.Writer.VerifyNoOtherCalls(); }
    [Fact]
    public async Task RepresentsDetachedAndUnbornHeadsWithoutInventingAncestry()
    { using var f = new Fixture { NoHead = true, Branch = "", RootCommit = true }; var context = await f.Engine.ContextAsync(f.Root, Selected, default); Assert.Equal("", context.Head); Assert.Equal("", context.CurrentBranch); Assert.Empty(context.Parents); Assert.False(context.IsAncestor); Assert.Null(context.StashReference); }
    [Theory]
    [InlineData("commitCreate")][InlineData("commitTag")][InlineData("commitCheckout")][InlineData("commitCherryPick")][InlineData("commitRevert")][InlineData("commitReset")][InlineData("commitRebase")][InlineData("commitInteractiveRebase")][InlineData("commitReword")][InlineData("commitEdit")][InlineData("commitSquash")][InlineData("commitFixup")][InlineData("commitDrop")]
    public async Task ReviewsCommitOperationsBeforeExecutingOnlyTheirCapturedArguments(string operation)
    {
        using var f = new Fixture(); var request = f.Request(operation); var plan = await f.Engine.PrepareAsync(f.Root, request, default); Assert.Equal(64, plan.Token.Length); f.Writer.VerifyNoOtherCalls();
        if (operation == "commitInteractiveRebase") { request = request with { Steps = plan.Commits.Select(commit => new RebaseStep(commit.Sha, "pick")).ToArray() }; plan = await f.Engine.PrepareAsync(f.Root, request, default); }
        await f.Engine.ExecuteAsync(f.Root, request, plan, default); Assert.NotEmpty(f.Writer.Invocations); var args = (IReadOnlyList<string>)f.Writer.Invocations[0].Arguments[1]; Assert.DoesNotContain("--force", args); if (operation == "commitCheckout") Assert.Contains("--no-overwrite-ignore", args); if (operation == "commitReset") Assert.Contains("--mixed", args);
        f.Config = "index changed"; Assert.NotEqual(plan.Token, (await f.Engine.PrepareAsync(f.Root, request, default)).Token);
    }
    [Theory]
    [InlineData("stashApply")][InlineData("stashRename")][InlineData("stashDelete")]
    public async Task AppliesWithoutDroppingAndRenamesOrDropsOnlyAReviewedStash(string operation)
    {
        using var f = new Fixture { Stashes = Selected + "\0Saved\0" }; var request = f.Request(operation) with { Upstream = operation == "stashDelete" ? "stash@{0}" : "", Confirmation = operation == "stashDelete" ? "no-typed-confirmation" : "" }; var plan = await f.Engine.PrepareAsync(f.Root, request, default);
        f.Writer.Setup(x => x.RunAsync(f.Root, It.IsAny<IReadOnlyList<string>>(), default)).ReturnsAsync((string _, IReadOnlyList<string> args, CancellationToken _) => { if (args[1] == "store") f.Stashes = NewStash + "\0On main: New message\0" + f.Stashes; return new LimitedGitOutput(0, "", false); });
        await f.Engine.ExecuteAsync(f.Root, request, plan, default); var commands = f.Writer.Invocations.Select(call => (IReadOnlyList<string>)call.Arguments[1]).ToArray(); if (operation == "stashApply") { Assert.Single(commands); Assert.Contains("--index", commands[0]); Assert.DoesNotContain(commands, args => args.Contains("drop")); } if (operation == "stashRename") { Assert.Equal(2, commands.Length); Assert.Equal("stash@{1}", commands[1][^1]); } if (operation == "stashDelete") Assert.Equal("stash@{0}", commands[0][^1]);
    }
    [Fact]
    public async Task AppliesStashAndDropsOnlyTheSelectedOrdinalWhenRequested()
    {
        using var f = new Fixture { Stashes = Parent + "\0Other\0" + Selected + "\0Selected\0" };
        var request = f.Request("stashApply") with { Upstream = "stash@{1}", DropStashAfterApply = true };
        var plan = await f.Engine.PrepareAsync(f.Root, request, default);
        await f.Engine.ExecuteAsync(f.Root, request, plan, default);
        var commands = f.Writer.Invocations.Select(call => (IReadOnlyList<string>)call.Arguments[1]).ToArray();
        Assert.Equal(2, commands.Length); Assert.Equal(new[] { "stash", "apply", "--index", Selected }, commands[0]); Assert.Equal(new[] { "stash", "drop", "stash@{1}" }, commands[1]);
    }
    [Fact]
    public async Task ExportsCommitStashAndLocalComparisonPatchesWithoutMutatingGit()
    {
        using var f = new Fixture(); Assert.Equal(f.Patch, await f.Engine.PatchAsync(f.Root, new(1, Selected), default)); f.RootCommit = true; Assert.Equal(f.Patch, await f.Engine.PatchAsync(f.Root, new(1, Selected), default)); f.Stashes = Selected + "\0Saved\0"; Assert.Equal(f.Patch, await f.Engine.PatchAsync(f.Root, new(1, Selected), default)); Assert.Equal(f.Patch, await f.Engine.PatchAsync(f.Root, new(1, Selected, Local: true, Path: "src/file.cs"), default)); Assert.Equal(f.Patch, await f.Engine.PatchAsync(f.Root, new(1, Selected, Local: true), default)); Assert.Single(await f.Engine.ComparisonAsync(f.Root, Selected, default)); await Assert.ThrowsAsync<ValidationAppException>(() => f.Engine.PatchAsync(f.Root, new(1, Selected, Local: true, Path: "../outside"), default)); f.Writer.VerifyNoOtherCalls();
    }
    [Fact]
    public async Task RefusesChangedWorkingTreesPendingOperationsAndUnsafeConfirmations()
    {
        using var f = new Fixture { Status = " M file.cs\0" }; var request = f.Request("commitReset"); await Assert.ThrowsAsync<ConflictAppException>(() => f.Engine.PrepareAsync(f.Root, request, default)); f.Status = "";
        await Assert.ThrowsAsync<ValidationAppException>(() => f.Engine.PrepareAsync(f.Root, request with { Confirmation = "wrong" }, default)); await Assert.ThrowsAsync<ValidationAppException>(() => f.Engine.PrepareAsync(f.Root, request with { Destination = "unsafe" }, default)); f.Branch = ""; await Assert.ThrowsAsync<ValidationAppException>(() => f.Engine.PrepareAsync(f.Root, request, default)); f.Branch = "main";
        File.WriteAllText(Path.Combine(f.Root, ".git", "CHERRY_PICK_HEAD"), Selected); await Assert.ThrowsAsync<ConflictAppException>(() => f.Engine.PrepareAsync(f.Root, request, default)); File.Delete(Path.Combine(f.Root, ".git", "CHERRY_PICK_HEAD"));
        await Assert.ThrowsAsync<NotFoundAppException>(() => f.Engine.PrepareAsync(f.Root, f.Request("stashApply"), default)); f.Stashes = Selected + "\0Saved\0"; await Assert.ThrowsAsync<ConflictAppException>(() => f.Engine.PrepareAsync(f.Root, f.Request("stashDelete") with { Upstream = "stash@{1}", Confirmation = "ignored" }, default)); await Assert.ThrowsAsync<ValidationAppException>(() => f.Engine.PrepareAsync(f.Root, f.Request("stashRename") with { Message = "bad\nmessage" }, default));
    }
    [Fact]
    public async Task ProtectsMergeMainlinesAndRebaseRanges()
    {
        using var f = new Fixture { Merge = true }; await Assert.ThrowsAsync<ValidationAppException>(() => f.Engine.PrepareAsync(f.Root, f.Request("commitCherryPick") with { Destination = "0" }, default)); var request = f.Request("commitRevert"); var plan = await f.Engine.PrepareAsync(f.Root, request, default); await f.Engine.ExecuteAsync(f.Root, request, plan, default); Assert.Contains("-m", (IReadOnlyList<string>)f.Writer.Invocations.Single().Arguments[1]); f.Merge = false; f.EmptyRange = true; await Assert.ThrowsAsync<ValidationAppException>(() => f.Engine.PrepareAsync(f.Root, f.Request("commitInteractiveRebase"), default)); f.EmptyRange = false; f.Ancestor = false; await Assert.ThrowsAsync<ValidationAppException>(() => f.Engine.PrepareAsync(f.Root, f.Request("commitDrop"), default)); f.Ancestor = true; await Assert.ThrowsAsync<ValidationAppException>(() => f.Engine.PrepareAsync(f.Root, f.Request("commitReword") with { Message = "" }, default));
        request = f.Request("commitInteractiveRebase"); plan = await f.Engine.PrepareAsync(f.Root, request, default); await Assert.ThrowsAsync<ValidationAppException>(() => f.Engine.PrepareAsync(f.Root, request with { Steps = [new(Head, "drop")] }, default)); await Assert.ThrowsAsync<ValidationAppException>(() => f.Engine.ExecuteAsync(f.Root, request, plan, default));
    }
    [Fact]
    public async Task ReportsReaderWriterAndMalformedContextFailuresWithoutAutomaticRecovery()
    {
        using var f = new Fixture(); await Assert.ThrowsAsync<ValidationAppException>(() => f.Engine.ContextAsync(f.Root, "not-a-sha", default)); f.InvalidSha = true; await Assert.ThrowsAsync<ValidationAppException>(() => f.Engine.ContextAsync(f.Root, Selected, default)); f.InvalidSha = false; f.BadParents = true; await Assert.ThrowsAsync<ValidationAppException>(() => f.Engine.ContextAsync(f.Root, Selected, default)); f.BadParents = false; f.Stashes = "malformed"; await Assert.ThrowsAsync<ValidationAppException>(() => f.Engine.ContextAsync(f.Root, Selected, default)); f.Stashes = ""; f.Fail = true; await Assert.ThrowsAsync<OperationFailedAppException>(() => f.Engine.ContextAsync(f.Root, Selected, default)); f.Fail = false; f.Truncated = true; await Assert.ThrowsAsync<OperationFailedAppException>(() => f.Engine.ContextAsync(f.Root, Selected, default)); f.Truncated = false;
        var request = f.Request("commitCheckout"); var plan = await f.Engine.PrepareAsync(f.Root, request, default); f.Writer.Setup(x => x.RunAsync(f.Root, It.IsAny<IReadOnlyList<string>>(), default)).ReturnsAsync(new LimitedGitOutput(1, "", false)); await Assert.ThrowsAsync<OperationFailedAppException>(() => f.Engine.ExecuteAsync(f.Root, request, plan, default));
    }
    [Fact]
    public async Task FacadeSerializesCommitWritesAndRefusesStaleReviewedPlans()
    {
        using var f = new Fixture(); var inspector = new Mock<IGitRepositoryInspector>(); inspector.Setup(x => x.InspectAsync(f.Root, default)).ReturnsAsync(new LocalGitRepository("Repo", f.Root, f.Root)); var facade = new RepositoryBranches(f.Reader.Object, f.Writer.Object, inspector.Object, Mock.Of<IRepositoryChangesReader>());
        Assert.Equal(Selected, (await facade.ReadCommitContextAsync(f.Root, Selected)).Sha); Assert.Equal(f.Patch, await facade.ReadPatchAsync(f.Root, new(1, Selected))); Assert.Single(await facade.ReadComparisonAsync(f.Root, Selected));
        var request = f.Request("commitCheckout"); var plan = await facade.PrepareAsync(f.Root, request); f.Config = "index changed"; await Assert.ThrowsAsync<ConflictAppException>(() => facade.ExecuteAsync(f.Root, new(request, plan.Token))); f.Writer.VerifyNoOtherCalls(); f.Config = ""; Assert.Equal(Selected, await facade.ExecuteAsync(f.Root, new(request, plan.Token)));
    }
    [Theory]
    [InlineData(true)][InlineData(false)]
    public async Task CommitReadEndpointsPreserveScopeCancellationAndCustomResponses(bool success)
    {
        var root = Path.GetFullPath("registered"); var query = new CommitActionQuery(1, Selected); var context = new CommitActionContext(Selected, Head, "main", true, [Parent], null); var catalog = new Mock<IRepositoryCatalogRepository>(); catalog.Setup(x => x.FindAsync(1, default)).ReturnsAsync(new GitRepository { Id = 1, LocalPath = root }); var branches = new Mock<IRepositoryBranches>(); branches.Setup(x => x.ReadCommitContextAsync(root, Selected, default)).ReturnsAsync(context); branches.Setup(x => x.ReadPatchAsync(root, query, default)).ReturnsAsync("patch"); branches.Setup(x => x.ReadComparisonAsync(root, Selected, default)).ReturnsAsync(Array.Empty<GitCommitFile>());
        var service = new RepositoryBranchService(catalog.Object, Mock.Of<IWorkspaceRepository>(), Mock.Of<IRepositoryLinkRepository>(), branches.Object); Assert.Same(context, (await service.GetCommitContextAsync(query)).Result); Assert.Equal("patch", (await service.GetPatchAsync(query)).Result); Assert.Empty((await service.GetComparisonAsync(query)).Result!); await Assert.ThrowsAsync<ValidationAppException>(() => service.GetCommitContextAsync(query with { Sha = "invalid" })); await Assert.ThrowsAsync<NotFoundAppException>(() => service.GetPatchAsync(query with { RepositoryId = 2 }));
        var mock = new Mock<IRepositoryBranchService>(); mock.Setup(x => x.GetCommitContextAsync(query, default)).ReturnsAsync(new CustomResponse<CommitActionContext> { Success = success }); mock.Setup(x => x.GetPatchAsync(query, default)).ReturnsAsync(new CustomResponse<string> { Success = success }); mock.Setup(x => x.GetComparisonAsync(query, default)).ReturnsAsync(new CustomResponse<IReadOnlyList<GitCommitFile>> { Success = success }); var controller = new RepositoryBranchController(mock.Object); foreach (var result in new[] { await controller.GetCommitContext(query, default), await controller.GetPatch(query, default), await controller.GetComparison(query, default) }) Assert.Equal(success ? 200 : 400, Assert.IsAssignableFrom<ObjectResult>(result).StatusCode);
    }
    [Theory]
    [InlineData("soft")][InlineData("mixed")][InlineData("hard")]
    public async Task RequiresAnExactConfirmationForEveryResetMode(string mode)
    { using var f = new Fixture(); var request = f.Request("commitReset") with { Destination = mode }; var plan = await f.Engine.PrepareAsync(f.Root, request, default); await f.Engine.ExecuteAsync(f.Root, request, plan, default); Assert.Contains("--" + mode, (IReadOnlyList<string>)f.Writer.Invocations.Single().Arguments[1]); }
    [Fact]
    public async Task ProtectsMissingStashesDuplicateRefsAndLightweightTags()
    {
        using var f = new Fixture(); f.Refs = "refs/heads/new-ref\n"; await Assert.ThrowsAsync<ConflictAppException>(() => f.Engine.PrepareAsync(f.Root, f.Request("commitCreate"), default)); f.Refs = "refs/remotes/origin/main\n"; var request = f.Request("commitTag") with { Message = "" }; var plan = await f.Engine.PrepareAsync(f.Root, request, default); await f.Engine.ExecuteAsync(f.Root, request, plan, default); Assert.DoesNotContain("-a", (IReadOnlyList<string>)f.Writer.Invocations.Single().Arguments[1]);
        await Assert.ThrowsAsync<ValidationAppException>(() => f.Engine.PrepareAsync(f.Root, request with { IsRemote = true }, default)); await Assert.ThrowsAsync<ValidationAppException>(() => f.Engine.PrepareAsync(f.Root, request with { Operation = "unknown" }, default)); f.Stashes = Selected + "\0Saved\0";
        foreach (var message in new[] { "", new string('x', 201) }) await Assert.ThrowsAsync<ValidationAppException>(() => f.Engine.PrepareAsync(f.Root, f.Request("stashRename") with { Message = message }, default));
        var rewrite = await f.Engine.PrepareAsync(f.Root, f.Request("commitReword"), default); Assert.True(rewrite.Published);
    }
    [Fact]
    public async Task RefusesToDropTheOldEntryWhenAStashRenameDidNotProduceTheExpectedReflog()
    { using var f = new Fixture { Stashes = Selected + "\0Saved\0" }; var request = f.Request("stashRename"); var plan = await f.Engine.PrepareAsync(f.Root, request, default); await Assert.ThrowsAsync<ConflictAppException>(() => f.Engine.ExecuteAsync(f.Root, request, plan, default)); Assert.Single(f.Writer.Invocations); }
    [Fact]
    public async Task DistinguishesOrdinalStashEntriesEvenWhenTheyShareTheSameSnapshotSha()
    {
        using var f = new Fixture { Stashes = Selected + "\0First\0" + Selected + "\0Second\0" }; var request = f.Request("stashDelete") with { Upstream = "stash@{1}", Confirmation = "stash@{1}" }; var plan = await f.Engine.PrepareAsync(f.Root, request, default); await f.Engine.ExecuteAsync(f.Root, request, plan, default); Assert.Equal("stash@{1}", ((IReadOnlyList<string>)f.Writer.Invocations.Single().Arguments[1])[^1]);
        foreach (var reference in new[] { "invalid", "stash@{999999999999}", "stash@{501}", "stash@{4}" }) await Assert.ThrowsAsync<ConflictAppException>(() => f.Engine.PrepareAsync(f.Root, request with { Upstream = reference }, default)); f.Stashes = Selected + "\0First\0" + Head + "\0Other\0"; await Assert.ThrowsAsync<ConflictAppException>(() => f.Engine.PrepareAsync(f.Root, request, default));
    }
    [Theory]
    [InlineData("Could not resolve host", "git_operation_failed")][InlineData("Name or service not known", "git_operation_failed")][InlineData("Authentication failed https://user:secret@example.com", "git_authentication")][InlineData("Permission denied", "git_authentication")][InlineData("could not read username", "git_authentication")][InlineData("terminal prompts disabled", "git_authentication")][InlineData("requested URL returned error: 403", "git_authentication")][InlineData("requested URL returned error: 401", "git_authentication")][InlineData("Write access to repository not granted", "git_authentication")][InlineData("non-fast-forward", "git_operation_failed")][InlineData("fetch first", "git_operation_failed")][InlineData("[rejected]", "git_operation_failed")][InlineData("hook declined", "git_operation_failed")][InlineData("pre-push hook", "git_operation_failed")][InlineData("failed to connect", "git_operation_failed")][InlineData("unable to access", "git_operation_failed")][InlineData("connection refused", "git_operation_failed")][InlineData("timed out", "git_operation_failed")][InlineData("fatal: sample failure", "git_operation_failed")][InlineData("token=private-value", "git_operation_failed")][InlineData("Authorization: Bearer private-value", "git_operation_failed")]
    public void PreservesGitDiagnosticsAndRedactsCredentialMaterial(string diagnostic, string errorCode)
    { var exception = GitFailure.From(new(1, "", false) { Error = diagnostic }); Assert.Equal(errorCode, exception.ErrorCode); if (diagnostic.Contains("secret", StringComparison.OrdinalIgnoreCase) || diagnostic.Contains("private-value", StringComparison.OrdinalIgnoreCase)) { Assert.DoesNotContain("secret", exception.Message); Assert.DoesNotContain("private-value", exception.Message); Assert.Contains("[redacted]", exception.Message); } else Assert.Contains(diagnostic, exception.Message); }
    [Fact]
    public async Task FailedStashApplyReturnsItsGitOutputAndErrorInsteadOfTheGenericOperationMessage()
    {
        using var f = new Fixture { Stashes = Selected + "\0On main: conflict\0" };
        var request = f.Request("stashApply"); var plan = await f.Engine.PrepareAsync(f.Root, request, default);
        f.Writer.Setup(x => x.RunAsync(f.Root, It.Is<IReadOnlyList<string>>(args => args.Contains("apply")), It.IsAny<CancellationToken>()))
            .ReturnsAsync(new LimitedGitOutput(1, "Already up to date.\nOn branch main", false) { Error = "error: could not restore untracked files from stash" });
        var error = await Assert.ThrowsAsync<OperationFailedAppException>(() => f.Engine.ExecuteAsync(f.Root, request, plan, default));
        Assert.Equal("git_operation_failed", error.ErrorCode); Assert.Contains("Already up to date.", error.Message); Assert.Contains("error: could not restore untracked files from stash", error.Message);
    }
    [Fact]
    public void CombinesGitStandardOutputAndErrorForTheDetailsDialog() { var exception = GitFailure.From(new(128, "Already up to date.\nOn branch main", false) { Error = "error: could not restore untracked files from stash" }); Assert.Equal("git_operation_failed", exception.ErrorCode); Assert.Contains("Already up to date.", exception.Message); Assert.Contains("\nerror: could not restore untracked files from stash", exception.Message); }
    [Fact]
    public void RetainsAuthenticationClassificationAndGitDiagnosticWithoutCredentialUrl() { var exception = GitFailure.From(new(128, "", false) { Error = "remote: Permission to private/repository denied to private-user." }); Assert.Equal("git_authentication", exception.ErrorCode); Assert.Contains("denied to private-user", exception.Message); }
    [Fact]
    public void BoundsLargeGitDiagnosticsBeforeReturningThemToTheClient() { var exception = GitFailure.From(new(1, new string('x', 15_000), false)); Assert.Equal("git_operation_failed", exception.ErrorCode); Assert.Equal(12_000, exception.Message.Length); }
    [Fact]
    public void AcceptsTheFullProcessResultIncludingItsStandardError() { var exception = GitFailure.FromCommand(new GitCommandResult(1, "") { Error = "fatal: permission denied" }); Assert.Equal("git_authentication", exception.ErrorCode); Assert.Contains("fatal: permission denied", exception.Message); }
}
