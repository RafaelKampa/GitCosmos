using System.Text.Json;
using GitCosmos.API.Controllers;
using GitCosmos.Application.Common;
using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.Common.Profiles;
using GitCosmos.Application.DTOs.Requests.Profile;
using GitCosmos.Application.DTOs.Responses.Profile;
using GitCosmos.Application.Interfaces.Git;
using GitCosmos.Application.Interfaces.Services;
using GitCosmos.Application.Services;
using GitCosmos.Domain.Entities;
using GitCosmos.Domain.Interfaces.Repositories;
using Microsoft.AspNetCore.Mvc;
using Moq;
namespace GitCosmos.Application.Tests;

internal sealed class OAuthClock : TimeProvider
{
    public DateTimeOffset Now = new(2026, 12, 8, 12, 0, 0, TimeSpan.Zero);
    public override DateTimeOffset GetUtcNow() => Now;
    public void Advance(int seconds) => Now = Now.AddSeconds(seconds);
}
public class GitHubLoginTests
{
    private sealed class Fixture
    {
        public readonly OAuthClock Clock = new();
        public readonly Mock<IGitAccountRepository> Accounts = new();
        public readonly Mock<IGitSecretStore> Vault = new();
        public readonly Mock<IGitAccountTokens> Tokens = new();
        public readonly Mock<IGitHubOAuthClient> OAuth = new();
        public readonly GitHubLoginSessions Sessions;
        public readonly GitAccount Account = new() { Id = 7, Name = "Work", Username = "user" };
        public GitHubLoginService Service => new(Accounts.Object, Vault.Object, Tokens.Object, OAuth.Object, Sessions, Clock);
        public Fixture()
        {
            Sessions = new(Clock);
            OAuth.Setup(x => x.BeginAsync(It.IsAny<CancellationToken>())).ReturnsAsync(new GitHubDeviceCode("private-device", "ABCD-EFGH", 900, 5));
            OAuth.Setup(x => x.PollAsync(It.IsAny<string>(), It.IsAny<CancellationToken>())).ReturnsAsync(new GitHubOAuthResult("completed", new("gho_access", "ghr_refresh", Clock.Now.AddHours(8), Clock.Now.AddDays(180))));
            OAuth.Setup(x => x.IdentifyAsync("gho_access", It.IsAny<CancellationToken>())).ReturnsAsync(new GitHubIdentity("17", "user"));
            Accounts.Setup(x => x.GetAllAsync(It.IsAny<CancellationToken>())).ReturnsAsync([]);
            Accounts.Setup(x => x.FindAsync(7, It.IsAny<CancellationToken>())).ReturnsAsync(Account);
            Accounts.Setup(x => x.SaveAsync(It.IsAny<GitAccount>(), It.IsAny<CancellationToken>())).ReturnsAsync((GitAccount value, CancellationToken _) => { value.Id = 7; return value; });
        }
        public async Task<Guid> Start(bool reconnect = false) => (await Service.BeginAsync(new(" Work ", reconnect ? 7 : 0, reconnect ? Account.Revision : ""), default)).Result!.SessionId;
    }
    [Fact]
    public async Task SavesOnlyAfterAuthorizationAndReplaysOnlyTheCompletedMetadata()
    {
        var f = new Fixture(); var begin = (await f.Service.BeginAsync(new(" Work "), default)).Result!;
        Assert.Equal("https://github.com/login/device", begin.VerificationUri); Assert.DoesNotContain("private-device", JsonSerializer.Serialize(begin));
        Assert.Equal("pending", (await f.Service.PollAsync(begin.SessionId, default)).Result!.State); f.OAuth.Verify(x => x.PollAsync(It.IsAny<string>(), It.IsAny<CancellationToken>()), Times.Never);
        f.Clock.Advance(5); var first = (await f.Service.PollAsync(begin.SessionId, default)).Result!; Assert.Equal("Work", first.Account!.Name); Assert.Equal("user", first.Account.Username);
        Assert.DoesNotContain("gho_access", JsonSerializer.Serialize(first)); Assert.DoesNotContain("ghr_refresh", JsonSerializer.Serialize(first));
        f.Vault.Verify(x => x.Write(It.IsAny<string>(), It.Is<string>(value => value.StartsWith(GitHubStoredCredential.Prefix) && value.Contains("ghr_refresh"))), Times.Once);
        Assert.Equal(first, (await f.Service.PollAsync(begin.SessionId, default)).Result); f.Accounts.Verify(x => x.SaveAsync(It.IsAny<GitAccount>(), It.IsAny<CancellationToken>()), Times.Once);
        Assert.Empty(f.Sessions.Find(begin.SessionId).DeviceCode);
    }
    [Fact]
    public async Task KeepsTheIssuedTokenOnlyInTheBackendWhenIdentityLookupTemporarilyFails()
    {
        var f = new Fixture(); var id = await f.Start(); f.Clock.Advance(5); f.OAuth.SetupSequence(x => x.IdentifyAsync("gho_access", It.IsAny<CancellationToken>())).ThrowsAsync(new OperationFailedAppException("offline")).ReturnsAsync(new GitHubIdentity("17", "user"));
        await Assert.ThrowsAsync<OperationFailedAppException>(() => f.Service.PollAsync(id, default)); Assert.NotNull(f.Sessions.Find(id).Token);
        var status = (await f.Service.PollAsync(id, default)).Result!; Assert.Equal("completed", status.State); Assert.Null(f.Sessions.Find(id).Token); f.OAuth.Verify(x => x.PollAsync("private-device", It.IsAny<CancellationToken>()), Times.Once);
    }
    [Theory]
    [InlineData("authorization_pending", 5)][InlineData("slow_down", 10)]
    public async Task EnforcesProviderIntervalsOnTheServer(string state, int interval)
    {
        var f = new Fixture(); f.OAuth.Setup(x => x.PollAsync(It.IsAny<string>(), It.IsAny<CancellationToken>())).ReturnsAsync(new GitHubOAuthResult(state));
        var id = await f.Start(); f.Clock.Advance(5); var result = (await f.Service.PollAsync(id, default)).Result!; Assert.Equal(interval, result.Interval);
        await f.Service.PollAsync(id, default); f.OAuth.Verify(x => x.PollAsync(It.IsAny<string>(), It.IsAny<CancellationToken>()), Times.Once);
        f.Clock.Advance(interval); await f.Service.PollAsync(id, default); f.OAuth.Verify(x => x.PollAsync(It.IsAny<string>(), It.IsAny<CancellationToken>()), Times.Exactly(2));
    }
    [Theory]
    [InlineData("")][InlineData("\n")][InlineData("bad\0name")]
    public async Task RejectsInvalidNamesBeforeCallingGitHub(string name)
    {
        var f = new Fixture(); await Assert.ThrowsAsync<ValidationAppException>(() => f.Service.BeginAsync(new(name), default));
        await Assert.ThrowsAsync<ValidationAppException>(() => f.Service.BeginAsync(new("Work", -1), default));
        await Assert.ThrowsAsync<ValidationAppException>(() => f.Service.BeginAsync(new(new string('x', 101)), default)); f.OAuth.VerifyNoOtherCalls();
    }
    [Fact]
    public async Task RejectsStaleMissingAndNonGitHubReconnections()
    {
        var f = new Fixture(); await Assert.ThrowsAsync<NotFoundAppException>(() => f.Service.BeginAsync(new("Work", 999), default));
        await Assert.ThrowsAsync<ConflictAppException>(() => f.Service.BeginAsync(new("Work", 7, "stale"), default));
        f.Account.Provider = "azure"; await Assert.ThrowsAsync<ValidationAppException>(() => f.Service.BeginAsync(new("Work", 7, f.Account.Revision), default));
    }
    [Theory]
    [InlineData("wrong-account")][InlineData("stale")][InlineData("duplicate")][InlineData("missing-token")]
    public async Task NeverOverwritesAnAccountWhenAuthorizationDoesNotMatchTheReviewedState(string kind)
    {
        var f = new Fixture(); var id = await f.Start(kind != "duplicate"); f.Clock.Advance(5);
        if (kind == "wrong-account") f.OAuth.Setup(x => x.IdentifyAsync(It.IsAny<string>(), It.IsAny<CancellationToken>())).ReturnsAsync(new GitHubIdentity("19", "other"));
        if (kind == "stale") f.Account.Revision = "changed";
        if (kind == "duplicate") f.Accounts.Setup(x => x.GetAllAsync(It.IsAny<CancellationToken>())).ReturnsAsync([f.Account]);
        if (kind == "missing-token") f.OAuth.Setup(x => x.PollAsync(It.IsAny<string>(), It.IsAny<CancellationToken>())).ReturnsAsync(new GitHubOAuthResult("completed"));
        await Assert.ThrowsAnyAsync<AppException>(() => f.Service.PollAsync(id, default)); f.Vault.Verify(x => x.Write(It.IsAny<string>(), It.IsAny<string>()), Times.Never); f.Accounts.Verify(x => x.SaveAsync(It.IsAny<GitAccount>(), It.IsAny<CancellationToken>()), Times.Never);
    }
    [Fact]
    public async Task ReconnectsTheSameAccountWithoutChangingItsIdAndCleansThePreviousCredential()
    {
        var f = new Fixture(); var previous = f.Account.SecretKey; var id = await f.Start(true); f.Clock.Advance(5);
        var result = (await f.Service.PollAsync(id, default)).Result!; Assert.Equal(7, result.Account!.Id); Assert.NotEqual(previous, f.Account.SecretKey); f.Tokens.Verify(x => x.DeleteAsync(previous, CancellationToken.None), Times.Once);
    }
    [Fact]
    public async Task RemovesOnlyTheNewCredentialWhenAccountPersistenceFails()
    {
        var f = new Fixture(); f.Accounts.Setup(x => x.SaveAsync(It.IsAny<GitAccount>(), It.IsAny<CancellationToken>())).ThrowsAsync(new IOException("fixture"));
        var id = await f.Start(); f.Clock.Advance(5); await Assert.ThrowsAsync<IOException>(() => f.Service.PollAsync(id, default)); f.Tokens.Verify(x => x.DeleteAsync(It.IsAny<string>(), CancellationToken.None), Times.Once); Assert.Null(f.Sessions.Find(id).Account);
    }
    [Fact]
    public async Task CancelsWaitingSessionsAndRejectsExpiredOrUnknownSessions()
    {
        var f = new Fixture(); var id = await f.Start(); Assert.True(f.Service.Cancel(id).Result); f.Service.Cancel(id);
        await Assert.ThrowsAsync<ValidationAppException>(() => f.Service.PollAsync(id, default));
        await Assert.ThrowsAsync<ValidationAppException>(() => f.Service.PollAsync(Guid.Empty, default));
        id = await f.Start(); f.Clock.Advance(901); await Assert.ThrowsAsync<ValidationAppException>(() => f.Service.PollAsync(id, default));
        f.Accounts.Verify(x => x.SaveAsync(It.IsAny<GitAccount>(), It.IsAny<CancellationToken>()), Times.Never);
    }
    [Fact]
    public async Task SerializesConcurrentPollsAndAllowsCancellationOfTheProviderRequest()
    {
        var f = new Fixture(); var entered = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        f.OAuth.Setup(x => x.PollAsync(It.IsAny<string>(), It.IsAny<CancellationToken>())).Returns(async (string _, CancellationToken ct) => { entered.SetResult(); await Task.Delay(Timeout.Infinite, ct); return new GitHubOAuthResult("pending"); });
        var id = await f.Start(); f.Clock.Advance(5); var first = f.Service.PollAsync(id, default); await entered.Task.WaitAsync(TimeSpan.FromSeconds(2));
        var second = f.Service.PollAsync(id, default); f.Service.Cancel(id); await Assert.ThrowsAnyAsync<OperationCanceledException>(() => first); await Assert.ThrowsAnyAsync<OperationCanceledException>(() => second); f.OAuth.Verify(x => x.PollAsync(It.IsAny<string>(), It.IsAny<CancellationToken>()), Times.Once);
    }
    [Fact]
    public void BoundsTheSessionCacheAndReclaimsExpiredSessions()
    {
        var clock = new OAuthClock(); var sessions = new GitHubLoginSessions(clock); var code = new GitHubDeviceCode("private", "CODE", 10, 1);
        for (var index = 0; index < 32; index++) sessions.Add(code, "Work", 0, "", ""); Assert.Throws<ConflictAppException>(() => sessions.Add(code, "Work", 0, "", ""));
        clock.Advance(11); var created = sessions.Add(code, "Work", 0, "", ""); Assert.DoesNotContain("private", created.ToString()); Assert.Same(created, sessions.Find(created.Id));
    }
    [Fact]
    public async Task RechecksExpiryAfterWaitingAndBeforeSavingAndAllowsDifferentRegisteredIdentities()
    {
        var f = new Fixture(); var id = await f.Start(); var session = f.Sessions.Find(id); await session.Gate.WaitAsync();
        var pending = f.Service.PollAsync(id, default); f.Clock.Advance(901); session.Gate.Release(); await Assert.ThrowsAsync<ValidationAppException>(() => pending);
        f = new Fixture(); id = await f.Start(); f.Clock.Advance(5); f.OAuth.Setup(x => x.IdentifyAsync(It.IsAny<string>(), It.IsAny<CancellationToken>())).ReturnsAsync(() => { f.Clock.Advance(901); return new GitHubIdentity("17", "user"); });
        await Assert.ThrowsAsync<ValidationAppException>(() => f.Service.PollAsync(id, default)); f.Vault.Verify(x => x.Write(It.IsAny<string>(), It.IsAny<string>()), Times.Never);
        f = new Fixture(); f.Accounts.Setup(x => x.GetAllAsync(It.IsAny<CancellationToken>())).ReturnsAsync([new() { Provider = "azure" }, new() { ServerUrl = "https://other.example" }, new() { Username = "other" }]);
        id = await f.Start(); f.Clock.Advance(5); Assert.Equal("completed", (await f.Service.PollAsync(id, default)).Result!.State);
    }
    [Fact]
    public async Task ControllerPreservesEnvelopesAndCancellationWithoutReturningCredentials()
    {
        var service = new Mock<IGitHubLoginService>(); var request = new GitHubLoginRequest("Work"); var id = Guid.NewGuid(); using var cancel = new CancellationTokenSource();
        service.Setup(x => x.BeginAsync(request, cancel.Token)).ReturnsAsync(CustomResponse<GitHubLoginResponse>.Ok(new(id, "CODE", "https://github.com/login/device", DateTimeOffset.UtcNow, 5)));
        service.Setup(x => x.PollAsync(id, cancel.Token)).ReturnsAsync(CustomResponse<GitHubLoginStatus>.Ok(new("pending", 5)));
        service.Setup(x => x.Cancel(id)).Returns(CustomResponse<bool>.Ok(true)); var controller = new GitHubLoginController(service.Object);
        Assert.IsType<OkObjectResult>(await controller.Begin(request, cancel.Token)); Assert.IsType<OkObjectResult>(await controller.Poll(new(id), cancel.Token)); Assert.IsType<OkObjectResult>(controller.Cancel(new(id))); service.VerifyAll();
    }
}
