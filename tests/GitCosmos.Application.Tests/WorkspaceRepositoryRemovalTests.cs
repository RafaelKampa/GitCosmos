using GitCosmos.API.Controllers;
using GitCosmos.Application.Common;
using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.Interfaces.Services;
using GitCosmos.Application.Services;
using GitCosmos.Domain.Entities;
using GitCosmos.Domain.Interfaces.Repositories;
using GitCosmos.Infrastructure.Data;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Moq;
using WorkspaceStore = GitCosmos.Infrastructure.Repositories.WorkspaceRepository;

namespace GitCosmos.Application.Tests;

public class WorkspaceRepositoryRemovalTests
{
    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task RemovesRegistrationsOnlyWithExplicitChoiceAndPreservesOtherWorkspacesAndLocalFiles(bool removeRepositories)
    {
        var path = Path.Combine(Path.GetTempPath(), "gitcosmos-workspace-removal-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(Path.Combine(path, ".git"));
        await File.WriteAllTextAsync(Path.Combine(path, "keep.txt"), "local file");
        await File.WriteAllTextAsync(Path.Combine(path, ".git", "HEAD"), "ref: refs/heads/main\n");
        try
        {
            await using var connection = new SqliteConnection("Data Source=:memory:"); await connection.OpenAsync();
            await using var context = new GitCosmosDbContext(new DbContextOptionsBuilder<GitCosmosDbContext>().UseSqlite(connection).Options);
            await context.Database.MigrateAsync();
            var workspace = new Workspace { Name = "Remove", NameKey = "REMOVE" };
            var shared = new Workspace { Name = "Shared", NameKey = "SHARED" };
            var repo = new GitRepository { Name = "Target", LocalPath = path, PathKey = path.ToUpperInvariant() };
            var other = new GitRepository { Name = "Keep", LocalPath = "C:/Keep", PathKey = "C:/KEEP" };
            var profile = new GitProfile { Name = "Profile", NameKey = "PROFILE" };
            context.AddRange(workspace, shared, repo, other, profile); await context.SaveChangesAsync();
            context.WorkspaceRepositories.AddRange(new() { WorkspaceId = workspace.Id, GitRepositoryId = repo.Id }, new() { WorkspaceId = shared.Id, GitRepositoryId = repo.Id }, new() { WorkspaceId = shared.Id, GitRepositoryId = other.Id });
            context.GitProfileBindings.Add(new() { GitRepositoryId = repo.Id, GitProfileId = profile.Id });
            await context.SaveChangesAsync();
            var service = new WorkspaceService(new WorkspaceStore(context));
            var result = removeRepositories ? await service.DeleteWithRepositoriesAsync(workspace.Id) : await service.DeleteAsync(workspace.Id);
            Assert.True(result.Success); context.ChangeTracker.Clear();
            Assert.False((await context.Workspaces.SingleAsync(item => item.Id == workspace.Id)).Active);
            Assert.True((await context.Workspaces.SingleAsync(item => item.Id == shared.Id)).Active);
            Assert.Equal(removeRepositories ? 1 : 2, await context.GitRepositories.CountAsync());
            Assert.Equal(removeRepositories ? 1 : 2, await context.WorkspaceRepositories.CountAsync());
            Assert.Equal(removeRepositories ? 0 : 1, await context.GitProfileBindings.CountAsync());
            Assert.True(await context.GitRepositories.AnyAsync(item => item.Id == other.Id)); Assert.Single(await context.GitProfiles.ToListAsync());
            Assert.Equal("local file", await File.ReadAllTextAsync(Path.Combine(path, "keep.txt")));
            Assert.Equal("ref: refs/heads/main\n", await File.ReadAllTextAsync(Path.Combine(path, ".git", "HEAD")));
        }
        finally { Directory.Delete(path, true); }
    }

    [Fact]
    public async Task FailureRollsBackWorkspaceLinksAndRepositoryRemovalTogether()
    {
        await using var connection = new SqliteConnection("Data Source=:memory:"); await connection.OpenAsync();
        await using var context = new GitCosmosDbContext(new DbContextOptionsBuilder<GitCosmosDbContext>().UseSqlite(connection).Options);
        await context.Database.MigrateAsync();
        var workspace = new Workspace { Name = "Team", NameKey = "TEAM" };
        var repo = new GitRepository { Name = "Repo", LocalPath = "C:/Repo", PathKey = "C:/REPO" };
        context.AddRange(workspace, repo); await context.SaveChangesAsync();
        context.WorkspaceRepositories.Add(new() { WorkspaceId = workspace.Id, GitRepositoryId = repo.Id }); await context.SaveChangesAsync();
        await context.Database.ExecuteSqlRawAsync("CREATE TRIGGER fail_workspace_removal BEFORE UPDATE ON workspaces WHEN NEW.active = 0 BEGIN SELECT RAISE(ABORT, 'test rollback'); END;");
        await Assert.ThrowsAsync<DbUpdateException>(() => new WorkspaceService(new WorkspaceStore(context)).DeleteWithRepositoriesAsync(workspace.Id));
        context.ChangeTracker.Clear();
        Assert.True((await context.Workspaces.SingleAsync()).Active); Assert.Single(await context.GitRepositories.ToListAsync()); Assert.Single(await context.WorkspaceRepositories.ToListAsync());
    }

    [Fact]
    public async Task EmptyWorkspaceCanBeRemovedWithTheOptionEnabled()
    {
        await using var connection = new SqliteConnection("Data Source=:memory:"); await connection.OpenAsync();
        await using var context = new GitCosmosDbContext(new DbContextOptionsBuilder<GitCosmosDbContext>().UseSqlite(connection).Options);
        await context.Database.MigrateAsync(); var workspace = new Workspace { Name = "Empty", NameKey = "EMPTY" };
        context.Workspaces.Add(workspace); await context.SaveChangesAsync();
        Assert.True((await new WorkspaceService(new WorkspaceStore(context)).DeleteWithRepositoriesAsync(workspace.Id)).Success);
        Assert.Empty(await context.GitRepositories.ToListAsync());
    }

    [Fact]
    public async Task ExplicitRemovalValidatesAndPropagatesTheCancellationToken()
    {
        var repository = new Mock<IWorkspaceRepository>(); var service = new WorkspaceService(repository.Object);
        using var source = new CancellationTokenSource();
        await Assert.ThrowsAsync<ValidationAppException>(() => service.DeleteWithRepositoriesAsync(0, source.Token));
        await Assert.ThrowsAsync<NotFoundAppException>(() => service.DeleteWithRepositoriesAsync(8, source.Token));
        var workspace = new Workspace { Id = 8 }; repository.Setup(item => item.GetFullByIdAsync(8, source.Token)).ReturnsAsync(workspace);
        repository.Setup(item => item.DeleteWithRepositoriesAsync(workspace, source.Token)).ThrowsAsync(new OperationCanceledException(source.Token));
        await Assert.ThrowsAnyAsync<OperationCanceledException>(() => service.DeleteWithRepositoriesAsync(8, source.Token));
        repository.Verify(item => item.DeleteAsync(It.IsAny<Workspace>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task ControllerForwardsExplicitChoiceAndResponseEnvelope(bool success)
    {
        var service = new Mock<IWorkspaceService>(); using var source = new CancellationTokenSource();
        var response = new CustomResponse<int?> { Success = success };
        service.Setup(item => item.DeleteWithRepositoriesAsync(8, source.Token)).ReturnsAsync(response);
        var result = Assert.IsAssignableFrom<ObjectResult>(await new WorkspaceController(service.Object).DeleteWorkspace(8, source.Token, true));
        Assert.Same(response, result.Value); Assert.Equal(success ? 200 : 400, result.StatusCode);
        service.Verify(item => item.DeleteAsync(It.IsAny<int>(), It.IsAny<CancellationToken>()), Times.Never);
    }
}
