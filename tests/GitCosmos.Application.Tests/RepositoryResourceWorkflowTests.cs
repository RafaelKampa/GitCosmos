using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.DTOs.Requests.Repository;
using GitCosmos.Infrastructure.Git;
namespace GitCosmos.Application.Tests;
public class RepositoryResourceWorkflowTests
{
    private static async Task Configure(GitTestDirectory fixture, string root)
    {
        foreach (var setting in new[] { ("user.name", "Tests"), ("user.email", "tests@example.invalid"), ("commit.gpgSign", "false"), ("tag.gpgSign", "false"), ("core.autocrlf", "false") }) await fixture.RunAsync(root, "config", setting.Item1, setting.Item2);
        await fixture.RunAsync(root, "config", "core.hooksPath", Path.Combine(fixture.Root, "no-hooks")); await fixture.RunAsync(root, "config", "core.fsmonitor", "false");
    }
    private static RepositoryBranches Adapter()
    { var reader = new GitProcessRunner("git", TimeSpan.FromSeconds(10)); var inspector = new GitRepositoryInspector(reader); return new(reader, new GitMutationRunner(), inspector, new RepositoryChangesReader(reader, inspector)); }
    [Fact]
    public async Task RemoteEditingUsesNativeGitConfigAndRejectsAStalePlan()
    {
        await using var f = await GitTestDirectory.CreateAsync(); var root = f.RepositoryPath; await Configure(f, root);
        await f.RunAsync(root, "remote", "add", "origin", "https://example.com/old.git"); await f.RunAsync(root, "remote", "set-url", "--push", "origin", "https://example.com/push.git");
        var adapter = Adapter(); var request = new RepositoryBranchRequest(1,0,"remoteEdit","origin","upstream",Url:"https://example.com/new.git"); var shown = await adapter.PrepareAsync(root,request);
        await f.RunAsync(root,"config","remote.origin.url","https://example.com/changed.git"); await Assert.ThrowsAsync<ConflictAppException>(() => adapter.ExecuteAsync(root,new(request,shown.Token)));
        var plan = await adapter.PrepareAsync(root,request); await adapter.ExecuteAsync(root,new(request,plan.Token)); Assert.Equal("upstream",(await f.RunAsync(root,"remote")).Trim()); Assert.Equal(request.Url,(await f.RunAsync(root,"remote","get-url","upstream")).Trim()); Assert.Equal("https://example.com/push.git",(await f.RunAsync(root,"remote","get-url","--push","upstream")).Trim());
    }
    [Fact]
    public async Task CreatesPublishesInspectsAndLocallyDeletesTheExactAnnotatedTag()
    {
        await using var f = await GitTestDirectory.CreateAsync(); var root = f.RepositoryPath; await Configure(f, root); await File.WriteAllTextAsync(Path.Combine(root, "base.txt"), "base\n"); await f.RunAsync(root, "add", "--all"); await f.RunAsync(root, "commit", "-qm", "Base"); await f.RunAsync(root, "branch", "-M", "main");
        var remote = Path.Combine(f.Root, "remote.git"); await f.RunAsync(f.Root, "init", "--bare", "--quiet", "--template=", remote); await f.RunAsync(root, "remote", "add", "origin", remote);
        var adapter = Adapter(); var create = new RepositoryBranchRequest(1, 0, "tag", "main", "v1", Remote: "origin", AnnotatedTag: true, PublishTag: true); var plan = await adapter.PrepareAsync(root, create); await adapter.ExecuteAsync(root, new(create, plan.Token));
        Assert.Equal("tag", (await f.RunAsync(root, "cat-file", "-t", "refs/tags/v1")).Trim()); var tagObject = (await f.RunAsync(root, "rev-parse", "refs/tags/v1")).Trim(); Assert.Equal(tagObject, (await f.RunAsync(remote, "rev-parse", "refs/tags/v1")).Trim());
        var details = await adapter.PrepareAsync(root, new(1, 0, "tagDetails", "v1")); Assert.Equal(tagObject, details.Sha); Assert.Contains("Tests", details.Details);
        var delete = new RepositoryBranchRequest(1, 0, "tagDelete", "v1"); var deletion = await adapter.PrepareAsync(root, delete); await adapter.ExecuteAsync(root, new(delete, deletion.Token)); Assert.Equal("", await f.RunAsync(root, "tag", "--list", "v1")); Assert.Equal(tagObject, (await f.RunAsync(remote, "rev-parse", "refs/tags/v1")).Trim());
    }
    [Theory]
    [InlineData(false)][InlineData(true)]
    public async Task CherryPicksIntoACommitOrOnlyIntoTheIndexAsConfigured(bool noCommit)
    {
        await using var f = await GitTestDirectory.CreateAsync(); var root = f.RepositoryPath; await Configure(f, root); await File.WriteAllTextAsync(Path.Combine(root, "base.txt"), "base\n"); await f.RunAsync(root, "add", "--all"); await f.RunAsync(root, "commit", "-qm", "Base"); await f.RunAsync(root, "branch", "-M", "main"); var original = (await f.RunAsync(root, "rev-parse", "HEAD")).Trim();
        await f.RunAsync(root, "switch", "-c", "feature"); await File.WriteAllTextAsync(Path.Combine(root, "added.cs"), "class Added {}\n"); await f.RunAsync(root, "add", "--all"); await f.RunAsync(root, "commit", "-qm", "Feature"); var selected = (await f.RunAsync(root, "rev-parse", "HEAD")).Trim(); await f.RunAsync(root, "switch", "main");
        var adapter = Adapter(); var request = new RepositoryBranchRequest(1, 0, "commitCherryPick", selected, NoCommit: noCommit, AppendOrigin: true); var plan = await adapter.PrepareAsync(root, request); Assert.True(plan.CanMerge); Assert.False(File.Exists(Path.Combine(root, "added.cs"))); await adapter.ExecuteAsync(root, new(request, plan.Token));
        Assert.True(File.Exists(Path.Combine(root, "added.cs"))); if (noCommit) { Assert.Equal(original, (await f.RunAsync(root, "rev-parse", "HEAD")).Trim()); Assert.Contains("added.cs", await f.RunAsync(root, "diff", "--cached", "--name-only")); }
        else { Assert.Contains(selected, await f.RunAsync(root, "show", "-s", "--format=%B", "HEAD")); Assert.Equal("", await f.RunAsync(root, "status", "--porcelain")); }
    }
    [Fact]
    public async Task MovesAndRemovesOnlyTheConfiguredCleanSubmoduleUsingGitMetadata()
    {
        await using var f = await GitTestDirectory.CreateAsync(); var root = f.RepositoryPath; await Configure(f, root); var source = Path.Combine(f.Root, "source-module"); await f.RunAsync(f.Root, "init", "--quiet", "--template=", source); await Configure(f, source);
        await File.WriteAllTextAsync(Path.Combine(source, "code.cs"), "class Code {}\n"); await f.RunAsync(source, "add", "--all"); await f.RunAsync(source, "commit", "-qm", "Module");
        await f.RunAsync(root, "-c", "protocol.file.allow=always", "submodule", "add", "--", source, "libs/module"); await f.RunAsync(root, "commit", "-qm", "Add module"); var adapter = Adapter();
        var info = await adapter.PrepareAsync(root, new(1, 0, "submoduleDetails", "libs/module")); Assert.Equal(Path.Combine(root, "libs", "module"), info.Target);
        var move = new RepositoryBranchRequest(1, 0, "submoduleMove", "libs/module", Destination: "libs/moved"); var plan = await adapter.PrepareAsync(root, move); await adapter.ExecuteAsync(root, new(move, plan.Token)); Assert.False(Directory.Exists(Path.Combine(root, "libs", "module"))); Assert.True(File.Exists(Path.Combine(root, "libs", "moved", "code.cs"))); await f.RunAsync(root, "commit", "-qm", "Move module");
        var delete = new RepositoryBranchRequest(1, 0, "submoduleDelete", "libs/moved"); plan = await adapter.PrepareAsync(root, delete); await adapter.ExecuteAsync(root, new(delete, plan.Token)); Assert.False(Directory.Exists(Path.Combine(root, "libs", "moved"))); Assert.True(File.Exists(Path.Combine(source, "code.cs"))); Assert.Contains("libs/moved", await f.RunAsync(root, "diff", "--cached", "--name-only"));
    }
}
