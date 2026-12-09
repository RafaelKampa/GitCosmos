using System.Net;
using System.Text;
using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Domain.Entities;
using GitCosmos.Infrastructure.Git;
namespace GitCosmos.Application.Tests;

public class GitAccountProviderTests
{
    private sealed class Handler(Func<HttpRequestMessage, CancellationToken, Task<HttpResponseMessage>> send) : HttpMessageHandler
    { protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken ct) => send(request, ct); }
    private static HttpResponseMessage Response(string json, HttpStatusCode status = HttpStatusCode.OK) => new(status) { Content = new StringContent(json, Encoding.UTF8, "application/json") };
    [Theory]
    [InlineData("github", "https://api.github.com/user", "Bearer", "{\"login\":\"user\"}")]
    [InlineData("github-enterprise", "https://example.com/api/v3/user", "Bearer", "{\"login\":\"user\"}")]
    [InlineData("gitlab", "https://example.com/api/v4/user", "", "{\"username\":\"user\"}")]
    [InlineData("gitlab-server", "https://example.com/api/v4/user", "", "{\"username\":\"user\"}")]
    [InlineData("gitea", "https://example.com/api/v1/user", "Bearer", "{\"login\":\"user\"}")]
    [InlineData("bitbucket", "https://api.bitbucket.org/2.0/user", "Basic", "{}")]
    [InlineData("bitbucket-server", "https://example.com/rest/api/latest/profile/recent/repos?limit=1", "Bearer", "{}")]
    public async Task SendsAuthorizationOnlyToTheProviderEndpoint(string provider, string expected, string scheme, string body)
    {
        using var client = new HttpClient(new Handler((request, _) =>
        {
            Assert.Equal(expected, request.RequestUri!.AbsoluteUri); Assert.DoesNotContain("fixture-secret", request.RequestUri.AbsoluteUri);
            if (scheme.Length > 0) Assert.Equal(scheme, request.Headers.Authorization!.Scheme); else Assert.Equal("fixture-secret", Assert.Single(request.Headers.GetValues("PRIVATE-TOKEN")));
            return Task.FromResult(Response(body));
        }));
        await new GitAccountProvider(client).ValidateAsync(new() { Provider = provider, ServerUrl = "https://example.com", Username = "user" }, "fixture-secret", default);
    }
    [Theory]
    [InlineData(401)] [InlineData(403)] [InlineData(302)] [InlineData(500)]
    public async Task ProviderFailuresNeverEchoTheSecretOrProviderResponse(int status)
    {
        using var client = new HttpClient(new Handler((_, _) => Task.FromResult(Response("private-fixture", (HttpStatusCode)status))));
        var exception = await Assert.ThrowsAnyAsync<AppException>(() => new GitAccountProvider(client).ValidateAsync(new() { Username = "user" }, "private-fixture", default));
        Assert.DoesNotContain("private-fixture", exception.Message);
    }
    [Fact]
    public async Task RefusesTokensForAnotherUserAndAnonymousAzureResponses()
    {
        using var client = new HttpClient(new Handler((_, _) => Task.FromResult(Response("{\"login\":\"other\",\"authenticatedUser\":{\"id\":\"00000000-0000-0000-0000-000000000000\"}}"))));
        var provider = new GitAccountProvider(client);
        await Assert.ThrowsAsync<AuthenticationFailedAppException>(() => provider.ValidateAsync(new() { Username = "user" }, "secret", default));
        await Assert.ThrowsAsync<AuthenticationFailedAppException>(() => provider.ValidateAsync(new() { Provider = "azure", ServerUrl = "https://dev.azure.com/org" }, "secret", default));
    }
    [Fact]
    public async Task ParsesPagesAndRejectsCloneUrlsOutsideTheAccountHost()
    {
        using var client = new HttpClient(new Handler((_, _) => Task.FromResult(Response("[{\"full_name\":\"user/repo\",\"clone_url\":\"https://github.com/user/repo.git\",\"html_url\":\"https://github.com/user/repo\"},{\"full_name\":\"bad\",\"clone_url\":\"https://elsewhere.invalid/repo\"}]"))));
        var result = await new GitAccountProvider(client).GetRepositoriesAsync(new() { Username = "user" }, "secret", 1, default);
        Assert.Single(result.Items); Assert.Equal("user/repo", result.Items[0].Name); Assert.False(result.HasMore);
    }
    [Fact]
    public async Task HonorsCallerCancellationAndHidesMalformedOrUnavailableResponses()
    {
        using var malformed = new HttpClient(new Handler((_, _) => Task.FromResult(Response("not-json"))));
        await Assert.ThrowsAsync<OperationFailedAppException>(() => new GitAccountProvider(malformed).ValidateAsync(new(), "secret", default));
        using var unavailable = new HttpClient(new Handler((_, _) => throw new HttpRequestException("secret")));
        await Assert.ThrowsAsync<OperationFailedAppException>(() => new GitAccountProvider(unavailable).ValidateAsync(new(), "secret", default));
        using var canceled = new HttpClient(new Handler((_, ct) => Task.FromCanceled<HttpResponseMessage>(ct)));
        await Assert.ThrowsAnyAsync<OperationCanceledException>(() => new GitAccountProvider(canceled).ValidateAsync(new(), "secret", new CancellationToken(true)));
    }
    [Theory]
    [InlineData("gitlab", "[{\"path_with_namespace\":\"team/repo\",\"http_url_to_repo\":\"https://example.com/team/repo.git\",\"web_url\":\"https://example.com/team/repo\"}]")]
    [InlineData("gitlab-server", "[{\"path_with_namespace\":\"team/repo\",\"http_url_to_repo\":\"https://example.com/team/repo.git\"}]")]
    [InlineData("gitea", "[{\"full_name\":\"team/repo\",\"clone_url\":\"https://example.com/team/repo.git\"}]")]
    [InlineData("github-enterprise", "[{\"full_name\":\"team/repo\",\"clone_url\":\"https://example.com/team/repo.git\"}]")]
    [InlineData("azure", "{\"value\":[{\"name\":\"repo\",\"remoteUrl\":\"https://example.com/team/repo.git\"}]}")]
    [InlineData("bitbucket-server", "{\"values\":[{\"name\":\"repo\",\"links\":{\"clone\":[{\"name\":\"http\",\"href\":\"https://example.com/team/repo.git\"}]}}],\"isLastPage\":false}")]
    public async Task ParsesEachProviderRepositoryContract(string provider, string json)
    {
        using var client = new HttpClient(new Handler((_, _) => Task.FromResult(Response(json))));
        var result = await new GitAccountProvider(client).GetRepositoriesAsync(new() { Provider = provider, ServerUrl = "https://example.com/team", Username = "user" }, "secret", 1, default);
        Assert.Single(result.Items); Assert.Equal(provider == "bitbucket-server", result.HasMore);
    }
    [Fact]
    public async Task BitbucketUsesWorkspaceScopedListingAndRequiresAnExplicitWorkspace()
    {
        using var client = new HttpClient(new Handler((request, _) =>
        {
            Assert.Contains("/repositories/team?", request.RequestUri!.AbsoluteUri);
            return Task.FromResult(Response("{\"values\":[{\"full_name\":\"team/repo\",\"links\":{\"clone\":[{\"name\":\"https\",\"href\":\"https://bitbucket.org/team/repo.git\"}]}}],\"next\":\"https://api.bitbucket.org/next\"}"));
        }));
        var provider = new GitAccountProvider(client);
        await Assert.ThrowsAsync<ValidationAppException>(() => provider.GetRepositoriesAsync(new() { Provider = "bitbucket", ServerUrl = "https://bitbucket.org" }, "secret", 1, default));
        var result = await provider.GetRepositoriesAsync(new() { Provider = "bitbucket", ServerUrl = "https://bitbucket.org/team" }, "secret", 1, default);
        Assert.True(result.HasMore); Assert.Single(result.Items);
    }
    [Fact]
    public async Task DetectsPageBoundariesMissingCloneLinksAndUnsafeUrls()
    {
        var entries = Enumerable.Repeat(new { full_name = "team/repo", clone_url = "https://github.com/team/repo.git", html_url = "" }, 50);
        using var full = new HttpClient(new Handler((_, _) => Task.FromResult(Response(System.Text.Json.JsonSerializer.Serialize(entries)))));
        Assert.True((await new GitAccountProvider(full).GetRepositoriesAsync(new(), "secret", 1, default)).HasMore);
        using var unsafeUrls = new HttpClient(new Handler((_, _) => Task.FromResult(Response("[{\"clone_url\":\"not-a-url\"},{\"clone_url\":\"http://github.com/repo\"},{\"clone_url\":\"https://user:password@github.com/repo\"}]"))));
        Assert.Empty((await new GitAccountProvider(unsafeUrls).GetRepositoriesAsync(new(), "secret", 1, default)).Items);
        using var missing = new HttpClient(new Handler((_, _) => Task.FromResult(Response("{\"values\":[{\"name\":\"repo\",\"links\":{\"clone\":[]}}],\"isLastPage\":true}"))));
        Assert.Empty((await new GitAccountProvider(missing).GetRepositoriesAsync(new() { Provider = "bitbucket-server" }, "secret", 1, default)).Items);
    }
    [Fact]
    public async Task RejectsUnknownProvidersTimeoutsAndMalformedCollections()
    {
        using var client = new HttpClient(new Handler((_, _) => Task.FromResult(Response("{}")))); var provider = new GitAccountProvider(client);
        await Assert.ThrowsAsync<ValidationAppException>(() => provider.ValidateAsync(new() { Provider = "unknown" }, "secret", default));
        await Assert.ThrowsAsync<ValidationAppException>(() => provider.GetRepositoriesAsync(new() { Provider = "unknown" }, "secret", 1, default));
        await Assert.ThrowsAsync<ValidationAppException>(() => provider.GetRepositoriesAsync(new(), "secret", 1, default));
        using var timedOut = new HttpClient(new Handler((_, _) => throw new TaskCanceledException("private")));
        await Assert.ThrowsAsync<OperationFailedAppException>(() => new GitAccountProvider(timedOut).ValidateAsync(new(), "secret", default));
        using var azure = new HttpClient(new Handler((_, _) => Task.FromResult(Response("{\"authenticatedUser\":{\"id\":\"user-id\"}}"))));
        await new GitAccountProvider(azure).ValidateAsync(new() { Provider = "azure", ServerUrl = "https://dev.azure.com/org" }, "secret", default);
    }
}
