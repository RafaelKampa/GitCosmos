using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.DTOs.Requests.Repository;
using GitCosmos.Application.Interfaces.Git;
using GitCosmos.Application.Validators.Repository;
using GitCosmos.Infrastructure.Git;

namespace GitCosmos.Application.Tests;

public class CosmicDialogCoverageTests
{
    private const string Sha = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";

    [Theory]
    [InlineData(null)][InlineData("")][InlineData(" ")][InlineData("exec")]
    [InlineData("COMMIT")][InlineData("commitCreate ")][InlineData("commitTaG")]
    [InlineData("commitCheckouT")][InlineData("commitCherryPicK")][InlineData("commitReverT")]
    [InlineData("commitReseT")][InlineData("commitRebasE")][InlineData("stashApplY")]
    [InlineData("stashDeletE")][InlineData("stashRenamE")][InlineData("commit; git push")]
    public void CommitCommandConstructionRejectsUnknownOperationsInsteadOfProducingExecutableArguments(string? operation)
    {
        var request = new RepositoryBranchRequest(1, 0, operation!, Sha);
        var context = new CommitActionContext(Sha, Sha, "main", true, [], null);
        Assert.Throws<ValidationAppException>(() => RepositoryCommandArguments.Commit(request, context, []));
    }

    [Theory]
    [InlineData("exec")][InlineData("addRemote ")][InlineData("submoduleUpdate; git push")]
    public void OtherCommandConstructorsRejectUnrelatedOperations(string operation)
    {
        var request = new RepositoryBranchRequest(1, 0, operation, "main");
        var plan = new RepositoryBranchPlan("token", operation, "main", "", Sha);
        Assert.Throws<ValidationAppException>(() => RepositoryCommandArguments.Local(request, plan));
        Assert.Throws<ValidationAppException>(() => RepositoryCommandArguments.Group(request, []));
        Assert.Throws<ValidationAppException>(() => RepositoryCommandArguments.Resource(request, plan));
        Assert.Empty(RepositoryCommandArguments.Branch(request, plan, "main"));
        Assert.False(new RepositoryBranchRequestValidator().Validate(request).IsValid);
    }

    [Theory]
    [InlineData(null, true)][InlineData("", true)][InlineData("main", true)]
    [InlineData("bad\nbranch", false)][InlineData("bad\0branch", false)]
    public void ValidatesTheDisplayedStashDestinationBeforePreparingAnOperation(string? branch, bool valid)
    {
        var request = new RepositoryBranchRequest(1, 0, "stashApply", Sha, ExpectedCurrentBranch: branch);
        Assert.Equal(valid, new RepositoryBranchRequestValidator().Validate(request).IsValid);
    }

    [Fact]
    public void RejectsOversizedStashDestinationAndMessagesWithoutRelaxingTheirBoundaries()
    {
        var validator = new RepositoryBranchRequestValidator();
        var request = new RepositoryBranchRequest(1, 0, "stashApply", Sha, ExpectedCurrentBranch: new string('b', 256));
        Assert.Contains(validator.Validate(request).Errors, error => error.PropertyName == "ExpectedCurrentBranch");
        Assert.True(validator.Validate(request with { ExpectedCurrentBranch = new string('b', 255) }).IsValid);
        var reword = request with { Operation = "interactiveRebase", ExpectedCurrentBranch = null, Steps = [new(Sha, "reword", new string('m', 10001))] };
        Assert.Contains(validator.Validate(reword).Errors, error => error.PropertyName == "Steps");
        Assert.True(validator.Validate(reword with { Steps = [new(Sha, "reword", new string('m', 10000))] }).IsValid);
    }

    [Theory]
    [InlineData("remoteDetails")][InlineData("remoteEdit")][InlineData("remoteTest")][InlineData("remoteDelete")]
    public void AcceptsKnownRemoteOperationsAndRejectsStashOnlyFlags(string operation)
    {
        var validator = new RepositoryBranchRequestValidator();
        var request = new RepositoryBranchRequest(1, 0, operation, "origin", "upstream");
        Assert.True(validator.Validate(request).IsValid);
        Assert.False(validator.Validate(request with { DropStashAfterApply = true }).IsValid);
    }

    [Theory]
    [InlineData(false, false)][InlineData(true, false)][InlineData(false, true)][InlineData(true, true)]
    public void CommitTagArgumentsHonorAnnotationAndMessageIndependently(bool annotated, bool message)
    {
        var request = new RepositoryBranchRequest(1, 0, "commitTag", Sha, "v1", AnnotatedTag: annotated, Message: message ? "Release notes" : "");
        var args = RepositoryCommandArguments.Commit(request, new(Sha, Sha, "main", true, [], null), []);
        Assert.Equal(annotated || message, args.Contains("-a"));
        Assert.Equal(annotated || message, args.Contains("-m"));
        if (annotated || message) Assert.Equal(message ? "Release notes" : "v1", args[Array.IndexOf(args, "-m") + 1]);
        Assert.Equal(Sha, args[^1]);
    }

    [Fact]
    public void LocalBranchCreationWithCheckoutUsesTheReviewedSha()
    {
        var request = new RepositoryBranchRequest(1, 0, "create", "main", "feature", CheckoutAfterCreate: true);
        var plan = new RepositoryBranchPlan("token", "create", "main", "feature", Sha);
        Assert.Equal(new[] { "switch", "--no-guess", "--no-overwrite-ignore", "--no-recurse-submodules", "-c", "feature", "--", Sha }, RepositoryCommandArguments.Local(request, plan));
    }
}
