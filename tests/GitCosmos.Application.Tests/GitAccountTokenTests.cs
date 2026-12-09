using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.Common.Profiles;
using GitCosmos.Application.Interfaces.Git;
using GitCosmos.Domain.Entities;
using GitCosmos.Infrastructure.Git;
using GitCosmos.Application.DTOs.Responses.Profile;
using GitCosmos.Application.Services;
using GitCosmos.Domain.Interfaces.Repositories;
using Moq;
namespace GitCosmos.Application.Tests;

public class GitAccountTokenTests
{
    private sealed class Fixture
    {
        public readonly OAuthClock Clock = new(); public readonly Mock<IGitSecretStore> Vault = new(); public readonly Mock<IGitHubOAuthClient> OAuth = new(); public readonly GitAccount Account = new() { Username = "user" };
        public readonly Dictionary<string, string> Stored = []; public readonly GitAccountTokens Tokens;
        public Fixture()
        {
            Vault.Setup(x => x.Read(It.IsAny<string>())).Returns((string key) => Stored.GetValueOrDefault(key));
            Vault.Setup(x => x.Write(It.IsAny<string>(), It.IsAny<string>())).Callback((string key, string value) => Stored[key] = value);
            Vault.Setup(x => x.Delete(It.IsAny<string>())).Callback((string key) => Stored.Remove(key)); Tokens = new(Vault.Object, OAuth.Object, Clock);
            OAuth.Setup(x => x.RefreshAsync("ghr_old", It.IsAny<CancellationToken>())).ReturnsAsync(new GitHubOAuthToken("gho_new", "ghr_new", Clock.Now.AddHours(8), Clock.Now.AddDays(180)));
            OAuth.Setup(x => x.IdentifyAsync("gho_new", It.IsAny<CancellationToken>())).ReturnsAsync(new GitHubIdentity("17", "user"));
        }
        public void Seed(DateTimeOffset? expires, string refresh = "ghr_old", DateTimeOffset? refreshExpires = null) => Stored[Account.SecretKey] = new GitHubStoredCredential(new("gho_old", refresh, expires, refreshExpires), "17", "user").Encode();
    }
    [Fact]
    public async Task KeepsLegacyTokensAndDisconnectedAccountsCompatible()
    {
        var f = new Fixture(); Assert.Null(await f.Tokens.ReadAsync(f.Account, default)); f.Stored[f.Account.SecretKey] = "personal-token"; Assert.Equal("personal-token", await f.Tokens.ReadAsync(f.Account, default)); f.OAuth.VerifyNoOtherCalls();
    }
    [Theory]
    [InlineData(false)][InlineData(true)]
    public async Task DoesNotRenewAnUnexpiredOrNonExpiringToken(bool expires)
    {
        var f = new Fixture(); f.Seed(expires ? f.Clock.Now.AddHours(1) : null); Assert.Equal("gho_old", await f.Tokens.ReadAsync(f.Account, default)); f.OAuth.VerifyNoOtherCalls();
    }
    [Fact]
    public async Task ConcurrentReadersRenewOnceAndPersistTheRotatedRefreshTokenWithoutChangingMetadata()
    {
        var f = new Fixture(); var revision = f.Account.Revision; f.Seed(f.Clock.Now.AddSeconds(30));
        var result = await Task.WhenAll(f.Tokens.ReadAsync(f.Account, default), f.Tokens.ReadAsync(f.Account, default)); Assert.All(result, value => Assert.Equal("gho_new", value)); Assert.Contains("ghr_new", f.Stored[f.Account.SecretKey]); Assert.Equal(revision, f.Account.Revision); f.OAuth.Verify(x => x.RefreshAsync("ghr_old", It.IsAny<CancellationToken>()), Times.Once);
    }
    [Theory]
    [InlineData("json")][InlineData("null")][InlineData("provider")][InlineData("host")][InlineData("user")][InlineData("refresh")][InlineData("expired-refresh")][InlineData("subject")][InlineData("identity-login")][InlineData("empty-access")]
    public async Task RejectsCorruptionExpiredRefreshAndIdentityChangesWithoutFallback(string kind)
    {
        var f = new Fixture(); f.Seed(f.Clock.Now.AddSeconds(-1));
        if (kind == "json") f.Stored[f.Account.SecretKey] = GitHubStoredCredential.Prefix + "bad";
        if (kind == "null") f.Stored[f.Account.SecretKey] = GitHubStoredCredential.Prefix + "null";
        if (kind == "provider") f.Account.Provider = "azure"; if (kind == "host") f.Account.ServerUrl = "https://example.com"; if (kind == "user") f.Account.Username = "other";
        if (kind == "refresh") f.Seed(f.Clock.Now, ""); if (kind == "expired-refresh") f.Seed(f.Clock.Now, refreshExpires: f.Clock.Now.AddSeconds(-1));
        if (kind == "subject" || kind == "identity-login") f.OAuth.Setup(x => x.IdentifyAsync(It.IsAny<string>(), It.IsAny<CancellationToken>())).ReturnsAsync(new GitHubIdentity(kind == "subject" ? "99" : "17", kind == "identity-login" ? "other" : "user"));
        if (kind == "empty-access") f.Stored[f.Account.SecretKey] = new GitHubStoredCredential(new("", "", null, null), "17", "user").Encode();
        var original = f.Stored[f.Account.SecretKey]; await Assert.ThrowsAsync<AuthenticationFailedAppException>(() => f.Tokens.ReadAsync(f.Account, default)); Assert.Equal(original, f.Stored[f.Account.SecretKey]); f.Vault.Verify(x => x.Write(It.IsAny<string>(), It.IsAny<string>()), Times.Never);
    }
    [Fact]
    public async Task DisconnectWaitsForAnActiveRefreshAndRemovesTheRotatedSecret()
    {
        var f = new Fixture(); f.Seed(f.Clock.Now); var pending = new TaskCompletionSource<GitHubOAuthToken>(TaskCreationOptions.RunContinuationsAsynchronously);
        f.OAuth.Setup(x => x.RefreshAsync(It.IsAny<string>(), It.IsAny<CancellationToken>())).Returns(pending.Task);
        var read = f.Tokens.ReadAsync(f.Account, default); var remove = f.Tokens.DeleteAsync(f.Account.SecretKey, default); Assert.False(remove.IsCompleted);
        pending.SetResult(new("gho_new", "ghr_new", f.Clock.Now.AddHours(8), f.Clock.Now.AddDays(180))); await read; await remove; Assert.False(f.Stored.ContainsKey(f.Account.SecretKey));
    }
    [Fact]
    public async Task PreservesTheVaultOnProviderFailureAndHonorsCancellationBeforeReading()
    {
        var f = new Fixture(); f.Seed(f.Clock.Now); var original = f.Stored[f.Account.SecretKey]; f.OAuth.Setup(x => x.RefreshAsync(It.IsAny<string>(), It.IsAny<CancellationToken>())).ThrowsAsync(new OperationFailedAppException("offline"));
        await Assert.ThrowsAsync<OperationFailedAppException>(() => f.Tokens.ReadAsync(f.Account, default)); Assert.Equal(original, f.Stored[f.Account.SecretKey]);
        using var cancel = new CancellationTokenSource(); cancel.Cancel(); await Assert.ThrowsAnyAsync<OperationCanceledException>(() => f.Tokens.ReadAsync(f.Account, cancel.Token)); await Assert.ThrowsAnyAsync<OperationCanceledException>(() => f.Tokens.DeleteAsync(f.Account.SecretKey, cancel.Token));
        Assert.DoesNotContain("gho_old", new GitHubStoredCredential(new("gho_old", "", null, null), "17", "user").ToString());
    }
    [Fact]
    public async Task AccountServicesUseFreshAccessTokensAndKeepTheOAuthEnvelopeWhenOnlyMetadataChanges()
    {
        var f = new Fixture(); f.Account.Id = 7; f.Account.Name = "Work"; f.Seed(f.Clock.Now.AddHours(1)); var original = f.Stored[f.Account.SecretKey];
        var accounts = new Mock<IGitAccountRepository>(); accounts.Setup(x => x.FindAsync(7, It.IsAny<CancellationToken>())).ReturnsAsync(f.Account); accounts.Setup(x => x.SaveAsync(It.IsAny<GitAccount>(), It.IsAny<CancellationToken>())).ReturnsAsync(f.Account);
        var provider = new Mock<IGitAccountProvider>(); provider.Setup(x => x.GetRepositoriesAsync(f.Account, "gho_old", 1, It.IsAny<CancellationToken>())).ReturnsAsync(new GitHostedRepositoryPage([], 1, false));
        var service = new GitAccountService(accounts.Object, f.Vault.Object, provider.Object, f.Tokens);
        await service.TestAsync(7, default); await service.GetRepositoriesAsync(7, 1, default);
        await service.SaveAsync(new(7, "Renamed", "github", "https://github.com", "user", "", f.Account.Revision), default); Assert.Equal(original, f.Stored[f.Account.SecretKey]); provider.Verify(x => x.ValidateAsync(f.Account, "gho_old", It.IsAny<CancellationToken>()), Times.Exactly(2));
        await service.DisconnectAsync(7, f.Account.Revision, default); Assert.False(f.Stored.ContainsKey(f.Account.SecretKey)); await service.DeleteAsync(7, f.Account.Revision, default);
    }
    [Fact]
    public async Task ProfileResolutionUsesFreshTokensAndKeepsTheProfileInReconnectionErrors()
    {
        var f = new Fixture(); f.Account.Id = 7; f.Seed(f.Clock.Now); var profiles = new Mock<IGitProfileRepository>(); var accounts = new Mock<IGitAccountRepository>();
        var profile = new GitProfile { Id = 2, Name = "Work", Authentication = "https", GitAccountId = 7 };
        profiles.Setup(x => x.FindAsync(2, It.IsAny<CancellationToken>())).ReturnsAsync(profile); accounts.Setup(x => x.FindAsync(7, It.IsAny<CancellationToken>())).ReturnsAsync(f.Account);
        var service = new GitProfileService(profiles.Object, Mock.Of<IRepositoryCatalogRepository>(), Mock.Of<IWorkspaceRepository>(), Mock.Of<IRepositoryLinkRepository>(), Mock.Of<IGitGlobalIdentity>(), accounts.Object, f.Vault.Object, f.Tokens);
        Assert.Equal("gho_new", (await service.ResolveAsync(new(0, 0), 2, default)).Credential!.Secret);
        f.Seed(f.Clock.Now, ""); var failure = await Assert.ThrowsAsync<OperationFailedAppException>(() => service.ResolveAsync(new(0, 0), 2, default)); Assert.Equal("git_authentication", failure.ErrorCode); Assert.Equal(2, failure.Data["ProfileId"]); Assert.Equal("Work", failure.Data["ProfileName"]);
    }
}
