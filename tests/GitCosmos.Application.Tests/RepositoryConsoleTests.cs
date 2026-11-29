using System.ComponentModel;
using System.Diagnostics;
using GitCosmos.API.Controllers;
using GitCosmos.Application.Common;
using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.Common.Localization;
using GitCosmos.Application.DTOs.Requests.Repository;
using GitCosmos.Application.Interfaces.FileSystem;
using GitCosmos.Application.Interfaces.Git;
using GitCosmos.Application.Interfaces.Services;
using GitCosmos.Application.Services;
using GitCosmos.Domain.Entities;
using GitCosmos.Domain.Interfaces.Repositories;
using GitCosmos.Infrastructure.FileSystem;
using Microsoft.AspNetCore.Mvc;
using Moq;
namespace GitCosmos.Application.Tests;
public class RepositoryConsoleTests
{
    [Fact]
    public async Task OpensOnlyRegisteredSubmodulesAndSeparatesEditorsFromConsoleChoices()
    {
        var root = Path.GetFullPath("registered-parent"); var child = Path.Combine(root, "libs", "module"); var catalog = new Mock<IRepositoryCatalogRepository>(); var inspector = new Mock<IGitRepositoryInspector>(); var console = new Mock<IRepositoryConsole>(); var branches = new Mock<IRepositoryBranches>();
        catalog.Setup(x => x.FindAsync(1, It.IsAny<CancellationToken>())).ReturnsAsync(new GitRepository { Id = 1, LocalPath = root });
        inspector.Setup(x => x.InspectAsync(root, It.IsAny<CancellationToken>())).ReturnsAsync(new LocalGitRepository("parent", root, root)); inspector.Setup(x => x.InspectAsync(child, It.IsAny<CancellationToken>())).ReturnsAsync(new LocalGitRepository("module", child, child));
        branches.Setup(x => x.ReadSidebarAsync(root, It.IsAny<CancellationToken>())).ReturnsAsync(new SidebarResources([], ["libs/module"])); console.Setup(x => x.Tools()).Returns([new("powershell", "PowerShell"), new("vscode", "Visual Studio Code")]);
        var service = new RepositoryConsoleService(catalog.Object, Mock.Of<IWorkspaceRepository>(), Mock.Of<IRepositoryLinkRepository>(), inspector.Object, console.Object, branches.Object); var request = new RepositoryConsoleRequest(1, SubmodulePath: "libs/module");
        Assert.Equal("powershell", Assert.Single((await service.ToolsAsync(request, default)).Result!).Id); Assert.Equal("vscode", Assert.Single((await service.ToolsAsync(request with { Tool = "editors" }, default)).Result!).Id);
        await service.RevealAsync(request, default); await service.OpenAsync(request with { Tool = "vscode" }, default); console.Verify(x => x.Reveal(child), Times.Once); console.Verify(x => x.Open(child, "vscode"), Times.Once);
        foreach (var invalid in new[] { null, "other", "../escape", "bad\npath", new string('x', 2001), root }) await Assert.ThrowsAsync<ValidationAppException>(() => service.ToolsAsync(request with { SubmodulePath = invalid! }, default));
        inspector.Setup(x => x.InspectAsync(child, It.IsAny<CancellationToken>())).ReturnsAsync(new LocalGitRepository("wrong", root, root)); await Assert.ThrowsAsync<ValidationAppException>(() => service.RevealAsync(request, default));
        var missing = new RepositoryConsoleService(catalog.Object, Mock.Of<IWorkspaceRepository>(), Mock.Of<IRepositoryLinkRepository>(), inspector.Object, console.Object); await Assert.ThrowsAsync<ValidationAppException>(() => missing.ToolsAsync(request, default));
        branches.Setup(x => x.ReadSidebarAsync(root, It.IsAny<CancellationToken>())).ReturnsAsync(new SidebarResources([], ["../escape"])); await Assert.ThrowsAsync<ValidationAppException>(() => service.ToolsAsync(request with { SubmodulePath = "../escape" }, default));
    }
    private sealed class Desktop : RepositoryConsole
    {
        public bool Supported = true, Installed = true, Folder = true, Pwsh = true, NullProcess;
        public Exception? Error; public List<ProcessStartInfo> Calls = [];
        protected override bool SupportsDesktop => Supported;
        protected override bool Exists(string path) => Installed && (Pwsh || !path.EndsWith("pwsh.exe", StringComparison.Ordinal));
        protected override bool DirectoryExists(string path) => Folder;
        protected override Process? Start(ProcessStartInfo info) { Calls.Add(info); if (Error is not null) throw Error; return NullProcess ? null : new Process(); }
    }
    [Fact]
    public void DiscoversInstalledToolsAndStartsAVisibleConsoleInTheExactRepositoryFolder()
    {
        var desktop = new Desktop(); Assert.Equal(3, desktop.Tools().Count); Assert.Equal("PowerShell 7", desktop.Tools()[0].Name);
        var root = Path.Combine(Path.GetTempPath(), "repository with 'quotes' and spaces");
        desktop.Open(root, "powershell"); var ps = Assert.Single(desktop.Calls); Assert.Equal(root, ps.WorkingDirectory); Assert.True(ps.UseShellExecute); Assert.Equal(ProcessWindowStyle.Normal, ps.WindowStyle); Assert.Equal(new[] { "-NoLogo", "-NoExit", "-NoProfile" }, ps.ArgumentList);
        desktop.Open(root, "gitbash"); Assert.Equal("--cd=" + root, Assert.Single(desktop.Calls[1].ArgumentList)); Assert.EndsWith("git-bash.exe", desktop.Calls[1].FileName);
        desktop.Open(root, "vscode"); Assert.Equal(new[] { "--new-window", root }, desktop.Calls[2].ArgumentList);
        desktop.Pwsh = false; Assert.Equal("Windows PowerShell", desktop.Tools()[0].Name);
        desktop.Folder = false; Assert.Throws<ValidationAppException>(() => desktop.Open(root, "powershell")); desktop.Folder = true;
        Assert.Throws<ValidationAppException>(() => desktop.Open(root, "arbitrary.exe")); desktop.Installed = false; Assert.Empty(desktop.Tools()); Assert.Throws<ValidationAppException>(() => desktop.Open(root, "powershell")); desktop.Installed = true; desktop.Supported = false; Assert.Empty(desktop.Tools());
    }
    [Fact]
    public void ReportsLaunchFailuresWithoutStartingTestPrograms()
    {
        var desktop = new Desktop { NullProcess = true }; Assert.Throws<OperationFailedAppException>(() => desktop.Open("root", "powershell")); desktop.NullProcess = false;
        foreach (var cause in new Exception[] { new Win32Exception(), new IOException(), new UnauthorizedAccessException() }) { desktop.Error = cause; Assert.Throws<OperationFailedAppException>(() => desktop.Open("root", "gitbash")); }
    }
    [Fact]
    public void RevealsRegisteredFoldersWithoutStartingTestPrograms()
    {
        var desktop = new Desktop(); desktop.Reveal("C:/repository with spaces"); var call = Assert.Single(desktop.Calls); Assert.EndsWith("explorer.exe", call.FileName); Assert.Equal(["C:/repository with spaces"], call.ArgumentList); Assert.True(call.UseShellExecute); desktop.Supported = false; Assert.Throws<ValidationAppException>(() => desktop.Reveal("root")); desktop.Supported = true; desktop.Folder = false; Assert.Throws<ValidationAppException>(() => desktop.Reveal("root")); desktop.Folder = true; desktop.NullProcess = true; Assert.Throws<OperationFailedAppException>(() => desktop.Reveal("root")); desktop.NullProcess = false; foreach (var error in new Exception[] { new IOException(), new Win32Exception(), new UnauthorizedAccessException() }) { desktop.Error = error; Assert.Throws<OperationFailedAppException>(() => desktop.Reveal("root")); }
    }
    [Fact]
    public async Task RevealResolvesOnlyTheRegisteredRootThroughServiceAndController()
    {
        var root = Path.GetFullPath("registered-repository"); var catalog = new Mock<IRepositoryCatalogRepository>(); catalog.Setup(x => x.FindAsync(1, default)).ReturnsAsync(new GitRepository { Id = 1, LocalPath = root }); var inspector = new Mock<IGitRepositoryInspector>(); inspector.Setup(x => x.InspectAsync(root, default)).ReturnsAsync(new LocalGitRepository("Repo", root, root)); var desktop = new Mock<IRepositoryConsole>(); var service = new RepositoryConsoleService(catalog.Object, Mock.Of<IWorkspaceRepository>(), Mock.Of<IRepositoryLinkRepository>(), inspector.Object, desktop.Object);
        Assert.True((await service.RevealAsync(new(1), default)).Result); desktop.Verify(x => x.Reveal(root), Times.Once); await Assert.ThrowsAsync<NotFoundAppException>(() => service.RevealAsync(new(2), default));
        foreach (var success in new[] { true, false }) { var mock = new Mock<IRepositoryConsoleService>(); mock.Setup(x => x.RevealAsync(new(1), default)).ReturnsAsync(new CustomResponse<bool> { Success = success, Result = true }); var result = Assert.IsAssignableFrom<ObjectResult>(await new RepositoryConsoleController(mock.Object).Reveal(new(1), default)); Assert.Equal(success ? 200 : 400, result.StatusCode); }
    }
    [Theory]
    [InlineData("pt-BR")] [InlineData("es")] [InlineData("en")]
    public async Task ResolvesOnlyCatalogOrLinkedRootsAndRestrictsToolIds(string language)
    {
        RequestLanguage.Current = language; var catalog = new Mock<IRepositoryCatalogRepository>(); var workspaces = new Mock<IWorkspaceRepository>(); var links = new Mock<IRepositoryLinkRepository>(); var inspector = new Mock<IGitRepositoryInspector>(); var console = new Mock<IRepositoryConsole>();
        var service = new RepositoryConsoleService(catalog.Object, workspaces.Object, links.Object, inspector.Object, console.Object); var request = new RepositoryConsoleRequest(1);
        await Assert.ThrowsAsync<ValidationAppException>(() => service.ToolsAsync(request with { RepositoryId = 0 }, default)); await Assert.ThrowsAsync<ValidationAppException>(() => service.ToolsAsync(request with { WorkspaceId = -1 }, default));
        await Assert.ThrowsAsync<NotFoundAppException>(() => service.ToolsAsync(request, default)); await Assert.ThrowsAsync<NotFoundAppException>(() => service.ToolsAsync(request with { WorkspaceId = 2 }, default));
        workspaces.Setup(x => x.ExistsAsync(2, It.IsAny<CancellationToken>())).ReturnsAsync(true); links.Setup(x => x.GetAllAsync(2, It.IsAny<CancellationToken>())).ReturnsAsync([]); await Assert.ThrowsAsync<NotFoundAppException>(() => service.ToolsAsync(request with { WorkspaceId = 2 }, default));
        var root = Path.Combine(Path.GetTempPath(), "console-scoped-root"); var repo = new GitRepository { Id = 1, Name = "Repo", LocalPath = root }; catalog.Setup(x => x.FindAsync(1, It.IsAny<CancellationToken>())).ReturnsAsync(repo); links.Setup(x => x.GetAllAsync(2, It.IsAny<CancellationToken>())).ReturnsAsync([repo]); inspector.Setup(x => x.InspectAsync(root, It.IsAny<CancellationToken>())).ReturnsAsync(new LocalGitRepository("Repo", root, root));
        console.Setup(x => x.Tools()).Returns([new("powershell", "PowerShell")]); Assert.Single((await service.ToolsAsync(request, default)).Result!); Assert.Single((await service.ToolsAsync(request with { WorkspaceId = 2 }, default)).Result!);
        foreach (var invalid in new[] { "", "gitbash", "cmd", "powershell;evil", null }) await Assert.ThrowsAsync<ValidationAppException>(() => service.OpenAsync(request with { Tool = invalid! }, default));
        Assert.True((await service.OpenAsync(request with { Tool = "powershell", WorkspaceId = 2 }, default)).Result); console.Verify(x => x.Open(root, "powershell"), Times.Once);
        using var cancelled = new CancellationTokenSource(); cancelled.Cancel(); await Assert.ThrowsAnyAsync<OperationCanceledException>(() => service.OpenAsync(request with { Tool = "powershell" }, cancelled.Token)); console.Verify(x => x.Open(root, "powershell"), Times.Once);
        inspector.Setup(x => x.InspectAsync(root, It.IsAny<CancellationToken>())).ReturnsAsync(new LocalGitRepository("Other", root + "-other", root)); await Assert.ThrowsAsync<ValidationAppException>(() => service.ToolsAsync(request, default));
        foreach (var key in new[] { "console.failed", "console.unavailable" }) Assert.NotEqual(key, LocalizedText.Get(key));
    }
    [Theory]
    [InlineData(true)] [InlineData(false)]
    public async Task ControllerKeepsCustomResponseAndStatus(bool success)
    {
        var service = new Mock<IRepositoryConsoleService>(); var request = new RepositoryConsoleRequest(1);
        service.Setup(x => x.ToolsAsync(request, default)).ReturnsAsync(new CustomResponse<IReadOnlyList<RepositoryConsoleTool>> { Success = success }); service.Setup(x => x.OpenAsync(request, default)).ReturnsAsync(new CustomResponse<bool> { Success = success });
        var controller = new RepositoryConsoleController(service.Object); foreach (var result in new[] { await controller.GetTools(request, default), await controller.Open(request, default) }) Assert.Equal(success ? typeof(OkObjectResult) : typeof(BadRequestObjectResult), result.GetType());
    }
}
