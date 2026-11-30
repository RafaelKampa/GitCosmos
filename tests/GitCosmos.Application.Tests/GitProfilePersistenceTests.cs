using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Domain.Entities;
using GitCosmos.Infrastructure.Data;
using GitCosmos.Infrastructure.Repositories;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
namespace GitCosmos.Application.Tests;

public class GitProfilePersistenceTests
{
    [Fact]
    public async Task MigratesAndPersistsProfilesAndBindingsWithoutCredentialColumns()
    {
        await using var connection = new SqliteConnection("Data Source=:memory:"); await connection.OpenAsync(); var options = new DbContextOptionsBuilder<GitCosmosDbContext>().UseSqlite(connection).Options;
        await using var db = new GitCosmosDbContext(options); await db.Database.MigrateAsync(); Assert.Contains(await db.Database.GetAppliedMigrationsAsync(), name => name.EndsWith("_GitProfiles"));
        var workspace = new Workspace { Name = "Team", NameKey = "TEAM" }; var repo = new GitRepository { Name = "Repo", LocalPath = "C:/repo", PathKey = "C:/REPO" }; db.AddRange(workspace, repo); await db.SaveChangesAsync(); var repository = new GitProfileRepository(db); var profile = await repository.SaveAsync(new() { Name = "One", NameKey = "ONE", AuthorName = "Author", AuthorEmail = "a@example.invalid" }, default);
        Assert.Single(await repository.GetAllAsync(default)); Assert.Equal(profile.Id, (await repository.FindAsync(profile.Id, default))!.Id);
        await repository.SetBindingAsync(new() { WorkspaceId = workspace.Id, GitProfileId = profile.Id }, default); await repository.SetBindingAsync(new() { GitRepositoryId = repo.Id, GitProfileId = profile.Id }, default);
        await Assert.ThrowsAsync<ConflictAppException>(() => repository.DeleteAsync(profile, default));
        await repository.SetBindingAsync(new() { WorkspaceId = workspace.Id, Mode = "machine" }, default); Assert.Equal("machine", (await repository.GetBindingAsync(0, workspace.Id, default))!.Mode);
        await repository.SetBindingAsync(new() { GitRepositoryId = repo.Id, Mode = "inherit" }, default); Assert.Null(await repository.GetBindingAsync(repo.Id, 0, default));
        await repository.DeleteAsync(profile, default); Assert.Empty(await repository.GetAllAsync(default)); Assert.Null(await repository.FindAsync(profile.Id, default));
        var fields = db.Model.FindEntityType(typeof(GitProfile))!.GetProperties().Select(p => p.Name).ToArray(); Assert.DoesNotContain(fields, p => p.Contains("Password") || p.Contains("Token") || p.Contains("Secret"));
        await repository.SetBindingAsync(new() { GitRepositoryId = repo.Id, Mode = "inherit" }, default);
    }
    [Fact]
    public async Task DetectsConcurrentProfileChangesAndBindingScopeConstraints()
    {
        await using var connection = new SqliteConnection("Data Source=:memory:"); await connection.OpenAsync(); var options = new DbContextOptionsBuilder<GitCosmosDbContext>().UseSqlite(connection).Options;
        await using var first = new GitCosmosDbContext(options); await first.Database.MigrateAsync(); var original = new GitProfile { Name = "A", NameKey = "A" }; first.Add(original); await first.SaveChangesAsync();
        await using var second = new GitCosmosDbContext(options); var repo = new GitProfileRepository(second); var stale = (await repo.FindAsync(original.Id, default))!;
        original.Revision = Guid.NewGuid().ToString("N"); await first.SaveChangesAsync(); stale.Name = "Changed"; stale.Revision = Guid.NewGuid().ToString("N"); await Assert.ThrowsAsync<ConflictAppException>(() => repo.SaveAsync(stale, default));
        first.GitProfileBindings.Add(new() { Mode = "machine" }); await Assert.ThrowsAsync<DbUpdateException>(() => first.SaveChangesAsync());
    }
}
