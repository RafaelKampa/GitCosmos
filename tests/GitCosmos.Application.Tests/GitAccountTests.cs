using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.Common.Profiles;
using GitCosmos.Application.DTOs.Requests.Profile;
using GitCosmos.Application.DTOs.Responses.Profile;
using GitCosmos.Application.Interfaces.Git;
using GitCosmos.Application.UseCases.Profiles;
using GitCosmos.Domain.Entities;
using GitCosmos.Domain.Interfaces.Repositories;
using GitCosmos.Infrastructure.Git;
using Moq;
using System.Diagnostics;
using System.Text.Json;
namespace GitCosmos.Application.Tests;

public class GitAccountTests
{
    private sealed class Fixture
    {
        public readonly Mock<IGitAccountRepository> Accounts = new();
        public readonly Mock<IGitSecretStore> Vault = new();
        public readonly Mock<IGitAccountProvider> Provider = new();
        public readonly GitAccount Account = new() { Id = 4, Name = "Work", Username = "user", ServerUrl = "https://github.com" };
        public GitAccountUseCase UseCase => new(Accounts.Object, Vault.Object, Provider.Object);
        public Fixture()
        {
            Accounts.Setup(x => x.FindAsync(4, It.IsAny<CancellationToken>())).ReturnsAsync(Account);
            Accounts.Setup(x => x.GetAllAsync(It.IsAny<CancellationToken>())).ReturnsAsync([Account]);
            Accounts.Setup(x => x.SaveAsync(It.IsAny<GitAccount>(), It.IsAny<CancellationToken>())).ReturnsAsync((GitAccount account, CancellationToken _) => account);
            Vault.Setup(x => x.Read(It.IsAny<string>())).Returns("fixture-token");
        }
        public SaveGitAccountRequest Request() => new(4, "Work", "github", "https://github.com", "user", "replacement-token", Account.Revision);
    }
    [Fact]
    public async Task MetadataAndPublicRepresentationsNeverExposeTheCredential()
    {
        var f = new Fixture(); var response = await f.UseCase.GetAllAsync(default);
        Assert.True(response.Result![0].Connected);
        Assert.DoesNotContain("fixture-token", JsonSerializer.Serialize(response));
        Assert.DoesNotContain("replacement-token", f.Request().ToString());
        f.Vault.Setup(x => x.Read(It.IsAny<string>())).Returns((string?)null);
        Assert.False((await f.UseCase.GetAllAsync(default)).Result![0].Connected);
    }
    [Fact]
    public async Task ValidatesBeforeSavingAndRotatesTheVaultReferenceOnlyAfterSuccessfulValidation()
    {
        var f = new Fixture(); var key = f.Account.SecretKey;
        var result = await f.UseCase.SaveAsync(f.Request(), default);
        Assert.Equal(4, result.Result!.Id); Assert.NotEqual(key, f.Account.SecretKey);
        f.Provider.Verify(x => x.ValidateAsync(f.Account, "replacement-token", It.IsAny<CancellationToken>()), Times.Once);
        f.Vault.Verify(x => x.Write(f.Account.SecretKey, "replacement-token"), Times.Once);
        f.Vault.Verify(x => x.Delete(key), Times.Once);
    }
    [Fact]
    public async Task EmptyTokenKeepsTheExistingCredentialOnlyForTheSameAccountIdentity()
    {
        var f = new Fixture(); await f.UseCase.SaveAsync(f.Request() with { Token = "" }, default);
        f.Provider.Verify(x => x.ValidateAsync(It.IsAny<GitAccount>(), "fixture-token", It.IsAny<CancellationToken>()), Times.Once);
        await Assert.ThrowsAsync<ValidationAppException>(() => f.UseCase.SaveAsync(f.Request() with { Token = "", Username = "other" }, default));
        await Assert.ThrowsAsync<ValidationAppException>(() => f.UseCase.SaveAsync(f.Request() with { Token = "", Provider = "github-enterprise", ServerUrl = "https://enterprise.example" }, default));
    }
    [Theory]
    [InlineData("http://github.com", "github")]
    [InlineData("https://other.example", "github")]
    [InlineData("https://github.com/path", "github")]
    [InlineData("https://secret@github.com", "github")]
    [InlineData("https://github.com?token=secret", "github")]
    [InlineData("https://github.com#secret", "github")]
    [InlineData("https://github.com:8443", "github")]
    [InlineData("https://other.example", "gitlab")]
    [InlineData("https://other.example", "bitbucket")]
    [InlineData("https://dev.azure.com", "azure")]
    [InlineData("https://dev.azure.com/org/project", "azure")]
    [InlineData("https://github.com", "unknown")]
    public async Task RejectsInvalidEndpointsBeforeReadingOrSendingAnySecret(string url, string provider)
    {
        var f = new Fixture(); await Assert.ThrowsAsync<ValidationAppException>(() => f.UseCase.SaveAsync(f.Request() with { Provider = provider, ServerUrl = url }, default));
        f.Provider.VerifyNoOtherCalls(); f.Vault.VerifyNoOtherCalls();
    }
    [Fact]
    public async Task FailedValidationOrPersistenceDoesNotReplaceTheWorkingCredential()
    {
        var f = new Fixture(); var key = f.Account.SecretKey;
        f.Provider.Setup(x => x.ValidateAsync(It.IsAny<GitAccount>(), It.IsAny<string>(), It.IsAny<CancellationToken>())).ThrowsAsync(new AuthenticationFailedAppException("denied"));
        await Assert.ThrowsAsync<AuthenticationFailedAppException>(() => f.UseCase.SaveAsync(f.Request(), default));
        f.Vault.Verify(x => x.Write(It.IsAny<string>(), It.IsAny<string>()), Times.Never); Assert.Equal(key, f.Account.SecretKey);
        f = new Fixture(); key = f.Account.SecretKey;
        f.Accounts.Setup(x => x.SaveAsync(It.IsAny<GitAccount>(), It.IsAny<CancellationToken>())).ThrowsAsync(new ConflictAppException("stale"));
        await Assert.ThrowsAsync<ConflictAppException>(() => f.UseCase.SaveAsync(f.Request(), default));
        f.Vault.Verify(x => x.Delete(key), Times.Never); f.Vault.Verify(x => x.Delete(f.Account.SecretKey), Times.Once);
    }
    [Fact]
    public async Task DisconnectRetainsTheAccountAndRequiresExplicitReconnection()
    {
        var f = new Fixture(); await f.UseCase.DisconnectAsync(4, f.Account.Revision, default);
        f.Vault.Verify(x => x.Delete(f.Account.SecretKey), Times.Once); Assert.True(f.Account.Active);
        f.Accounts.Verify(x => x.DeleteAsync(It.IsAny<GitAccount>(), It.IsAny<CancellationToken>()), Times.Never);
        f.Vault.Setup(x => x.Read(It.IsAny<string>())).Returns((string?)null);
        await Assert.ThrowsAsync<AuthenticationFailedAppException>(() => f.UseCase.TestAsync(4, default));
        await Assert.ThrowsAsync<AuthenticationFailedAppException>(() => f.UseCase.GetRepositoriesAsync(4, 1, default));
    }
    [Fact]
    public async Task StaleMissingAndInvalidRequestsCannotMutateTheVault()
    {
        var f = new Fixture(); await Assert.ThrowsAsync<ConflictAppException>(() => f.UseCase.SaveAsync(f.Request() with { Revision = "old" }, default));
        await Assert.ThrowsAsync<ConflictAppException>(() => f.UseCase.DisconnectAsync(4, "old", default));
        await Assert.ThrowsAsync<NotFoundAppException>(() => f.UseCase.TestAsync(999, default));
        await Assert.ThrowsAsync<ValidationAppException>(() => f.UseCase.GetRepositoriesAsync(4, 0, default));
        await Assert.ThrowsAsync<ValidationAppException>(() => f.UseCase.GetRepositoriesAsync(4, 10001, default));
        f.Vault.VerifyNoOtherCalls();
    }
    [Fact]
    public async Task RemovingAnAccountChecksItsRevisionAndKeepsTheSecretWhenAProfileStillUsesIt()
    {
        var f = new Fixture(); await Assert.ThrowsAsync<ConflictAppException>(() => f.UseCase.DeleteAsync(4, "old", default));
        f.Accounts.Setup(x => x.DeleteAsync(f.Account, It.IsAny<CancellationToken>())).ThrowsAsync(new ConflictAppException("in use"));
        await Assert.ThrowsAsync<ConflictAppException>(() => f.UseCase.DeleteAsync(4, f.Account.Revision, default)); f.Vault.VerifyNoOtherCalls();
        f.Accounts.Setup(x => x.DeleteAsync(f.Account, It.IsAny<CancellationToken>())).Returns(Task.CompletedTask);
        Assert.True((await f.UseCase.DeleteAsync(4, f.Account.Revision, default)).Result); f.Vault.Verify(x => x.Delete(f.Account.SecretKey), Times.Once);
    }
    [Fact]
    public async Task QueriesUseTheSelectedAccountAndNeverExposeTheTokenInTheResponse()
    {
        var f = new Fixture(); var page = new GitHostedRepositoryPage([new("repo", "https://github.com/user/repo.git", "")], 2, false);
        f.Provider.Setup(x => x.GetRepositoriesAsync(f.Account, "fixture-token", 2, It.IsAny<CancellationToken>())).ReturnsAsync(page);
        Assert.True((await f.UseCase.TestAsync(4, default)).Result);
        Assert.Equal(page, (await f.UseCase.GetRepositoriesAsync(4, 2, default)).Result);
    }
    [Fact]
    public void ExplicitCredentialIsScopedToTheServerAndNeverAppearsInArgumentsOrSerializedProfile()
    {
        var profile = new GitExecutionProfile(1, "Work", "Author", "a@example.invalid", "https", "example.com", "user", "", "version")
        { Credential = new("https://example.com/team", "user", "private-fixture"), RemoteUrls = ["https://example.com/team/repo.git", "https://elsewhere.invalid/repo"] };
        using var scope = GitProfileExecution.Enter(profile); var info = new ProcessStartInfo();
        info.Environment["GIT_TRACE_CURL"] = "1"; info.Environment["GIT_CONFIG_COUNT"] = "9";
        GitProfileProcess.Configure(info, ["fetch", "origin"]);
        Assert.Contains("credential.helper=", info.ArgumentList); Assert.Contains("protocol.ssh.allow=never", info.ArgumentList);
        Assert.DoesNotContain(info.ArgumentList, arg => arg.Contains("private-fixture")); Assert.False(info.Environment.ContainsKey("GIT_TRACE_CURL"));
        Assert.Contains(info.Environment.Values, value => value?.StartsWith("Authorization: Basic ") == true);
        Assert.DoesNotContain(info.Environment.Values, value => value?.Contains("http.https://elsewhere.invalid") == true);
        Assert.DoesNotContain("private-fixture", JsonSerializer.Serialize(profile)); Assert.DoesNotContain("private-fixture", profile.ToString());
        Assert.DoesNotContain("private-fixture", GitProfileProcess.Redact("token private-fixture"));
        Assert.Equal("safe", GitProfileProcess.Redact("safe"));
    }
    [Fact]
    public async Task ConcurrentContextsKeepDifferentSecretsForTheSameHost()
    {
        var results = await Task.WhenAll(new[] { "account-A", "account-B" }.Select(async user =>
        {
            using var scope = GitProfileExecution.Enter(new(1, user, user, user + "@example.invalid", "https", "example.com", user, "", user) { Credential = new("https://example.com", user, user + "-secret") });
            await Task.Yield(); var info = new ProcessStartInfo(); GitProfileProcess.Configure(info);
            return info.Environment.Values.Single(x => x?.StartsWith("Authorization: Basic ") == true);
        }));
        Assert.NotEqual(results[0], results[1]); Assert.Null(GitProfileExecution.Current);
    }
}
