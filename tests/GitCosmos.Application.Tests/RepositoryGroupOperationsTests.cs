using GitCosmos.API.Controllers;
using GitCosmos.Application.Common;
using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.DTOs.Requests.Repository;
using GitCosmos.Application.Interfaces.Git;
using GitCosmos.Application.Interfaces.Services;
using GitCosmos.Application.Services;
using GitCosmos.Application.Validators.Repository;
using GitCosmos.Domain.Entities;
using GitCosmos.Domain.Interfaces.Repositories;
using GitCosmos.Infrastructure.Git;
using Microsoft.AspNetCore.Mvc;
using Moq;

namespace GitCosmos.Application.Tests;

public class RepositoryGroupOperationsTests
{
    [Theory]
    [InlineData(false)][InlineData(true)]
    public async Task AddsAModuleAndFetchesNestedModulesOnlyWhenExplicitlySelected(bool nested)
    {
        using var f = new Fixture(); var request = new RepositoryBranchRequest(1, 0, "addSubmodule", "repository", Url: "https://example.com/project.git", Destination: "libs/new", FetchNested: nested);
        await f.Engine.PrepareAsync(f.Root, request, default); f.Writer.VerifyNoOtherCalls(); await f.Engine.ExecuteAsync(f.Root, request, default);
        Assert.Equal(nested ? 2 : 1, f.Writer.Invocations.Count);
        if (nested) { var args = (IReadOnlyList<string>)f.Writer.Invocations[1].Arguments[1]; Assert.Contains("--recursive", args); Assert.Equal("libs/new", args.Last()); Assert.Contains("protocol.file.allow=never", args); }
    }
    [Theory]
    [InlineData("initSubmodules", false, true, false)]
    [InlineData("initSubmodules", true, true, false)]
    [InlineData("updateSubmodules", true, false, true)]
    [InlineData("updateSubmodules", false, true, false)]
    public async Task ExecutesTheReviewedSubmoduleChoices(string operation, bool recursive, bool initialize, bool remote)
    {
        using var f = new Fixture(); f.Modules();
        var request = new RepositoryBranchRequest(1, 0, operation, "repository", FetchNested: recursive, InitializeSubmodules: initialize, SubmoduleRemote: remote);
        var plan = await f.Engine.PrepareAsync(f.Root, request, default); f.Writer.VerifyNoOtherCalls(); await f.Engine.ExecuteAsync(f.Root, request, default);
        var args = (IReadOnlyList<string>)f.Writer.Invocations.Single().Arguments[1]; Assert.Equal(recursive, args.Contains("--recursive")); Assert.Equal(remote, args.Contains("--remote")); Assert.Equal(operation == "initSubmodules" ? recursive : initialize, args.Contains("--init"));
        Assert.NotEqual(plan.Token, (await f.Engine.PrepareAsync(f.Root, request with { FetchNested = !recursive }, default)).Token);
    }
    [Fact]
    public async Task AddsSubmoduleFromSelectedBranchAndRejectsInvalidBranchBeforeWriting()
    {
        using var f = new Fixture(); var request = new RepositoryBranchRequest(1, 0, "addSubmodule", "repository", Url:"https://host/repo.git", Destination:"libs/new", SubmoduleBranch:"release");
        await f.Engine.PrepareAsync(f.Root, request, default); await f.Engine.ExecuteAsync(f.Root, request, default);
        Assert.Contains("release", (IReadOnlyList<string>)f.Writer.Invocations.Single().Arguments[1]); f.Writer.Invocations.Clear();
        f.Reader.Setup(x => x.RunLimitedAsync(f.Root, It.Is<IReadOnlyList<string>>(a => a[0] == "check-ref-format"), It.IsAny<int>(), It.IsAny<CancellationToken>())).ReturnsAsync(new LimitedGitOutput(1,"",false));
        await Assert.ThrowsAsync<ValidationAppException>(() => f.Engine.PrepareAsync(f.Root, request, default)); f.Writer.VerifyNoOtherCalls();
    }

    private sealed class Fixture : IDisposable
    {
        public string Root { get; } = Directory.CreateTempSubdirectory("gitcosmos-group-tests-").FullName;
        public Mock<IBoundedGitProcessRunner> Reader { get; } = new();
        public Mock<IGitMutationRunner> Writer { get; } = new();
        public string Refs = "", ModulePaths = "", Config = "", Index = "", Remotes = "", ModuleStatus = "", ModuleUrl = "https://example.com/project.git", Override = "";
        public int Exit; public bool Truncated;
        public RepositoryGroupOperations Engine { get; }
        public Fixture()
        {
            Directory.CreateDirectory(Path.Combine(Root, ".git"));
            Reader.Setup(x => x.RunLimitedAsync(It.IsAny<string>(), It.IsAny<IReadOnlyList<string>>(), It.IsAny<int>(), It.IsAny<CancellationToken>())).ReturnsAsync((string path, IReadOnlyList<string> args, int _, CancellationToken _) =>
            {
                var command = string.Join(' ', args);
                var output = args[0] switch
                {
                    "for-each-ref" => Refs,
                    "rev-parse" => args.Contains("--absolute-git-dir") || args.Contains("--git-common-dir") ? Path.Combine(Root, ".git") : new string('a', 40),
                    "status" => path == Root ? "" : ModuleStatus,
                    "ls-files" => Index,
                    "remote" => Remotes,
                    "config" when args.Contains("--get-regexp") => ModulePaths,
                    "config" when args.Contains("--get") => args.Contains("--local") ? Override : ModuleUrl,
                    "config" => Config,
                    _ => ""
                };
                return new LimitedGitOutput(Exit, output, Truncated);
            });
            Writer.Setup(x => x.RunAsync(It.IsAny<string>(), It.IsAny<IReadOnlyList<string>>(), It.IsAny<CancellationToken>())).ReturnsAsync(new LimitedGitOutput(0, "done", false));
            Engine = new(Reader.Object, Writer.Object);
        }
        public void Modules(string path = "libs/sample") { File.WriteAllText(Path.Combine(Root, ".gitmodules"), "[submodule \"sample\"]"); ModulePaths = "submodule.sample.path\n" + path + "\0"; }
        public void Dispose() => Directory.Delete(Root, true);
    }
    [Theory]
    [InlineData("https://example.com/repo.git")]
    [InlineData("http://example.com/repo.git")]
    [InlineData("ssh://git@example.com/repo.git")]
    [InlineData("git://example.com/repo.git")]
    [InlineData("git@example.com:repo.git")]
    public void AllowsKnownNetworkAddresses(string url) => RepositoryGroupOperations.ValidateUrl(url);
    [Theory]
    [InlineData("")][InlineData(" ")][InlineData("-option")][InlineData("ext::command")][InlineData("file:///tmp/repo")][InlineData("C:/repo")][InlineData("https://user:secret@example.com/repo")][InlineData("ssh://user:secret@example.com/repo")][InlineData("https://example.com/repo?token=x")][InlineData("https://example.com/repo#fragment")][InlineData("https://example.com/a b")][InlineData("https://example.com/a\nb")]
    public void RejectsUnsafeOrCredentialBearingAddresses(string url) => Assert.Throws<ValidationAppException>(() => RepositoryGroupOperations.ValidateUrl(url));
    [Theory]
    [InlineData("../outside")][InlineData(".git/objects")][InlineData(".gitmodules")][InlineData("libs//x")][InlineData("-option")][InlineData("x.")][InlineData("NUL")][InlineData("a\nb")][InlineData("")]
    public void RejectsInvalidSubmoduleDestinations(string path) { using var f = new Fixture(); Assert.Throws<ValidationAppException>(() => RepositoryGroupOperations.RelativePath(f.Root, path, true)); }
    [Fact]
    public void ValidatesAbsentNestedPathsAndRefusesExistingFolders()
    {
        using var f = new Fixture(); Assert.Equal(Path.Combine(f.Root, "libs", "sample"), RepositoryGroupOperations.RelativePath(f.Root, "libs/sample", true));
        Directory.CreateDirectory(Path.Combine(f.Root, "libs", "sample")); Assert.Throws<ConflictAppException>(() => RepositoryGroupOperations.RelativePath(f.Root, "libs/sample", true));
        Assert.Throws<ValidationAppException>(() => RepositoryGroupOperations.RelativePath(f.Root, Path.GetFullPath(f.Root), true));
    }
    [Fact]
    public async Task ReadsLocalTagsDatesAndConfiguredSubmodulePaths()
    {
        using var f = new Fixture(); var sha = new string('a', 40); var peeled = new string('b', 40); f.Refs = $"refs/heads/main\0{sha}\0\01700000000\nrefs/tags/v1\0{sha}\0{peeled}\01700000000\n";
        f.Modules(); var result = await f.Engine.ReadSidebarAsync(f.Root, default); Assert.Equal(2, result.References.Count); Assert.Equal(peeled, result.References[1].Sha); Assert.Equal(1700000000, result.References[0].UpdatedAt); Assert.Equal(["libs/sample"], result.Submodules); f.Writer.VerifyNoOtherCalls();
        f.ModulePaths = ""; Assert.Empty((await f.Engine.ReadSidebarAsync(f.Root, default)).Submodules);
    }
    [Theory]
    [InlineData("broken")][InlineData("refs/tags/x\0bad\0\01")][InlineData("refs/tags/x\0aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa\0bad\01")][InlineData("refs/tags/x\0aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa\0\0bad")]
    public async Task RejectsMalformedReferenceOutput(string output) { using var f = new Fixture(); f.Refs = output; await Assert.ThrowsAsync<OperationFailedAppException>(() => f.Engine.ReadSidebarAsync(f.Root, default)); }
    [Fact]
    public async Task RejectsMalformedOrDuplicateModulePathsAndTruncatedReads()
    {
        using var f = new Fixture(); f.Modules(); f.ModulePaths = "broken\0"; await Assert.ThrowsAsync<OperationFailedAppException>(() => f.Engine.ReadSidebarAsync(f.Root, default));
        f.Modules(); f.ModulePaths += f.ModulePaths; await Assert.ThrowsAsync<ValidationAppException>(() => f.Engine.ReadSidebarAsync(f.Root, default));
        f.ModulePaths = ""; f.Truncated = true; await Assert.ThrowsAsync<OperationFailedAppException>(() => f.Engine.ReadSidebarAsync(f.Root, default));
        f.Truncated = false; f.Exit = 2; await Assert.ThrowsAsync<OperationFailedAppException>(() => f.Engine.ReadSidebarAsync(f.Root, default));
    }
    [Theory]
    [InlineData("addRemote")][InlineData("addSubmodule")][InlineData("updateSubmodules")]
    public async Task PlansThenExecutesOnlyExplicitGroupOperationsWithoutForce(string operation)
    {
        using var f = new Fixture(); if (operation == "updateSubmodules") f.Modules(); var request = new RepositoryBranchRequest(1, 0, operation, "backup", Destination: "libs/new", Url: "https://example.com/new.git");
        var plan = await f.Engine.PrepareAsync(f.Root, request, default); Assert.Equal(64, plan.Token.Length); f.Writer.VerifyNoOtherCalls();
        await f.Engine.ExecuteAsync(f.Root, request, default); var args = (IReadOnlyList<string>)f.Writer.Invocations.Single().Arguments[1]; Assert.DoesNotContain("--force", args); Assert.Contains("protocol.file.allow=never", args); Assert.Contains("protocol.ext.allow=never", args);
        Assert.Contains(operation == "addRemote" ? "remote" : "submodule", args); if (operation == "updateSubmodules") { Assert.Contains("--checkout", args); Assert.DoesNotContain("--remote", args); Assert.Contains("libs/sample", args); }
        f.Config = "changed config"; var changed = await f.Engine.PrepareAsync(f.Root, request, default); Assert.NotEqual(plan.Token, changed.Token);
        f.Writer.Setup(x => x.RunAsync(It.IsAny<string>(), It.IsAny<IReadOnlyList<string>>(), default)).ReturnsAsync(new LimitedGitOutput(1, "error", false)); await Assert.ThrowsAsync<OperationFailedAppException>(() => f.Engine.ExecuteAsync(f.Root, request, default));
    }
    [Fact]
    public async Task RefusesDuplicateRemotesPendingOperationsAndUnavailableSubmodules()
    {
        using var f = new Fixture(); var request = new RepositoryBranchRequest(1, 0, "addRemote", "backup", Url: "https://example.com/new.git");
        f.Remotes = "backup\n"; await Assert.ThrowsAsync<ConflictAppException>(() => f.Engine.PrepareAsync(f.Root, request, default)); f.Remotes = "";
        File.WriteAllText(Path.Combine(f.Root, ".git", "MERGE_HEAD"), "pending"); await Assert.ThrowsAsync<ConflictAppException>(() => f.Engine.PrepareAsync(f.Root, request, default)); File.Delete(Path.Combine(f.Root, ".git", "MERGE_HEAD"));
        await Assert.ThrowsAsync<ValidationAppException>(() => f.Engine.PrepareAsync(f.Root, request with { Operation = "updateSubmodules" }, default));
        await Assert.ThrowsAsync<ValidationAppException>(() => f.Engine.PrepareAsync(f.Root, request with { IsRemote = true }, default));
        await Assert.ThrowsAsync<ValidationAppException>(() => f.Engine.PrepareAsync(f.Root, request with { Operation = "unknown" }, default));
        await Assert.ThrowsAsync<ValidationAppException>(() => f.Engine.ExecuteAsync(f.Root, request with { Operation = "unknown" }, default));
    }
    [Fact]
    public async Task ProtectsLocalSubmoduleChangesAndReviewsTheConfiguredUrlOverride()
    {
        using var f = new Fixture(); f.Modules(); var path = Path.Combine(f.Root, "libs", "sample"); Directory.CreateDirectory(path); var request = new RepositoryBranchRequest(1, 0, "updateSubmodules", "repository");
        await f.Engine.PrepareAsync(f.Root, request, default); File.WriteAllText(Path.Combine(path, "unexpected.txt"), "keep"); await Assert.ThrowsAsync<ValidationAppException>(() => f.Engine.PrepareAsync(f.Root, request, default)); File.Delete(Path.Combine(path, "unexpected.txt"));
        File.WriteAllText(Path.Combine(path, ".git"), "gitdir: ../../.git/modules/sample"); await f.Engine.PrepareAsync(f.Root, request, default); f.Override = "file:///unsafe"; await Assert.ThrowsAsync<ValidationAppException>(() => f.Engine.PrepareAsync(f.Root, request, default)); f.Override = "https://example.com/override.git";
        f.ModuleStatus = " M file\0"; await Assert.ThrowsAsync<ConflictAppException>(() => f.Engine.PrepareAsync(f.Root, request, default)); f.ModuleStatus = ""; Assert.NotNull(await f.Engine.PrepareAsync(f.Root, request, default)); f.Writer.VerifyNoOtherCalls();
    }
    [Theory]
    [InlineData(true)][InlineData(false)]
    public async Task SidebarControllerAndServicePreserveScopeAndEnvelopes(bool success)
    {
        var branches = new Mock<IRepositoryBranches>(); var catalog = new Mock<IRepositoryCatalogRepository>(); var root = Path.GetFullPath("registered"); catalog.Setup(x => x.FindAsync(1, default)).ReturnsAsync(new GitRepository { Id = 1, LocalPath = root }); branches.Setup(x => x.ReadSidebarAsync(root, default)).ReturnsAsync(new SidebarResources([], []));
        var service = new RepositoryBranchService(catalog.Object, Mock.Of<IWorkspaceRepository>(), Mock.Of<IRepositoryLinkRepository>(), branches.Object); Assert.True((await service.GetSidebarAsync(new(1))).Success);
        var response = new CustomResponse<SidebarResources> { Success = success, Result = new([], []) }; var mock = new Mock<IRepositoryBranchService>(); mock.Setup(x => x.GetSidebarAsync(new(1), default)).ReturnsAsync(response); var result = Assert.IsAssignableFrom<ObjectResult>(await new RepositoryBranchController(mock.Object).GetSidebar(new(1), default)); Assert.Equal(success ? 200 : 400, result.StatusCode); Assert.Same(response, result.Value);
        Assert.True(new RepositoryBranchRequestValidator().Validate(new RepositoryBranchRequest(1, 0, "addRemote", "backup", Url: "https://example.com/new.git")).IsValid);
    }
    [Fact]
    public async Task BranchFacadeLocksGroupOperationsAndRefusesChangedReviewedState()
    {
        using var f = new Fixture(); var inspector = new Mock<IGitRepositoryInspector>(); inspector.Setup(x => x.InspectAsync(f.Root, default)).ReturnsAsync(new LocalGitRepository("Repo", f.Root, f.Root)); var facade = new RepositoryBranches(f.Reader.Object, f.Writer.Object, inspector.Object, Mock.Of<IRepositoryChangesReader>()); Assert.Empty((await facade.ReadSidebarAsync(f.Root)).References); var request = new RepositoryBranchRequest(1, 0, "addRemote", "backup", Url: "https://example.com/backup.git"); var plan = await facade.PrepareAsync(f.Root, request); f.Config = "external change"; await Assert.ThrowsAsync<ConflictAppException>(() => facade.ExecuteAsync(f.Root, new(request, plan.Token))); f.Writer.VerifyNoOtherCalls(); f.Config = ""; Assert.Equal("backup", await facade.ExecuteAsync(f.Root, new(request, plan.Token)));
    }
}
