using System.Net;
using System.Text;
using System.Text.Json;
using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Infrastructure.Git;
namespace GitCosmos.Application.Tests;

public class GitHubOAuthClientTests
{
    private sealed class Handler(Func<HttpRequestMessage, CancellationToken, Task<HttpResponseMessage>> send) : HttpMessageHandler
    { protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken ct) => send(request, ct); }
    private static HttpResponseMessage Response(string json, HttpStatusCode status = HttpStatusCode.OK) => new(status) { Content = new StringContent(json, Encoding.UTF8, "application/json") };
    private const string Grant = "{\"device_code\":\"private-device\",\"user_code\":\"ABCD-EFGH\",\"expires_in\":900,\"interval\":5,\"verification_uri\":\"https://github.com/login/device\"}";
    [Fact]
    public async Task BeginsOnlyAtGitHubWithThePublicClientIdAndRequiredScopes()
    {
        using var client = new HttpClient(new Handler(async (request, ct) => {
            Assert.Equal("https://github.com/login/device/code", request.RequestUri!.AbsoluteUri);
            var body = await request.Content!.ReadAsStringAsync(ct); Assert.Contains(GitHubOAuthClient.ClientId, body); Assert.Contains("repo", body); Assert.Contains("offline_access", body); Assert.DoesNotContain("client_secret", body); Assert.Null(request.Headers.Authorization);
            return Response(Grant);
        }));
        var code = await new GitHubOAuthClient(client).BeginAsync(default); Assert.Equal(5, code.Interval); Assert.Equal(900, code.ExpiresIn); Assert.Equal("ABCD-EFGH", code.UserCode); Assert.DoesNotContain("private-device", code.ToString());
    }
    [Theory]
    [InlineData("{}")]
    [InlineData("{\"device_code\":\"x\",\"user_code\":\"x\",\"expires_in\":900,\"interval\":5,\"verification_uri\":\"https://evil.example\"}")]
    [InlineData("{\"device_code\":\"x\",\"user_code\":\"x\",\"expires_in\":900,\"interval\":0,\"verification_uri\":\"https://github.com/login/device\"}")]
    [InlineData("{\"device_code\":\"x\",\"user_code\":\"x\",\"expires_in\":2000,\"interval\":5,\"verification_uri\":\"https://github.com/login/device\"}")]
    public async Task RejectsIncompleteGrantsAndNeverReturnsAnArbitraryVerificationLink(string body)
    {
        using var client = new HttpClient(new Handler((_, _) => Task.FromResult(Response(body))));
        await Assert.ThrowsAsync<OperationFailedAppException>(() => new GitHubOAuthClient(client).BeginAsync(default));
    }
    [Theory]
    [InlineData("authorization_pending")][InlineData("slow_down")]
    public async Task PreservesPendingAndSlowDownWithoutReturningAnyTokens(string state)
    {
        using var client = new HttpClient(new Handler(async (request, ct) => { Assert.Equal("https://github.com/login/oauth/access_token", request.RequestUri!.AbsoluteUri); Assert.Contains("private-device", await request.Content!.ReadAsStringAsync(ct)); return Response(JsonSerializer.Serialize(new { error = state })); }));
        var response = await new GitHubOAuthClient(client).PollAsync("private-device", default); Assert.Equal(state, response.State); Assert.Null(response.Token);
    }
    [Theory]
    [InlineData("access_denied")][InlineData("expired_token")][InlineData("device_flow_disabled")][InlineData("incorrect_client_credentials")][InlineData("bad_refresh_token")]
    public async Task LocalizesProviderFailuresAndDoesNotExposeTheirDescriptions(string error)
    {
        using var client = new HttpClient(new Handler((_, _) => Task.FromResult(Response(JsonSerializer.Serialize(new { error, error_description = "private-diagnostic" })))));
        var failure = await Assert.ThrowsAsync<AuthenticationFailedAppException>(() => new GitHubOAuthClient(client).PollAsync("private-device", default)); Assert.DoesNotContain("private", failure.Message);
        await Assert.ThrowsAsync<AuthenticationFailedAppException>(() => new GitHubOAuthClient(client).BeginAsync(default));
    }
    [Theory]
    [InlineData(false)][InlineData(true)]
    public async Task ReadsExpiringAndLegacyTokensAndRenewsWithoutAClientSecret(bool expiring)
    {
        var body = expiring ? "{\"access_token\":\"gho_new\",\"refresh_token\":\"ghr_new\",\"token_type\":\"bearer\",\"expires_in\":28800,\"refresh_token_expires_in\":15552000}" : "{\"access_token\":\"gho_new\",\"token_type\":\"bearer\"}";
        using var client = new HttpClient(new Handler(async (request, ct) => { var content = await request.Content!.ReadAsStringAsync(ct); Assert.Contains("refresh_token=private-refresh", content); Assert.DoesNotContain("client_secret", content); return Response(body); }));
        var token = await new GitHubOAuthClient(client).RefreshAsync("private-refresh", default); Assert.Equal("gho_new", token.AccessToken); Assert.Equal(expiring, token.ExpiresAt.HasValue); Assert.Equal(expiring, token.RefreshExpiresAt.HasValue); Assert.DoesNotContain("gho_new", token.ToString());
    }
    [Theory]
    [InlineData("{}")][InlineData("{\"access_token\":\"secret\\nvalue\",\"token_type\":\"bearer\"}")]
    [InlineData("{\"access_token\":\"gho_x\",\"token_type\":\"basic\"}")]
    [InlineData("{\"access_token\":\"gho_x\",\"token_type\":\"bearer\",\"expires_in\":\"bad\"}")]
    [InlineData("{\"access_token\":\"gho_x\",\"token_type\":\"bearer\",\"refresh_token\":\"bad:secret\"}")]
    public async Task RejectsMalformedCredentialMaterial(string json)
    {
        using var client = new HttpClient(new Handler((_, _) => Task.FromResult(Response(json)))); await Assert.ThrowsAsync<OperationFailedAppException>(() => new GitHubOAuthClient(client).RefreshAsync("refresh", default));
    }
    [Theory]
    [InlineData(200, "not JSON")][InlineData(200, "[]")][InlineData(302, "private")][InlineData(500, "private")][InlineData(400, "{}")][InlineData(422, "{}")]
    public async Task BoundsFailuresAndRefusesRedirects(int status, string body)
    {
        using var client = new HttpClient(new Handler((_, _) => Task.FromResult(Response(body, (HttpStatusCode)status))));
        var error = await Assert.ThrowsAsync<OperationFailedAppException>(() => new GitHubOAuthClient(client).BeginAsync(default)); Assert.DoesNotContain("private", error.Message);
    }
    [Theory]
    [InlineData(400)][InlineData(422)]
    public async Task RecognizesRevokedRefreshTokensEvenWhenGitHubUsesAnErrorHttpStatus(int status)
    {
        using var client = new HttpClient(new Handler((_, _) => Task.FromResult(Response("{\"error\":\"bad_refresh_token\"}", (HttpStatusCode)status))));
        await Assert.ThrowsAsync<AuthenticationFailedAppException>(() => new GitHubOAuthClient(client).RefreshAsync("refresh", default));
    }
    [Theory]
    [InlineData("{}")][InlineData("{\"id\":0,\"login\":\"user\"}")][InlineData("{\"id\":\"1\",\"login\":\"user\"}")][InlineData("{\"id\":1,\"login\":\"bad/user\"}")]
    public async Task RequiresAnImmutableIdentityAndSafeLogin(string json)
    {
        using var client = new HttpClient(new Handler((_, _) => Task.FromResult(Response(json)))); await Assert.ThrowsAsync<OperationFailedAppException>(() => new GitHubOAuthClient(client).IdentifyAsync("secret", default));
    }
    [Fact]
    public async Task ExchangesAnAuthorizedCodeAndRejectsInvalidLifetimesAndOversizedGrantFields()
    {
        using var client = new HttpClient(new Handler((_, _) => Task.FromResult(Response("{\"access_token\":\"gho_access\",\"token_type\":\"bearer\"}"))));
        var completed = await new GitHubOAuthClient(client).PollAsync("device", default); Assert.Equal("completed", completed.State); Assert.Equal("gho_access", completed.Token!.AccessToken);
        foreach (var body in new[] { Grant.Replace("private-device", new string('x', 257)), Grant.Replace("ABCD-EFGH", new string('x', 33)), Grant.Replace("\"interval\":5", "\"interval\":61"), Grant.Replace("\"expires_in\":900", "\"expires_in\":0") })
        {
            using var invalid = new HttpClient(new Handler((_, _) => Task.FromResult(Response(body)))); await Assert.ThrowsAsync<OperationFailedAppException>(() => new GitHubOAuthClient(invalid).BeginAsync(default));
        }
    }
    [Fact]
    public async Task RevalidatesIdentityAtTheFixedApiEndpointWithBearerAuthorization()
    {
        using var client = new HttpClient(new Handler((request, _) => { Assert.Equal("https://api.github.com/user", request.RequestUri!.AbsoluteUri); Assert.Equal("Bearer", request.Headers.Authorization!.Scheme); Assert.Equal("secret", request.Headers.Authorization.Parameter); return Task.FromResult(Response("{\"id\":17,\"login\":\"user\"}")); }));
        var identity = await new GitHubOAuthClient(client).IdentifyAsync("secret", default); Assert.Equal("17", identity.Id); Assert.Equal("user", identity.Login);
    }
    [Theory]
    [InlineData("network")][InlineData("timeout")][InlineData("cancel")][InlineData("unauthorized")][InlineData("forbidden")][InlineData("large")]
    public async Task HandlesTransportFailuresAndCancellationWithoutLeakingSecrets(string kind)
    {
        using var cancel = new CancellationTokenSource();
        using var client = new HttpClient(new Handler((_, _) => {
            if (kind == "network") throw new HttpRequestException("private-secret");
            if (kind == "timeout") throw new OperationCanceledException("private-secret");
            if (kind == "cancel") { cancel.Cancel(); throw new OperationCanceledException(cancel.Token); }
            return Task.FromResult(Response(kind == "large" ? new string('x', 33_000) : "private-secret", kind == "unauthorized" ? HttpStatusCode.Unauthorized : kind == "forbidden" ? HttpStatusCode.Forbidden : HttpStatusCode.OK));
        }));
        var task = new GitHubOAuthClient(client).BeginAsync(cancel.Token);
        if (kind == "cancel") await Assert.ThrowsAnyAsync<OperationCanceledException>(() => task);
        else { var error = await Assert.ThrowsAnyAsync<AppException>(() => task); Assert.DoesNotContain("private", error.Message); }
    }
}
