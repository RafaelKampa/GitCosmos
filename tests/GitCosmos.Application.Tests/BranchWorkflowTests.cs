using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.DTOs.Requests.Repository;
using GitCosmos.Infrastructure.Git;

namespace GitCosmos.Application.Tests;

public class BranchWorkflowTests
{
    [Theory]
    [InlineData("default")][InlineData("noFastForward")][InlineData("fastForwardOnly")][InlineData("squash")]
    public async Task RealGitHonorsMergeModesWithoutAPreliminaryMergeInTheWorkingTree(string mode)
    {
        await using var fixture = await GitTestDirectory.CreateConfiguredAsync(); var root = fixture.RepositoryPath;
        await File.WriteAllTextAsync(Path.Combine(root, "base.txt"), "base\n"); await fixture.RunAsync(root, "add", "--all"); await fixture.RunAsync(root, "commit", "-qm", "Base"); await fixture.RunAsync(root, "branch", "-M", "main");
        var original = (await fixture.RunAsync(root, "rev-parse", "HEAD")).Trim(); await fixture.RunAsync(root, "switch", "-c", "feature"); await File.WriteAllTextAsync(Path.Combine(root, "feature.txt"), "feature\n"); await fixture.RunAsync(root, "add", "--all"); await fixture.RunAsync(root, "commit", "-qm", "Feature");
        var feature = (await fixture.RunAsync(root, "rev-parse", "HEAD")).Trim(); await fixture.RunAsync(root, "switch", "main");
        var runner = new GitProcessRunner("git", TimeSpan.FromSeconds(10)); var inspector = new GitRepositoryInspector(runner); var adapter = new RepositoryBranches(runner, new GitMutationRunner(), inspector, new RepositoryChangesReader(runner, inspector));
        var request = new RepositoryBranchRequest(1, 0, "merge", "feature", MergeOption: mode); var plan = await adapter.PrepareAsync(root, request);
        Assert.True(plan.CanMerge); Assert.False(File.Exists(Path.Combine(root, "feature.txt"))); Assert.Equal(original, (await fixture.RunAsync(root, "rev-parse", "HEAD")).Trim());
        await adapter.ExecuteAsync(root, new(request, plan.Token)); Assert.True(File.Exists(Path.Combine(root, "feature.txt")));
        var actual = (await fixture.RunAsync(root, "rev-parse", "HEAD")).Trim();
        if (mode == "squash") { Assert.Equal(original, actual); Assert.Contains("feature.txt", await fixture.RunAsync(root, "diff", "--cached", "--name-only")); }
        else if (mode == "noFastForward") { Assert.NotEqual(feature, actual); Assert.Equal(3, (await fixture.RunAsync(root, "rev-list", "--parents", "-1", "HEAD")).Trim().Split(' ').Length); }
        else Assert.Equal(feature, actual);
    }
    [Fact]
    public async Task RealGitPushesAllTagsAndProtectsForcePushAgainstAnUnexpectedRemoteUpdate()
    {
        await using var fixture = await GitTestDirectory.CreateConfiguredAsync(); var root = fixture.RepositoryPath;
        await File.WriteAllTextAsync(Path.Combine(root, "base.txt"), "base\n"); await fixture.RunAsync(root, "add", "--all"); await fixture.RunAsync(root, "commit", "-qm", "Base"); var original = (await fixture.RunAsync(root, "rev-parse", "HEAD")).Trim();
        await fixture.RunAsync(root, "switch", "-c", "feature"); await File.WriteAllTextAsync(Path.Combine(root, "feature.txt"), "feature\n"); await fixture.RunAsync(root, "add", "--all"); await fixture.RunAsync(root, "commit", "-qm", "Feature"); var feature = (await fixture.RunAsync(root, "rev-parse", "HEAD")).Trim();
        var remote = Path.Combine(fixture.Root, "remote.git"); await fixture.RunAsync(fixture.Root, "init", "--bare", "--quiet", "--template=", remote); await fixture.RunAsync(root, "remote", "add", "origin", remote); await fixture.RunAsync(root, "push", "origin", "feature"); await fixture.RunAsync(root, "tag", "snapshot-tag");
        var runner = new GitProcessRunner("git", TimeSpan.FromSeconds(10)); var inspector = new GitRepositoryInspector(runner); var adapter = new RepositoryBranches(runner, new GitMutationRunner(), inspector, new RepositoryChangesReader(runner, inspector));
        var request = new RepositoryBranchRequest(1, 0, "push", "feature", Remote: "origin", RemoteBranch: "feature", PushAllTags: true); var plan = await adapter.PrepareAsync(root, request); await adapter.ExecuteAsync(root, new(request, plan.Token));
        Assert.Equal(feature, (await fixture.RunAsync(remote, "rev-parse", "refs/tags/snapshot-tag")).Trim());
        await fixture.RunAsync(root, "switch", "main"); await fixture.RunAsync(root, "update-ref", "refs/heads/feature", original); request = request with { ForcePush = true, PushAllTags = false }; plan = await adapter.PrepareAsync(root, request); await adapter.ExecuteAsync(root, new(request, plan.Token));
        Assert.Equal(original, (await fixture.RunAsync(remote, "rev-parse", "refs/heads/feature")).Trim());
        plan = await adapter.PrepareAsync(root, request); await fixture.RunAsync(remote, "update-ref", "refs/heads/feature", feature);
        await Assert.ThrowsAsync<OperationFailedAppException>(() => adapter.ExecuteAsync(root, new(request, plan.Token))); Assert.Equal(feature, (await fixture.RunAsync(remote, "rev-parse", "refs/heads/feature")).Trim());
    }
    [Fact]
    public async Task RealGitCreatesRemoteBranchesTagsAndTrackingWithoutCheckout()
    {
        await using var fixture = await CreateScenarioAsync(remote: true); var root = fixture.RepositoryPath;
        var adapter = Adapter();
        Assert.Equal(2, (await adapter.ReadResourcesAsync(root)).Branches.Count);
        await Apply(adapter, root, Workflow("create", "origin/feature", true, "from-remote"));
        await Apply(adapter, root, Workflow("tag", newName: "v1"));
        await Apply(adapter, root, Workflow("tag", newName: "v2") with { Message = "Annotated tag" });
        await Apply(adapter, root, Workflow("setUpstream"));
        Assert.Equal("refs/remotes/origin/feature", (await fixture.RunAsync(root, "rev-parse", "--symbolic-full-name", "feature@{upstream}")).Trim());
        await Apply(adapter, root, Workflow("unsetUpstream"));
        Assert.Equal("main", (await fixture.RunAsync(root, "branch", "--show-current")).Trim());
        Assert.Equal((await fixture.RunAsync(root, "rev-parse", "feature")).Trim(), (await fixture.RunAsync(root, "rev-parse", "from-remote")).Trim());
        Assert.Equal("tag", (await fixture.RunAsync(root, "cat-file", "-t", "v2")).Trim());
    }

    [Theory]
    [InlineData(false)] [InlineData(true)]
    public async Task RealGitCreatesLocalOrRemoteWorktreesWithTheReviewedContent(bool isRemote)
    {
        await using var fixture = await CreateScenarioAsync(remote: isRemote); var root = fixture.RepositoryPath;
        var adapter = Adapter(); var worktree = Path.Combine(fixture.Root, "worktree espaço ' sample");
        await Apply(adapter, root, Workflow("worktree", isRemote ? "origin/feature" : "feature", isRemote, isRemote ? "worktree-remote" : "") with { Destination = worktree });
        Assert.Equal("feature\n", await File.ReadAllTextAsync(Path.Combine(worktree, "feature.txt")));
        if (isRemote) Assert.Equal("origin/feature", (await fixture.RunAsync(worktree, "rev-parse", "--abbrev-ref", "--symbolic-full-name", "@{upstream}")).Trim());
        await fixture.RunAsync(root, "worktree", "remove", worktree);
    }

    [Fact]
    public async Task RealGitFastForwardsCurrentAndInactiveBranchesAndDeletesThePublishedRemoteBranch()
    {
        await using var fixture = await CreateScenarioAsync(remote: true); var root = fixture.RepositoryPath; var adapter = Adapter();
        await fixture.RunAsync(root, "branch", "lagging");
        await Apply(adapter, root, Workflow("fastForward", "lagging")); await Apply(adapter, root, Workflow("fastForward", "main"));
        var feature = (await fixture.RunAsync(root, "rev-parse", "feature")).Trim();
        Assert.Equal(feature, (await fixture.RunAsync(root, "rev-parse", "lagging")).Trim());
        Assert.Equal(feature, (await fixture.RunAsync(root, "rev-parse", "main")).Trim());
        await Apply(adapter, root, Workflow("push", "main") with { RemoteBranch = "published" });
        await Apply(adapter, root, Workflow("fetch"));
        await Apply(adapter, root, Workflow("deleteRemote", "origin/published", true) with { Confirmation = "origin/published" });
        var runner = new GitProcessRunner("git", TimeSpan.FromSeconds(10));
        Assert.NotEqual(0, (await runner.RunAsync(Path.Combine(fixture.Root, "remote.git"), ["rev-parse", "--verify", "--quiet", "refs/heads/published"])).ExitCode);
    }

    [Fact]
    public async Task RealGitChecksOutTheRemoteBranchWithTracking()
    {
        await using var fixture = await CreateScenarioAsync(remote: true); var root = fixture.RepositoryPath; var adapter = Adapter();
        await Apply(adapter, root, Workflow("checkoutRemote", "origin/feature", true, "tracking-local"));
        Assert.Equal("tracking-local", (await fixture.RunAsync(root, "branch", "--show-current")).Trim());
        Assert.Equal("origin/feature", (await fixture.RunAsync(root, "rev-parse", "--abbrev-ref", "--symbolic-full-name", "@{upstream}")).Trim());
    }

    [Theory]
    [InlineData(false)] [InlineData(true)]
    public async Task RealGitRebasesDivergedHistoryAndPreservesBothSides(bool interactive)
    {
        await using var fixture = await CreateScenarioAsync(diverged: true); var root = fixture.RepositoryPath; var adapter = Adapter();
        var request = Workflow(interactive ? "interactiveRebase" : "rebase");
        var review = await adapter.PrepareAsync(root, request);
        if (interactive) { Assert.Single(review.Commits); request = request with { Steps = review.Commits.Select(commit => new RebaseStep(commit.Sha, "pick")).ToArray() }; }
        if (interactive) await Apply(adapter, root, request); else await adapter.ExecuteAsync(root, new(request, review.Token));
        Assert.True(File.Exists(Path.Combine(root, "feature.txt"))); Assert.True(File.Exists(Path.Combine(root, "current.txt")));
        Assert.Equal("main", (await fixture.RunAsync(root, "branch", "--show-current")).Trim());
    }

    [Fact]
    public async Task RealGitPullsFromTheReviewedRemoteBranch()
    {
        await using var fixture = await CreateScenarioAsync(remote: true); var root = fixture.RepositoryPath; var adapter = Adapter();
        await Apply(adapter, root, Workflow("pull", "origin/feature", true));
        Assert.Equal("feature\n", await File.ReadAllTextAsync(Path.Combine(root, "feature.txt")));
    }

    [Theory]
    [InlineData(false)] [InlineData(true)]
    public async Task RealGitRecoversFromMergeConflictOnlyAfterExplicitAbortOrContinue(bool continueMerge)
    {
        await using var fixture = await CreateScenarioAsync(diverged: true, conflict: true); var root = fixture.RepositoryPath; var adapter = Adapter();
        var request = Workflow("merge"); var plan = await adapter.PrepareAsync(root, request);
        await Assert.ThrowsAsync<OperationFailedAppException>(() => adapter.ExecuteAsync(root, new(request, plan.Token)));
        Assert.Equal("merge", (await adapter.ReadResourcesAsync(root)).OperationState);
        if (continueMerge)
        {
            await File.WriteAllTextAsync(Path.Combine(root, "file.txt"), "resolved\n");
            await fixture.RunAsync(root, "add", "--", "file.txt"); await Apply(adapter, root, Workflow("continue"));
            Assert.Equal("resolved\n", await File.ReadAllTextAsync(Path.Combine(root, "file.txt")));
        }
        else
        {
            await Apply(adapter, root, Workflow("abort"));
            Assert.Equal("current\n", await File.ReadAllTextAsync(Path.Combine(root, "file.txt")));
        }
        Assert.Equal("", (await adapter.ReadResourcesAsync(root)).OperationState);
    }

    private static RepositoryBranches Adapter()
    {
        var runner = new GitProcessRunner("git", TimeSpan.FromSeconds(10)); var inspector = new GitRepositoryInspector(runner);
        return new(runner, new GitMutationRunner(), inspector, new RepositoryChangesReader(runner, inspector));
    }
    private static RepositoryBranchRequest Workflow(string operation, string name = "feature", bool isRemote = false, string newName = "") =>
        new(1, 0, operation, name, newName, isRemote, "origin", "feature", Upstream: "refs/remotes/origin/feature", BaseBranch: "main");
    private static async Task Apply(RepositoryBranches adapter, string root, RepositoryBranchRequest request)
    {
        var plan = await adapter.PrepareAsync(root, request); await adapter.ExecuteAsync(root, new(request, plan.Token));
    }
    private static async Task<GitTestDirectory> CreateScenarioAsync(bool remote = false, bool diverged = false, bool conflict = false)
    {
        var fixture = await GitTestDirectory.CreateConfiguredAsync(); var root = fixture.RepositoryPath;
        try
        {
            await File.WriteAllTextAsync(Path.Combine(root, "file.txt"), "root\n"); await fixture.RunAsync(root, "add", "--all"); await fixture.RunAsync(root, "commit", "-qm", "Root");
            await fixture.RunAsync(root, "switch", "-c", "feature");
            await File.WriteAllTextAsync(Path.Combine(root, conflict ? "file.txt" : "feature.txt"), conflict ? "source\n" : "feature\n");
            await fixture.RunAsync(root, "add", "--all"); await fixture.RunAsync(root, "commit", "-qm", "Feature"); await fixture.RunAsync(root, "switch", "main");
            if (diverged)
            {
                await File.WriteAllTextAsync(Path.Combine(root, conflict ? "file.txt" : "current.txt"), "current\n");
                await fixture.RunAsync(root, "add", "--all"); await fixture.RunAsync(root, "commit", "-qm", "Current");
            }
            if (remote)
            {
                var destination = Path.Combine(fixture.Root, "remote.git");
                await fixture.RunAsync(fixture.Root, "init", "--bare", "--quiet", "--template=", destination);
                await fixture.RunAsync(root, "remote", "add", "origin", destination); await fixture.RunAsync(root, "push", "origin", "main", "feature"); await fixture.RunAsync(root, "fetch", "origin");
            }
            return fixture;
        }
        catch { await fixture.DisposeAsync(); throw; }
    }
}
