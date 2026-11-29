using GitCosmos.API.Controllers;
using GitCosmos.Application.Common;
using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.Common.Localization;
using GitCosmos.Application.DTOs.Requests.Repository;
using GitCosmos.Application.Interfaces.Git;
using GitCosmos.Application.Interfaces.Services;
using GitCosmos.Application.Services;
using GitCosmos.Domain.Entities;
using GitCosmos.Domain.Interfaces.Repositories;
using Microsoft.AspNetCore.Mvc;
using Moq;
namespace GitCosmos.Application.Tests;
public class RepositoryStashServiceTests
{
    [Theory]
    [InlineData("pt-BR")] [InlineData("es")] [InlineData("en")]
    public async Task ValidatesRequestsAndReadsOnlyCatalogOrWorkspaceRoots(string language)
    {
        RequestLanguage.Current = language; var catalog = new Mock<IRepositoryCatalogRepository>(); var workspaces = new Mock<IWorkspaceRepository>(); var links = new Mock<IRepositoryLinkRepository>(); var reader = new Mock<IRepositoryStashReader>(); var service = new RepositoryStashService(catalog.Object, workspaces.Object, links.Object, reader.Object); var request = new RepositoryStashRequest(1); var sha = new string('a', 40);
        await Assert.ThrowsAsync<ValidationAppException>(() => service.ReadAsync(request with { RepositoryId = 0 }, default)); await Assert.ThrowsAsync<ValidationAppException>(() => service.ReadAsync(request with { WorkspaceId = -1 }, default));
        foreach (var invalid in new[] { null, "bad", new string('Z', 40) }) await Assert.ThrowsAsync<ValidationAppException>(() => service.ReadFilesAsync(new(1, invalid!), default));
        await Assert.ThrowsAsync<NotFoundAppException>(() => service.ReadAsync(request, default)); await Assert.ThrowsAsync<NotFoundAppException>(() => service.ReadAsync(request with { WorkspaceId = 2 }, default));
        workspaces.Setup(x => x.ExistsAsync(2, It.IsAny<CancellationToken>())).ReturnsAsync(true); links.Setup(x => x.GetAllAsync(2, It.IsAny<CancellationToken>())).ReturnsAsync([]); await Assert.ThrowsAsync<NotFoundAppException>(() => service.ReadFilesAsync(new(1, sha, 2), default));
        var repo = new GitRepository { Id = 1, Name = "repo", LocalPath = "stored-root" }; catalog.Setup(x => x.FindAsync(1, It.IsAny<CancellationToken>())).ReturnsAsync(repo); links.Setup(x => x.GetAllAsync(2, It.IsAny<CancellationToken>())).ReturnsAsync([repo]);
        var list = new GitStashList([], false); GitStashFile[] files = [new("new.vue", "A", "untracked")]; reader.Setup(x => x.ReadAsync("stored-root", It.IsAny<CancellationToken>())).ReturnsAsync(list); reader.Setup(x => x.ReadFilesAsync("stored-root", sha, It.IsAny<CancellationToken>())).ReturnsAsync(files);
        Assert.Same(list, (await service.ReadAsync(request, default)).Result); Assert.Same(list, (await service.ReadAsync(request with { WorkspaceId = 2 }, default)).Result); Assert.Same(files, (await service.ReadFilesAsync(new(1, sha, 2), default)).Result);
        foreach (var key in new[] { "stash.message_invalid", "stash.read_failed", "stash.not_found" }) Assert.NotEqual(key, LocalizedText.Get(key));
    }
    [Theory]
    [InlineData(true)] [InlineData(false)]
    public async Task ControllerPreservesCustomResponse(bool success)
    {
        var service = new Mock<IRepositoryStashService>(); var request = new RepositoryStashRequest(1); var files = new RepositoryStashFilesRequest(1, new string('a', 40)); service.Setup(x => x.ReadAsync(request, default)).ReturnsAsync(new CustomResponse<GitStashList> { Success = success }); service.Setup(x => x.ReadFilesAsync(files, default)).ReturnsAsync(new CustomResponse<IReadOnlyList<GitStashFile>> { Success = success });
        var controller = new RepositoryStashController(service.Object); foreach (var result in new[] { await controller.GetStashes(request, default), await controller.GetFiles(files, default) }) Assert.Equal(success ? typeof(OkObjectResult) : typeof(BadRequestObjectResult), result.GetType());
    }
}
