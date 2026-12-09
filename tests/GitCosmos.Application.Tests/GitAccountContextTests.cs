using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.DTOs.Requests.Profile;
using GitCosmos.Application.Interfaces.Git;
using GitCosmos.Application.UseCases.Profiles;
using GitCosmos.Domain.Entities;
using GitCosmos.Domain.Interfaces.Repositories;
using GitCosmos.Infrastructure.Data;
using GitCosmos.Infrastructure.Repositories;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Moq;
namespace GitCosmos.Application.Tests;

public class GitAccountContextTests
{
    [Fact]
    public async Task ProfilesReferenceOnlyConnectedAccountsAndUseTheAccountServerInsteadOfStaleFormFields()
    {
        var profiles = new Mock<IGitProfileRepository>(); var accounts = new Mock<IGitAccountRepository>(); var vault = new Mock<IGitSecretStore>();
        accounts.Setup(x => x.FindAsync(4, It.IsAny<CancellationToken>())).ReturnsAsync(new GitAccount { Id = 4, Username = "account-user", ServerUrl = "https://github.com" });
        vault.Setup(x => x.Read(It.IsAny<string>())).Returns("secret"); profiles.Setup(x => x.GetAllAsync(It.IsAny<CancellationToken>())).ReturnsAsync([]);
        profiles.Setup(x => x.SaveAsync(It.IsAny<GitProfile>(), It.IsAny<CancellationToken>())).ReturnsAsync((GitProfile profile, CancellationToken _) => profile);
        var useCase = new GitProfileUseCase(profiles.Object, Mock.Of<IRepositoryCatalogRepository>(), Mock.Of<IWorkspaceRepository>(), Mock.Of<IRepositoryLinkRepository>(), Mock.Of<IGitGlobalIdentity>(), accounts.Object, vault.Object);
        var request = new SaveGitProfileRequest(0, "Work", "Author", "author@example.invalid", "https", "old.example", "old-user", GitAccountId: 4);
        var saved = (await useCase.SaveAsync(request, default)).Result!; Assert.Equal(4, saved.GitAccountId); Assert.Equal("github.com", saved.Host); Assert.Equal("account-user", saved.Username);
        await Assert.ThrowsAsync<ValidationAppException>(() => useCase.SaveAsync(request with { GitAccountId = 999 }, default));
        await Assert.ThrowsAsync<ValidationAppException>(() => useCase.SaveAsync(request with { Authentication = "system" }, default));
        vault.Setup(x => x.Read(It.IsAny<string>())).Returns((string?)null);
        await Assert.ThrowsAsync<ValidationAppException>(() => useCase.SaveAsync(request, default));
    }
    [Fact]
    public async Task SameRepositoryUsesThreeAccountsAndRotationInvalidatesPreparedFingerprints()
    {
        var profiles = new Mock<IGitProfileRepository>(); var accounts = new Mock<IGitAccountRepository>(); var vault = new Mock<IGitSecretStore>();
        var catalog = new Mock<IRepositoryCatalogRepository>(); var workspaces = new Mock<IWorkspaceRepository>(); var links = new Mock<IRepositoryLinkRepository>(); var global = new Mock<IGitGlobalIdentity>();
        catalog.Setup(x => x.FindAsync(1, It.IsAny<CancellationToken>())).ReturnsAsync(new GitRepository { Id = 1, LocalPath = Path.GetTempPath() });
        workspaces.Setup(x => x.ExistsAsync(It.IsAny<int>(), It.IsAny<CancellationToken>())).ReturnsAsync(true);
        links.Setup(x => x.GetAllAsync(It.IsAny<int>(), It.IsAny<CancellationToken>())).ReturnsAsync([new GitRepository { Id = 1 }]);
        profiles.Setup(x => x.GetBindingAsync(It.IsAny<int>(), It.IsAny<int>(), It.IsAny<CancellationToken>())).ReturnsAsync((int repository, int workspace, CancellationToken _) => new GitProfileBinding { GitProfileId = workspace == 0 ? 1 : workspace, Revision = "binding" });
        profiles.Setup(x => x.FindAsync(It.IsAny<int>(), It.IsAny<CancellationToken>())).ReturnsAsync((int id, CancellationToken _) => new GitProfile { Id = id, Name = "Profile " + id, Authentication = "https", GitAccountId = id, Revision = "profile" });
        var items = Enumerable.Range(1, 3).ToDictionary(id => id, id => new GitAccount { Id = id, Name = "Account " + id, Username = "user" + id, SecretKey = "key" + id });
        accounts.Setup(x => x.FindAsync(It.IsAny<int>(), It.IsAny<CancellationToken>())).ReturnsAsync((int id, CancellationToken _) => items.GetValueOrDefault(id));
        vault.Setup(x => x.Read(It.IsAny<string>())).Returns((string key) => "secret-" + key);
        global.Setup(x => x.ReadRemoteUrlsAsync(It.IsAny<string>(), It.IsAny<CancellationToken>())).ReturnsAsync(["https://github.com/user/repo.git"]);
        var useCase = new GitProfileUseCase(profiles.Object, catalog.Object, workspaces.Object, links.Object, global.Object, accounts.Object, vault.Object);
        foreach (var scope in new[] { (Workspace: 0, Account: 1), (Workspace: 2, Account: 2), (Workspace: 3, Account: 3) })
        {
            var result = await useCase.ResolveAsync(new(1, scope.Workspace), null, default);
            Assert.Equal(scope.Account, result.GitAccountId); Assert.Equal("user" + scope.Account, result.Credential!.Username);
        }
        var original = await useCase.ResolveAsync(new(1, 2), null, default); items[2].Revision = Guid.NewGuid().ToString("N");
        Assert.NotEqual(original.Fingerprint, (await useCase.ResolveAsync(new(1, 2), null, default)).Fingerprint);
        vault.Setup(x => x.Read("key2")).Returns((string?)null);
        var denied = await Assert.ThrowsAsync<OperationFailedAppException>(() => useCase.ResolveAsync(new(1, 2), null, default));
        Assert.Equal("git_authentication", denied.ErrorCode);
        // Settings remain usable for changing a disconnected account, without loading its secret.
        var metadata = await useCase.GetEffectiveAsync(new(1, 2), default);
        Assert.Equal("Account 2", metadata.Result!.AccountName);
        items[1].Provider = "bitbucket"; items[1].ServerUrl = "https://bitbucket.org/team"; items[1].Username = "user+tag@example.com";
        var bitbucket = await useCase.ResolveAsync(new(1, 0), null, default);
        Assert.Equal("x-bitbucket-api-token-auth", bitbucket.Credential!.Username); Assert.Equal(bitbucket.Credential.Username, bitbucket.Username);
    }
    [Fact]
    public async Task MigrationStoresOnlyMetadataAndRestrictsDeletingAnAccountUsedByAnActiveProfile()
    {
        await using var connection = new SqliteConnection("Data Source=:memory:"); await connection.OpenAsync();
        await using var db = new GitCosmosDbContext(new DbContextOptionsBuilder<GitCosmosDbContext>().UseSqlite(connection).Options);
        await db.Database.MigrateAsync(); Assert.Contains(await db.Database.GetAppliedMigrationsAsync(), migration => migration.EndsWith("_GitAccounts"));
        var accounts = new GitAccountRepository(db); var account = await accounts.SaveAsync(new() { Name = "A", Username = "user" }, default);
        Assert.Single(await accounts.GetAllAsync(default)); Assert.Equal(account, await accounts.FindAsync(account.Id, default));
        db.GitProfiles.Add(new() { Name = "P", NameKey = "P", GitAccountId = account.Id }); await db.SaveChangesAsync();
        await Assert.ThrowsAsync<ConflictAppException>(() => accounts.DeleteAsync(account, default));
        Assert.DoesNotContain(db.Model.FindEntityType(typeof(GitAccount))!.GetProperties(), property => property.Name.Contains("Token") || property.Name.Contains("Password"));
        db.GitProfiles.Single().Active = false; await db.SaveChangesAsync(); await accounts.DeleteAsync(account, default);
        Assert.Empty(await accounts.GetAllAsync(default)); Assert.Null(await accounts.FindAsync(account.Id, default));
    }
    [Fact]
    public async Task SshGenerationRequiresSafeNamesAndExplicitUnencryptedConsent()
    {
        var keys = new Mock<IGitSshKeys>(); var useCase = new GitSshUseCase(keys.Object);
        foreach (var name in new[] { "../outside", "with space", "", "/absolute", "semi;colon" })
            await Assert.ThrowsAsync<ValidationAppException>(() => useCase.GenerateAsync(new(name, "comment", true), default));
        await Assert.ThrowsAsync<ValidationAppException>(() => useCase.GenerateAsync(new("safe", "comment"), default));
        await Assert.ThrowsAsync<ValidationAppException>(() => useCase.GenerateAsync(new("safe", "bad\ncomment", true), default));
        keys.VerifyNoOtherCalls();
        var key = new GitSshKey("safe", "path", "ssh-ed25519 public");
        keys.Setup(x => x.GenerateAsync("safe", "comment", It.IsAny<CancellationToken>())).ReturnsAsync(key);
        keys.Setup(x => x.ListAsync(It.IsAny<CancellationToken>())).ReturnsAsync([key]); keys.Setup(x => x.AgentAvailableAsync(It.IsAny<CancellationToken>())).ReturnsAsync(true);
        Assert.Equal(key, (await useCase.GenerateAsync(new("safe", " comment ", true), default)).Result);
        Assert.True((await useCase.GetAsync(default)).Result!.AgentAvailable);
    }
}
