using GitCosmos.Application.DTOs.Requests.Repository;
using GitCosmos.Application.Validators.Repository;

namespace GitCosmos.Application.Tests;

public class GitOperationValidationTests
{
    [Theory]
    [InlineData("create")][InlineData("commitCreate")][InlineData("delete")][InlineData("rebase")][InlineData("commitRebase")][InlineData("interactiveRebase")][InlineData("commitInteractiveRebase")]
    public void LimitsSingleFormFlagsToTheirRespectiveOperations(string operation)
    {
        var validator = new RepositoryBranchRequestValidator(); var value = new RepositoryBranchRequest(1, 0, operation, "feature", NewName: operation == "create" ? "new" : "");
        var request = value with { CheckoutAfterCreate = operation is "create" or "commitCreate", DeleteRemoteCounterpart = operation == "delete", AutoStash = operation is "rebase" or "commitRebase", UpdateRefs = operation is "interactiveRebase" or "commitInteractiveRebase", BackupBranch = operation is "interactiveRebase" or "commitInteractiveRebase" };
        Assert.True(validator.Validate(request).IsValid);
        Assert.False(validator.Validate(new RepositoryBranchRequest(1, 0, "fetch", "feature", CheckoutAfterCreate: true, DeleteRemoteCounterpart: true, AutoStash: true, UpdateRefs: true, BackupBranch: true)).IsValid);
        Assert.True(validator.Validate(new RepositoryBranchRequest(1, 0, "checkout", "feature", LocalChangesAction: "stash")).IsValid);
        Assert.True(validator.Validate(new RepositoryBranchRequest(1, 0, "checkoutRemote", "origin/feature", NewName: "feature", IsRemote: true, LocalChangesAction: "discard")).IsValid);
        Assert.False(validator.Validate(new RepositoryBranchRequest(1, 0, "fetch", "feature", LocalChangesAction: "discard")).IsValid);
        Assert.False(validator.Validate(new RepositoryBranchRequest(1, 0, "checkoutRemote", "origin/feature", NewName: "feature", IsRemote: true, LocalChangesAction: "overwrite")).IsValid);
        Assert.False(validator.Validate(new RepositoryBranchRequest(1, 0, "checkoutRemote", "origin/feature", IsRemote: true, LocalChangesAction: "discard")).IsValid);
        Assert.True(validator.Validate(new RepositoryBranchRequest(1, 0, "stashApply", "commit", DropStashAfterApply: true)).IsValid);
        Assert.False(validator.Validate(new RepositoryBranchRequest(1, 0, "stashDelete", "commit", DropStashAfterApply: true)).IsValid);
    }
    [Fact]
    public void RejectsSpecializedFlagsForUnrelatedOperationsAndAcceptsResourceMenuCommands()
    {
        var validator = new RepositoryBranchRequestValidator();
        foreach (var action in new[] { "tagDetails", "tagPush", "tagDelete", "submoduleDetails", "submoduleUpdate", "submoduleMove", "submoduleDelete" }) Assert.True(validator.Validate(new RepositoryBranchRequest(1, 0, action, "resource")).IsValid);
        Assert.True(validator.Validate(new RepositoryBranchRequest(1, 0, "commitCherryPick", "commit", NoCommit: true, AppendOrigin: true)).IsValid);
        Assert.True(validator.Validate(new RepositoryBranchRequest(1, 0, "tag", "main", "v1", AnnotatedTag: true, PublishTag: true)).IsValid);
        Assert.True(validator.Validate(new RepositoryBranchRequest(1, 0, "addSubmodule", "repository", FetchNested: true)).IsValid);
        foreach (var request in new[] { new RepositoryBranchRequest(1, 0, "fetch", "main", NoCommit: true), new(1, 0, "fetch", "main", AppendOrigin: true), new(1, 0, "fetch", "main", AnnotatedTag: true), new(1, 0, "fetch", "main", PublishTag: true), new(1, 0, "fetch", "main", FetchNested: true) }) Assert.False(validator.Validate(request).IsValid);
    }
    [Fact]
    public void AllowsPushAndMergeOptionsOnlyForTheirOwnOperations()
    {
        var validator = new RepositoryBranchRequestValidator(); var push = new RepositoryBranchRequest(1, 0, "push", "main", ForcePush: true, PushAllTags: true);
        foreach (var force in new[] { false, true }) foreach (var tags in new[] { false, true }) Assert.True(validator.Validate(push with { ForcePush = force, PushAllTags = tags }).IsValid);
        Assert.True(validator.Validate(push).IsValid); Assert.False(validator.Validate(push with { Operation = "fetch" }).IsValid);
        foreach (var option in new[] { "default", "noFastForward", "fastForwardOnly", "squash" }) Assert.True(validator.Validate(new RepositoryBranchRequest(1, 0, "merge", "feature", MergeOption: option)).IsValid);
        Assert.False(validator.Validate(new RepositoryBranchRequest(1, 0, "merge", "feature", MergeOption: "unknown")).IsValid);
        Assert.False(validator.Validate(push with { MergeOption = "squash" }).IsValid);
        Assert.False(validator.Validate(push with { MergeOption = null! }).IsValid);
    }
    [Theory]
    [InlineData("create")][InlineData("rename")][InlineData("delete")][InlineData("checkout")]
    [InlineData("worktree")][InlineData("fastForward")][InlineData("push")][InlineData("pullRequest")]
    [InlineData("merge")][InlineData("rebase")][InlineData("interactiveRebase")][InlineData("tag")]
    [InlineData("setUpstream")][InlineData("unsetUpstream")][InlineData("fetch")][InlineData("checkoutRemote")]
    [InlineData("deleteRemote")][InlineData("pull")][InlineData("continue")][InlineData("abort")]
    [InlineData("addRemote")][InlineData("addSubmodule")][InlineData("updateSubmodules")]
    [InlineData("commitCreate")][InlineData("commitTag")][InlineData("commitCheckout")]
    [InlineData("commitCherryPick")][InlineData("commitRevert")][InlineData("commitReset")]
    [InlineData("commitRebase")][InlineData("commitInteractiveRebase")][InlineData("commitReword")]
    [InlineData("commitEdit")][InlineData("commitSquash")][InlineData("commitFixup")][InlineData("commitDrop")]
    [InlineData("stashApply")][InlineData("stashRename")][InlineData("stashDelete")]
    public void AcceptsEverySupportedBranchAndCommitOperationAtTheApiBoundary(string operation)
    {
        var request = new RepositoryBranchRequest(1, 0, operation, "main", operation is "delete" or "checkout" ? "" : "feature/new");
        var result = new RepositoryBranchRequestValidator().Validate(request);
        Assert.True(result.IsValid, result.ToString());
    }

    [Theory]
    [InlineData("info")][InlineData("patch")][InlineData("history")][InlineData("lineHistory")]
    [InlineData("blame")][InlineData("discard")][InlineData("stash")][InlineData("snapshot")]
    [InlineData("ignore")][InlineData("open")][InlineData("reveal")][InlineData("diff")][InlineData("line")]
    public void AcceptsEverySupportedLocalFileOperationWithoutAllowingArbitraryCommands(string operation)
    {
        var validator = new LocalFilesRequestValidator(); var request = new LocalFilesRequest(1, ["src/file.cs"], "working", operation);
        Assert.True(validator.Validate(request).IsValid); Assert.False(validator.Validate(request with { Action = operation + " --shell" }).IsValid);
    }

    [Theory]
    [InlineData(null)][InlineData("https://example.com/\nrepo")][InlineData("oversized")]
    public void RejectsUnsafeRemoteUrlsBeforeDispatchingOperations(string? url)
    {
        var request = new RepositoryBranchRequest(1, 0, "addRemote", "origin", Url: url == "oversized" ? new string('x', 3001) : url!);
        Assert.Contains(new RepositoryBranchRequestValidator().Validate(request).Errors, error => error.PropertyName == "Url");
    }

    [Theory]
    [InlineData("pick", 40)][InlineData("drop", 64)][InlineData("squash", 40)]
    [InlineData("fixup", 64)][InlineData("edit", 40)][InlineData("reword", 64)]
    [InlineData("pick", 64)][InlineData("drop", 40)][InlineData("squash", 64)]
    [InlineData("fixup", 40)][InlineData("edit", 64)][InlineData("reword", 40)]
    public void AcceptsSupportedRebaseStepsWithBothObjectIdLengths(string action, int length)
    {
        var request = new RepositoryBranchRequest(1, 0, "interactiveRebase", "main", Steps: [new(new string('a', length), action, action == "reword" ? "Updated commit message" : null)]);
        Assert.True(new RepositoryBranchRequestValidator().Validate(request).IsValid);
    }

    [Theory]
    [InlineData(null)][InlineData("")][InlineData(" ")][InlineData("bad\0message")]
    public void RejectsRewordWithoutAValidMessage(string? message)
    {
        var request = new RepositoryBranchRequest(1, 0, "interactiveRebase", "main", Steps: [new(new string('a', 40), "reword", message)]);
        Assert.Contains(new RepositoryBranchRequestValidator().Validate(request).Errors, error => error.PropertyName == "Steps");
    }

    [Fact]
    public void RejectsDiscardWithoutAFileAndDoesNotAcceptAnUnknownBranchOperation()
    {
        var request = new PrepareLinesRequest(null!, [1], new string('A', 64), "discard");
        Assert.False(new PrepareLinesRequestValidator().Validate(request).IsValid);
        Assert.False(new RepositoryBranchRequestValidator().Validate(new RepositoryBranchRequest(1, 0, "run-shell", "main")).IsValid);
    }
}
