using GitCosmos.API.Filters;
using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.Common.Profiles;
using GitCosmos.Application.DTOs.Requests.Profile;
using GitCosmos.Application.DTOs.Requests.Repository;
using GitCosmos.Application.Interfaces.Services;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Abstractions;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.AspNetCore.Routing;
using Moq;
namespace GitCosmos.Application.Tests;

public class GitAccountFilterTests
{
    private static ActionExecutingContext Context(object request)
    {
        var route = new RouteData(); route.Values["controller"] = "RepositoryCatalog";
        var action = new ActionContext(new DefaultHttpContext(), route, new ActionDescriptor());
        return new(action, [], new Dictionary<string, object?> { ["request"] = request }, new object());
    }
    [Fact]
    public async Task CloneUsesTheExplicitProfileThroughoutTheActionAndRestoresTheAmbientContext()
    {
        var profiles = new Mock<IGitProfileService>(); var selected = new GitExecutionProfile(7, "Work", "Author", "author@example.invalid", "https", "example.com", "user", "", "revision") { Credential = new("https://example.com", "user", "private-fixture") };
        profiles.Setup(x => x.ResolveAsync(new GitProfileScopeRequest(0, 0), 7, It.IsAny<CancellationToken>())).ReturnsAsync(selected);
        var context = Context(new CatalogCloneRequest("https://example.com/repo.git", "C:/parent", ProfileId: 7));
        await new GitProfileOperationFilter(profiles.Object).OnActionExecutionAsync(context, () =>
        {
            Assert.Equal(selected, GitProfileExecution.Current); return Task.FromResult(new ActionExecutedContext(context, [], context.Controller));
        });
        Assert.Null(GitProfileExecution.Current); Assert.Equal("7", context.HttpContext.Response.Headers["X-GitCosmos-Effective-Profile"].ToString());
    }
    [Fact]
    public async Task ATemporaryHeaderCannotSilentlyOverrideAnExplicitCloneProfile()
    {
        var profiles = new Mock<IGitProfileService>(); var context = Context(new { profileId = 7 }); context.HttpContext.Request.Headers["X-GitCosmos-Profile"] = "machine";
        await Assert.ThrowsAsync<ValidationAppException>(() => new GitProfileOperationFilter(profiles.Object).OnActionExecutionAsync(context, () => throw new InvalidOperationException())); profiles.VerifyNoOtherCalls();
    }
    [Theory]
    [InlineData(0)] [InlineData(-1)] [InlineData("not-an-id")]
    public async Task RejectsInvalidExplicitProfileIdentifiers(object id)
    {
        var profiles = new Mock<IGitProfileService>(); var context = Context(new { profileId = id });
        await Assert.ThrowsAsync<ValidationAppException>(() => new GitProfileOperationFilter(profiles.Object).OnActionExecutionAsync(context, () => throw new InvalidOperationException())); profiles.VerifyNoOtherCalls();
    }
    [Fact]
    public async Task DisconnectedAccountsKeepTheirContextAndProfileNameInTheRecoveryResponse()
    {
        var profiles = new Mock<IGitProfileService>(); var failure = new OperationFailedAppException("disconnected", "git_authentication", 403); failure.Data["ProfileName"] = "Work account"; failure.Data["ProfileId"] = 7;
        profiles.Setup(x => x.ResolveAsync(new GitProfileScopeRequest(1, 2), null, It.IsAny<CancellationToken>())).ThrowsAsync(failure);
        var context = Context(new { repositoryId = 1, workspaceId = 2 });
        await Assert.ThrowsAsync<OperationFailedAppException>(() => new GitProfileOperationFilter(profiles.Object).OnActionExecutionAsync(context, () => throw new InvalidOperationException()));
        Assert.Equal("2", context.HttpContext.Response.Headers["X-GitCosmos-Workspace"].ToString()); Assert.Equal("Work%20account", context.HttpContext.Response.Headers["X-GitCosmos-Profile-Name"].ToString()); Assert.Null(GitProfileExecution.Current);
    }
}
