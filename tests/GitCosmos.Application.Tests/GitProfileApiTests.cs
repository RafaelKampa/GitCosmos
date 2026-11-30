using GitCosmos.API.Controllers;
using GitCosmos.API.Filters;
using GitCosmos.Application.Common;
using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.Common.Profiles;
using GitCosmos.Application.DTOs.Requests.Profile;
using GitCosmos.Application.DTOs.Responses.Profile;
using GitCosmos.Application.DTOs.Requests.Repository;
using GitCosmos.Application.Interfaces.Services;
using GitCosmos.Application.Interfaces.Git;
using GitCosmos.Infrastructure.Git;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Abstractions;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.AspNetCore.Routing;
using Moq;
namespace GitCosmos.Application.Tests;

public class GitProfileApiTests
{
    private static ActionExecutingContext Context(object request, string controller = "RepositoryBranch")
    {
        var route = new RouteData(); route.Values["controller"] = controller; var action = new ActionContext(new DefaultHttpContext(), route, new ActionDescriptor()); return new(action, new List<IFilterMetadata>(), new Dictionary<string, object?> { { "request", request }, { "ct", CancellationToken.None } }, new object());
    }
    [Theory]
    [InlineData(null, null)]
    [InlineData("2", 2)]
    [InlineData("machine", 0)]
    public async Task FilterResolvesTheBoundContextAndRestoresTheAmbientProfileAfterTheAction(string? header, int? expected)
    {
        var profiles = new Mock<IGitProfileService>(); profiles.Setup(x => x.ResolveAsync(It.IsAny<GitProfileScopeRequest>(), It.IsAny<int?>(), It.IsAny<CancellationToken>())).ReturnsAsync(new GitExecutionProfile(2, "Perfil B", "Author B", "b@example.invalid", "system", "", "", "", "version"));
        var context = Context(new ExecuteRepositoryBranchRequest(new(1, 20, "push", "main"), new string('a', 64))); if (header != null) context.HttpContext.Request.Headers["X-GitCosmos-Profile"] = header;
        await new GitProfileOperationFilter(profiles.Object).OnActionExecutionAsync(context, () => { Assert.Equal(2, GitProfileExecution.Current!.Id); return Task.FromResult(new ActionExecutedContext(context, new List<IFilterMetadata>(), context.Controller)); });
        Assert.Null(GitProfileExecution.Current); profiles.Verify(x => x.ResolveAsync(new GitProfileScopeRequest(1, 20), expected, It.IsAny<CancellationToken>()), Times.Once); Assert.Equal("2", context.HttpContext.Response.Headers["X-GitCosmos-Effective-Profile"].ToString());
    }
    [Fact]
    public async Task FilterRejectsAmbiguousScopesAndUnsupportedAlternativesWithoutRunningTheAction()
    {
        var profiles = new Mock<IGitProfileService>(); var filter = new GitProfileOperationFilter(profiles.Object); var context = Context(new { a = new { repositoryId = 1, workspaceId = 20 }, b = new { repositoryId = 2, workspaceId = 21 } });
        Task<ActionExecutedContext> Next() => throw new InvalidOperationException(); await Assert.ThrowsAsync<ValidationAppException>(() => filter.OnActionExecutionAsync(context, Next));
        context = Context(new RepositoryBranchRequest(1, 20, "push", "main")); context.HttpContext.Request.Headers["X-GitCosmos-Profile"] = "arbitrary-command"; await Assert.ThrowsAsync<ValidationAppException>(() => filter.OnActionExecutionAsync(context, Next)); profiles.VerifyNoOtherCalls();
    }
    [Fact]
    public async Task NonGitControllersDoNotResolveAProfileAndAnActionFailureStillDisposesItsScope()
    {
        var profiles = new Mock<IGitProfileService>(); var context = Context(new { }, "Workspace"); await new GitProfileOperationFilter(profiles.Object).OnActionExecutionAsync(context, () => Task.FromResult(new ActionExecutedContext(context, [], context.Controller))); profiles.VerifyNoOtherCalls();
        profiles.Setup(x => x.ResolveAsync(It.IsAny<GitProfileScopeRequest>(), It.IsAny<int?>(), It.IsAny<CancellationToken>())).ReturnsAsync(new GitExecutionProfile(1, "A", "A", "a@example.invalid", "system", "", "", "", "version")); context = Context(new RepositoryBranchRequest(1, 20, "push", "main")); await Assert.ThrowsAsync<OperationFailedAppException>(() => new GitProfileOperationFilter(profiles.Object).OnActionExecutionAsync(context, () => throw new OperationFailedAppException("failure"))); Assert.Null(GitProfileExecution.Current);
    }
    [Fact]
    public async Task ControllersPreserveCustomResponseAndDelegation()
    {
        var service = new Mock<IGitProfileService>(); var profile = new GitProfileResponse(1, "A", "Author", "a@example.invalid", "system", "", "", "", "revision"); service.Setup(x => x.GetAllAsync(It.IsAny<CancellationToken>())).ReturnsAsync(CustomResponse<IReadOnlyList<GitProfileResponse>>.Ok(new[] { profile }));
        service.Setup(x => x.SaveAsync(It.IsAny<SaveGitProfileRequest>(), It.IsAny<CancellationToken>())).ReturnsAsync(CustomResponse<GitProfileResponse>.Ok(profile)); service.Setup(x => x.DeleteAsync(1, "revision", It.IsAny<CancellationToken>())).ReturnsAsync(CustomResponse<int>.Ok(1)); service.Setup(x => x.BindAsync(It.IsAny<BindGitProfileRequest>(), It.IsAny<CancellationToken>())).ReturnsAsync(CustomResponse<bool>.Ok(true)); service.Setup(x => x.GetEffectiveAsync(It.IsAny<GitProfileScopeRequest>(), It.IsAny<CancellationToken>())).ReturnsAsync(CustomResponse<EffectiveGitProfileResponse>.Ok(new(1, "repository", "A", "Author", "a@example.invalid", "profile", "hash")));
        var controller = new GitProfileController(service.Object); Assert.IsType<OkObjectResult>(await controller.GetAll(default)); Assert.IsType<OkObjectResult>(await controller.Save(new(0, "A", "Author", "a@example.invalid"), default)); Assert.IsType<OkObjectResult>(await controller.Delete(1, "revision", default)); Assert.IsType<OkObjectResult>(await controller.GetEffective(new(1, 0), default)); Assert.IsType<OkObjectResult>(await controller.Bind(new(1, 0, "profile", 1), default));
    }
    [Fact]
    public async Task ReadsGlobalIdentityAndRemoteMetadataWithoutMutations()
    {
        var runner = new Mock<IBoundedGitProcessRunner>(); runner.Setup(x => x.RunLimitedAsync(It.IsAny<string>(), It.IsAny<IReadOnlyList<string>>(), It.IsAny<int>(), It.IsAny<CancellationToken>())).ReturnsAsync((string _, IReadOnlyList<string> args, int _, CancellationToken _) => new LimitedGitOutput(0, args.Contains("user.name") ? "Global\n" : args.Contains("user.email") ? "global@example.invalid\n" : "remote.origin.url\nhttps://account@example.com/repo.git\0", false)); var reader = new GitGlobalIdentity(runner.Object); Assert.Equal(("Global", "global@example.invalid"), await reader.ReadAsync(default)); Assert.Equal("https://account@example.com/repo.git", Assert.Single(await reader.ReadRemoteUrlsAsync(Path.GetTempPath(), default)));
    }

    [Fact]
    public async Task ControllerFailureEnvelopesAreBadRequestsAndInitializationDelegates()
    {
        var service = new Mock<IGitProfileService>();
        service.Setup(x => x.GetAllAsync(It.IsAny<CancellationToken>())).ReturnsAsync(new CustomResponse<IReadOnlyList<GitProfileResponse>> { Success = false });
        service.Setup(x => x.SaveAsync(It.IsAny<SaveGitProfileRequest>(), It.IsAny<CancellationToken>())).ReturnsAsync(new CustomResponse<GitProfileResponse> { Success = false });
        service.Setup(x => x.DeleteAsync(1, "r", It.IsAny<CancellationToken>())).ReturnsAsync(new CustomResponse<int> { Success = false });
        service.Setup(x => x.GetEffectiveAsync(It.IsAny<GitProfileScopeRequest>(), It.IsAny<CancellationToken>())).ReturnsAsync(new CustomResponse<EffectiveGitProfileResponse> { Success = false });
        service.Setup(x => x.BindAsync(It.IsAny<BindGitProfileRequest>(), It.IsAny<CancellationToken>())).ReturnsAsync(new CustomResponse<bool> { Success = false });
        var c = new GitProfileController(service.Object); Assert.IsType<BadRequestObjectResult>(await c.GetAll(default)); Assert.IsType<BadRequestObjectResult>(await c.Save(new(0, "A", "A", "a@example.com"), default)); Assert.IsType<BadRequestObjectResult>(await c.Delete(1, "r", default)); Assert.IsType<BadRequestObjectResult>(await c.GetEffective(new(), default)); Assert.IsType<BadRequestObjectResult>(await c.Bind(new(1, 0, "inherit"), default));
        var init = new Mock<IRepositoryInitializationService>(); init.Setup(x => x.InitializeAsync(It.IsAny<InitializeRepositoryRequest>(), It.IsAny<CancellationToken>())).ReturnsAsync(CustomResponse<int>.Ok(1)); var controller = new RepositoryInitializationController(init.Object); Assert.IsType<OkObjectResult>(await controller.Initialize(new("C:/repo"), default)); init.Setup(x => x.InitializeAsync(It.IsAny<InitializeRepositoryRequest>(), It.IsAny<CancellationToken>())).ReturnsAsync(new CustomResponse<int> { Success = false }); Assert.IsType<BadRequestObjectResult>(await controller.Initialize(new("C:/repo"), default));
    }
    [Fact]
    public async Task FilterAcceptsAnExplicitAccountAndRejectsConflictingAccounts()
    {
        var profiles = new Mock<IGitProfileService>(); profiles.Setup(x => x.ResolveAsync(It.IsAny<GitProfileScopeRequest>(), It.IsAny<int?>(), It.IsAny<CancellationToken>())).ReturnsAsync(new GitExecutionProfile(2, "B", "B", "b@example.com", "system", "", "", "", "hash"));
        var filter = new GitProfileOperationFilter(profiles.Object); var context = Context(new { items = new[] { new { repositoryId = 1, workspaceId = 20, accountId = "2" } } });
        await filter.OnActionExecutionAsync(context, () => Task.FromResult(new ActionExecutedContext(context, [], context.Controller))); profiles.Verify(x => x.ResolveAsync(new(1, 20), 2, It.IsAny<CancellationToken>()), Times.Once);
        context = Context(new { a = new { accountId = "1" }, b = new { accountId = "2" } }); await Assert.ThrowsAsync<ValidationAppException>(() => filter.OnActionExecutionAsync(context, () => throw new InvalidOperationException()));
    }
    [Theory]
    [InlineData(1, false)]
    [InlineData(0, true)]
    public async Task GlobalIdentityHandlesMissingOrTruncatedValuesAndRejectsUnreadableRemoteMetadata(int code, bool truncated)
    {
        var runner = new Mock<IBoundedGitProcessRunner>(); runner.Setup(x => x.RunLimitedAsync(It.IsAny<string>(), It.IsAny<IReadOnlyList<string>>(), It.IsAny<int>(), It.IsAny<CancellationToken>())).ReturnsAsync(new LimitedGitOutput(code, "", truncated)); var identity = new GitGlobalIdentity(runner.Object); Assert.Equal(("", ""), await identity.ReadAsync(default));
        if (truncated) await Assert.ThrowsAsync<OperationFailedAppException>(() => identity.ReadRemoteUrlsAsync(Path.GetTempPath(), default)); else Assert.Empty(await identity.ReadRemoteUrlsAsync(Path.GetTempPath(), default));
        runner.Setup(x => x.RunLimitedAsync(It.IsAny<string>(), It.IsAny<IReadOnlyList<string>>(), It.IsAny<int>(), It.IsAny<CancellationToken>())).ReturnsAsync(new LimitedGitOutput(128, "", false)); await Assert.ThrowsAsync<OperationFailedAppException>(() => identity.ReadRemoteUrlsAsync(Path.GetTempPath(), default));
    }

}
