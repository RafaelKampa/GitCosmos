using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.Common.Localization;
using GitCosmos.Application.DTOs.Requests.Repository;
using GitCosmos.Application.Interfaces.Git;
using GitCosmos.Application.Services;
using GitCosmos.Application.Validators.Repository;
using GitCosmos.Domain.Entities;
using GitCosmos.Domain.Interfaces.Repositories;
using GitCosmos.Infrastructure.Data;
using GitCosmos.Infrastructure.Git;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Moq;
using WorkspaceRepository = GitCosmos.Infrastructure.Repositories.WorkspaceRepository;

namespace GitCosmos.Application.Tests;

public class CosmicDialogOperationTests
{
    private const string Sha = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
    private static readonly RepositoryBranchPlan Plan = new(new string('b', 64), "create", "main", "new", Sha) { Head = Sha, Target = "origin", TargetSha = Sha, CurrentBranch = "main", StashReference = "stash@{2}", OperationState = "rebase" };

    [Theory]
    [InlineData("pt-BR", "O repositório selecionado não foi encontrado ou está inativo. Atualize a lista.")]
    [InlineData("es", "El repositorio seleccionado no se encontró o está inactivo. Actualice la lista.")]
    [InlineData("en", "The selected repository was not found or is inactive. Refresh the list.")]
    public async Task MissingSelectedRepositoryReturnsLocalizedNotFoundWithoutCreatingAWorkspace(string language, string expected)
    {
        RequestLanguage.Current = language;
        var repository = new Mock<IWorkspaceRepository>(MockBehavior.Strict);
        repository.Setup(item => item.NameExistsAsync("TEAM", default)).ReturnsAsync(false);
        repository.Setup(item => item.CreateWithRepositoriesAsync(It.IsAny<Workspace>(), It.Is<IReadOnlyList<int>>(ids => ids.Count == 1 && ids[0] == 404), default)).ReturnsAsync(0);
        var error = await Assert.ThrowsAsync<NotFoundAppException>(() => new WorkspaceService(repository.Object).CreateAsync(new("Team", [404])));
        Assert.Equal(expected, error.Message);
        repository.Verify(item => item.CreateAsync(It.IsAny<Workspace>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Theory]
    [InlineData("create")][InlineData("rename")][InlineData("delete")][InlineData("fetch")]
    [InlineData("push")][InlineData("merge")][InlineData("rebase")][InlineData("fastForward")]
    [InlineData("worktree")][InlineData("setUpstream")][InlineData("unsetUpstream")]
    [InlineData("addRemote")][InlineData("tagDelete")][InlineData("submoduleMove")]
    [InlineData("submoduleDelete")][InlineData("submoduleUpdate")][InlineData("commitTag")]
    [InlineData("commitCreate")][InlineData("commitCheckout")][InlineData("commitCherryPick")]
    [InlineData("commitReset")][InlineData("commitRebase")][InlineData("commitReword")]
    [InlineData("commitEdit")][InlineData("commitSquash")][InlineData("commitFixup")]
    [InlineData("commitDrop")][InlineData("commitInteractiveRebase")]
    public void ProducesOnlyCommandsForTheSelectedExistingOperation(string operation)
    {
        var request = new RepositoryBranchRequest(1,0,operation,"main","new",Remote:"origin",RemoteBranch:"main",Destination:"soft",Url:"https://host/repo.git");
        var commands = RepositoryCommandPreview.Build(request,Plan with { Operation=operation });
        Assert.NotEmpty(commands); Assert.All(commands,command=>Assert.StartsWith("git ",command));
        Assert.DoesNotContain(commands,command=>command.Contains("--force ",StringComparison.Ordinal));
    }

    [Theory]
    [InlineData("commitCherryPick", true)][InlineData("commitRevert", true)][InlineData("merge", false)]
    public void ValidatesNoCommitOnlyForSupportedOperations(string operation, bool allowed)
    {
        var request = new RepositoryBranchRequest(1, 0, operation, "main", NoCommit: true);
        Assert.Equal(allowed, new RepositoryBranchRequestValidator().Validate(request).IsValid);
        Assert.Equal(operation == "commitCherryPick", new RepositoryBranchRequestValidator().Validate(request with { NoCommit = false, AppendOrigin = true }).IsValid);
    }

    [Theory]
    [InlineData(false)][InlineData(true)]
    public void RevertPreviewAndExecutionShareNoCommitArguments(bool noCommit)
    {
        var request = new RepositoryBranchRequest(1, 0, "commitRevert", Sha, NoCommit: noCommit, Destination: "2");
        var context = new CommitActionContext(Sha, Sha, "main", true, [Sha, Sha], null);
        var args = RepositoryCommandArguments.Commit(request, context, ["-m", "2"]);
        Assert.Equal(noCommit, args.Contains("--no-commit")); Assert.Contains("--no-edit", args);
        Assert.Equal(RepositoryCommandPreview.Format(args), Assert.Single(RepositoryCommandPreview.Build(request, Plan with { ParentCount = 2 })));
    }

    [Theory]
    [InlineData(false, false, false)][InlineData(true, false, false)][InlineData(false, true, false)]
    [InlineData(false, false, true)][InlineData(true, true, true)]
    public void SubmodulePlansReflectEverySelectedOption(bool initialize, bool recursive, bool remote)
    {
        var request = new RepositoryBranchRequest(1, 0, "updateSubmodules", "repository", FetchNested: recursive, InitializeSubmodules: initialize, SubmoduleRemote: remote);
        var args = RepositoryCommandArguments.Group(request, ["libs/one", "libs/two"]);
        Assert.Equal(initialize, args.Contains("--init")); Assert.Equal(recursive, args.Contains("--recursive")); Assert.Equal(remote, args.Contains("--remote")); Assert.Equal("libs/two", args.Last());
        Assert.True(new RepositoryBranchRequestValidator().Validate(request).IsValid);
        var preview = Assert.Single(RepositoryCommandPreview.Build(request, Plan, ["libs/one", "libs/two"])); Assert.Contains("libs/one", preview);
        var child = RepositoryCommandArguments.Resource(request with { Operation = "submoduleUpdate", Name = "libs/one" }, Plan);
        Assert.Equal(initialize, child.Contains("--init")); Assert.Equal(recursive, child.Contains("--recursive")); Assert.Equal(remote, child.Contains("--remote"));
    }

    [Fact]
    public void InitializesSeparatelyAndSupportsTheSelectedSubmoduleBranch()
    {
        var init = new RepositoryBranchRequest(1, 0, "initSubmodules", "repository");
        Assert.Equal(new[] { "submodule", "init", "--", "libs/one" }, RepositoryCommandArguments.Group(init, ["libs/one"]));
        Assert.Contains("--recursive", RepositoryCommandArguments.Group(init with { FetchNested = true }, ["libs/one"]));
        Assert.True(new RepositoryBranchRequestValidator().Validate(init with { FetchNested = true }).IsValid);
        var add = init with { Operation = "addSubmodule", Url = "https://host/repo.git", Destination = "libs/new", SubmoduleBranch = "release", FetchNested = true };
        Assert.Contains("-b release", RepositoryCommandPreview.Build(add, Plan)[0]); Assert.Equal(2, RepositoryCommandPreview.Build(add, Plan).Length);
        Assert.True(new RepositoryBranchRequestValidator().Validate(add).IsValid);
        Assert.False(new RepositoryBranchRequestValidator().Validate(add with { SubmoduleBranch = "-option" }).IsValid);
        Assert.False(new RepositoryBranchRequestValidator().Validate(init with { SubmoduleBranch = "main" }).IsValid);
        Assert.False(new RepositoryBranchRequestValidator().Validate(init with { SubmoduleRemote = true }).IsValid);
    }

    [Fact]
    public void PreviewsSafeStashApplicationAndTheActualDropAfterSuccess()
    {
        var request = new RepositoryBranchRequest(1, 0, "stashApply", Sha);
        Assert.Equal("git stash apply --index " + Sha, Assert.Single(RepositoryCommandPreview.Build(request, Plan)));
        var commands = RepositoryCommandPreview.Build(request with { DropStashAfterApply = true }, Plan);
        Assert.Equal("git stash drop 'stash@{2}'", commands[1]); Assert.DoesNotContain(commands, value => value.Contains("stash pop"));
        Assert.Equal("git stash drop 'stash@{2}'", Assert.Single(RepositoryCommandPreview.Build(request with { Operation = "stashDelete" }, Plan)));
        Assert.Empty(RepositoryCommandPreview.Build(request with { Operation = "stashRename" }, Plan));
    }

    [Theory]
    [InlineData("checkout", "keep", 1)][InlineData("checkout", "stash", 3)][InlineData("checkout", "discard", 3)]
    [InlineData("checkoutRemote", "keep", 1)][InlineData("checkoutRemote", "stash", 3)]
    public void CheckoutPreviewIncludesOnlyTheSelectedLocalChangesPolicy(string operation, string policy, int count)
    {
        var request = new RepositoryBranchRequest(1, 0, operation, "origin/main", LocalChangesAction: policy);
        var commands = RepositoryCommandPreview.Build(request, Plan with { Operation = operation }); Assert.Equal(count, commands.Length);
        if (policy == "discard") { Assert.Equal("git reset --hard", commands[0]); Assert.Equal("git clean -fd", commands[1]); }
        if (policy == "stash") { Assert.Contains("--include-untracked", commands[0]); Assert.Equal("git stash pop --index", commands[^1]); }
    }

    [Fact]
    public void PreviewsBackupAndRebaseWithoutExposingTheInternalEditor()
    {
        var request = new RepositoryBranchRequest(1, 0, "interactiveRebase", "develop", UpdateRefs: true, BackupBranch: true);
        var commands = RepositoryCommandPreview.Build(request, Plan); Assert.Equal(2, commands.Length);
        Assert.Contains(RepositoryCommandPreview.BackupReference(Plan), commands[0]); Assert.Contains("--update-refs", commands[1]); Assert.Contains(Sha, commands[1]); Assert.DoesNotContain("sequence.editor", commands[1]);
        Assert.Single(RepositoryCommandPreview.Build(request with { BackupBranch = false, UpdateRefs = false }, Plan));
        Assert.Contains("--no-update-refs", RepositoryCommandPreview.Build(request with { UpdateRefs = false }, Plan)[1]);
    }

    [Fact]
    public void PreviewsPullAsFetchThenFastForwardAndPreservesProviderLinks()
    {
        var request = new RepositoryBranchRequest(1, 0, "pull", "origin/main", IsRemote: true);
        var commands = RepositoryCommandPreview.Build(request, Plan); Assert.Equal(2, commands.Length); Assert.Contains("refs/heads/main", commands[0]); Assert.Contains("--ff-only", commands[1]); Assert.Contains("FETCH_HEAD", commands[1]);
        foreach (var operation in new[] { "pullRequest", "tagDetails", "submoduleDetails", "remoteDetails", "remoteTest" }) Assert.Empty(RepositoryCommandPreview.Build(request with { Operation = operation }, Plan));
        Assert.Contains("--continue", Assert.Single(RepositoryCommandPreview.Build(request with { Operation = "continue" }, Plan)));
        Assert.Contains("--abort", Assert.Single(RepositoryCommandPreview.Build(request with { Operation = "abort" }, Plan)));
    }

    [Fact]
    public void PreviewsRemoteChangesAndTagPublicationWithoutInventingPushUrls()
    {
        var request = new RepositoryBranchRequest(1, 0, "remoteEdit", "origin", "upstream", Url: "https://host/repo.git");
        Assert.Equal(2, RepositoryCommandPreview.Build(request, Plan).Length);
        Assert.Single(RepositoryCommandPreview.Build(request with { NewName = "origin" }, Plan));
        Assert.Contains("remote remove", Assert.Single(RepositoryCommandPreview.Build(request with { Operation = "remoteDelete" }, Plan)));
        Assert.Contains("refs/tags/v1:refs/tags/v1", Assert.Single(RepositoryCommandPreview.Build(request with { Operation = "tagPush", Name = "v1", Remote = "origin" }, Plan)));
        Assert.Equal(2, RepositoryCommandPreview.Build(request with { Operation = "tag", NewName = "v1", PublishTag = true, Remote = "origin" }, Plan).Length);
    }

    [Fact]
    public void SanitizesAndQuotesCommandDisplay()
    {
        var command = RepositoryCommandPreview.Format(["commit", "-m", "it's a message", "https://user:password@host/repo", "token=private"]);
        Assert.Contains("'it''s a message'", command); Assert.DoesNotContain("password@", command); Assert.DoesNotContain("private", command); Assert.Contains("[redacted]", command);
        Assert.DoesNotContain("private", RepositoryCommandPreview.Redact("ssh://git:private@host/repo"));
        Assert.DoesNotContain("private", GitFailure.From(new LimitedGitOutput(1,"ssh://git:private@host/repo",false)).Message);
    }

    [Fact]
    public void CommitPreviewUsesTheSameMessageDescriptionAndAmendArgumentsAsExecution()
    {
        var request = new RepositoryEditRequest(1,0,"commit",[]," Subject ","Description",true,true);
        Assert.Equal(new[] { "commit", "-m", "Subject", "-m", "Description", "--amend" }, RepositoryCommandArguments.Edit(request,[],Sha));
        Assert.Equal(new[] { "commit", "-m", "Subject" }, RepositoryCommandArguments.Edit(request with { Description=" ", Amend=false },[],Sha));
        Assert.Contains("--all", RepositoryCommandArguments.Edit(request with { Operation="stage" },["file.txt"],Sha));
        Assert.Contains("--cached", RepositoryCommandArguments.Edit(request with { Operation="unstage" },["file.txt"],""));
        Assert.Contains("--staged", RepositoryCommandArguments.Edit(request with { Operation="unstage" },["file.txt"],Sha));
        Assert.Throws<ValidationAppException>(()=>RepositoryCommandArguments.Edit(request with { Operation="exec" },[],Sha));
    }

    [Fact]
    public async Task CreatesTheWorkspaceAndSelectedCatalogLinksInOneSave()
    {
        await using var connection = new SqliteConnection("Data Source=:memory:"); await connection.OpenAsync();
        await using var db = new GitCosmosDbContext(new DbContextOptionsBuilder<GitCosmosDbContext>().UseSqlite(connection).Options); await db.Database.EnsureCreatedAsync();
        db.GitRepositories.AddRange(new GitRepository { Name="One", LocalPath="C:/one", PathKey="C:/ONE" }, new GitRepository { Name="Two", LocalPath="C:/two", PathKey="C:/TWO" }); await db.SaveChangesAsync();
        var ids = await db.GitRepositories.Select(item => item.Id).ToArrayAsync(); var service = new WorkspaceService(new WorkspaceRepository(db));
        var result = await service.CreateAsync(new("Team", ids)); Assert.Equal(2, result.Result!.RepositoryCount); Assert.Equal(2, await db.WorkspaceRepositories.CountAsync());
        await Assert.ThrowsAsync<NotFoundAppException>(() => service.CreateAsync(new("Missing", [999]))); Assert.Equal(1, await db.Workspaces.CountAsync());
        foreach (var invalid in new[] { new[] { -1 }, new[] { ids[0], ids[0] }, Enumerable.Range(1,501).ToArray() }) await Assert.ThrowsAsync<ValidationAppException>(() => service.CreateAsync(new("Invalid", invalid)));
        var empty = await service.CreateAsync(new("Empty", [])); Assert.Equal(0, empty.Result!.RepositoryCount);
    }
}
