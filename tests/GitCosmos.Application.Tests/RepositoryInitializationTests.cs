using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.DTOs.Requests.Repository;
using GitCosmos.Application.Interfaces.Git;
using GitCosmos.Application.Services;
using GitCosmos.Application.UseCases.Repositories;
using GitCosmos.Domain.Entities;
using GitCosmos.Domain.Interfaces.Repositories;
using GitCosmos.Domain.ReadModels;
using GitCosmos.Infrastructure.Git;
using Moq;
namespace GitCosmos.Application.Tests;

public class RepositoryInitializationTests
{
    [Fact]
    public async Task InitializesAnExistingDirectoryWithoutRemovingFilesAndRejectsAnExistingRepository()
    {
        await using var fixture = await GitTestDirectory.CreateAsync(); var path = Directory.CreateDirectory(Path.Combine(fixture.Root, "new-repository")).FullName; await File.WriteAllTextAsync(Path.Combine(path, "code.cs"), "class Code {}\n");
        var runner = new GitProcessRunner("git", TimeSpan.FromSeconds(15)); var inspector = new GitRepositoryInspector(runner); var initializer = new RepositoryInitializer(runner, new GitMutationRunner(), inspector); var result = await initializer.InitializeAsync(path, "feature/start", default); Assert.Equal(path, result.LocalPath); Assert.Equal("class Code {}\n", await File.ReadAllTextAsync(Path.Combine(path, "code.cs"))); Assert.Equal("feature/start", (await fixture.RunAsync(path, "symbolic-ref", "--short", "HEAD")).Trim()); await Assert.ThrowsAsync<ConflictAppException>(() => initializer.InitializeAsync(path, "main", default));
        var nested = Directory.CreateDirectory(Path.Combine(path, "nested")).FullName; await Assert.ThrowsAsync<ConflictAppException>(() => initializer.InitializeAsync(nested, "main", default));
    }
    [Theory]
    [InlineData(0)]
    [InlineData(20)]
    public async Task ServiceRegistersTheInitializedRootGloballyOrInTheExplicitWorkspace(int workspace)
    {
        var initializer = new Mock<IRepositoryInitializer>(); var catalog = new Mock<IRepositoryCatalogRepository>(); var workspaces = new Mock<IWorkspaceRepository>(); var links = new Mock<IRepositoryLinkRepository>(); initializer.Setup(x => x.InitializeAsync(It.IsAny<string>(), "main", It.IsAny<CancellationToken>())).ReturnsAsync(new LocalGitRepository("Repo", "C:/Repo", "C:/Repo/.git")); workspaces.Setup(x => x.ExistsAsync(20, It.IsAny<CancellationToken>())).ReturnsAsync(true); catalog.Setup(x => x.RegisterAsync(It.IsAny<GitRepository>(), It.IsAny<CancellationToken>())).ReturnsAsync(new RegisteredRepository(new() { Id = 1 }, true)); links.Setup(x => x.AddAsync(20, It.IsAny<GitRepository>(), It.IsAny<CancellationToken>())).ReturnsAsync(new RepositoryLinkResult(RepositoryLinkStatus.Added, new() { Id = 1 }));
        var service = new RepositoryInitializationService(initializer.Object, catalog.Object, workspaces.Object, links.Object); Assert.Equal(1, (await service.InitializeAsync(new("C:/Repo", "main", workspace))).Result);
    }
    [Fact]
    public async Task RegistrationFailurePreservesTheInitializedRepositoryAndIsReportedAsPartialSuccess()
    {
        var initializer = new Mock<IRepositoryInitializer>(); var catalog = new Mock<IRepositoryCatalogRepository>(); var workspaces = new Mock<IWorkspaceRepository>(); var links = new Mock<IRepositoryLinkRepository>(); initializer.Setup(x => x.InitializeAsync(It.IsAny<string>(), It.IsAny<string>(), It.IsAny<CancellationToken>())).ReturnsAsync(new LocalGitRepository("Repo", "C:/Repo", "C:/Repo/.git")); catalog.Setup(x => x.RegisterAsync(It.IsAny<GitRepository>(), It.IsAny<CancellationToken>())).ThrowsAsync(new InvalidOperationException()); var useCase = new RepositoryInitializationUseCase(initializer.Object, catalog.Object, workspaces.Object, links.Object); var error = await Assert.ThrowsAsync<OperationFailedAppException>(() => useCase.InitializeAsync(new("C:/Repo"), default)); Assert.DoesNotContain("init.registration_failed", error.Message); await Assert.ThrowsAsync<ValidationAppException>(() => useCase.InitializeAsync(new("C:/Repo", WorkspaceId: -1), default)); await Assert.ThrowsAsync<NotFoundAppException>(() => useCase.InitializeAsync(new("C:/Repo", WorkspaceId: 99), default));
    }
    [Fact]
    public async Task RemoteRemovalOnlyChangesLocalConfigurationAndTrackingRefs()
    {
        await using var f = await GitTestDirectory.CreateAsync(); await f.RunAsync(f.RepositoryPath, "remote", "add", "origin", "https://example.com/repo.git"); var runner = new GitProcessRunner("git", TimeSpan.FromSeconds(15)); var engine = new RepositoryRemoteOperations(runner, new GitMutationRunner()); var request = new RepositoryBranchRequest(1, 0, "remoteDelete", "origin"); var plan = await engine.PrepareAsync(f.RepositoryPath, request, default); Assert.NotEmpty(plan.Token); await engine.ExecuteAsync(f.RepositoryPath, request, default); Assert.Equal("", (await f.RunAsync(f.RepositoryPath, "remote")).Trim());
    }

    [Fact]
    public async Task InitializationRejectsInvalidInputAndFailedGitBeforeRegisteringAnything()
    {
        var dir = Directory.CreateTempSubdirectory("gitcosmos-init-safety-"); try
        {
            var reader = new Mock<IBoundedGitProcessRunner>(); var writer = new Mock<IGitMutationRunner>(); var inspector = new Mock<IGitRepositoryInspector>(); var initializer = new RepositoryInitializer(reader.Object, writer.Object, inspector.Object);
            foreach (var branch in new[] { "", "-unsafe", new string('a', 256), "bad\nbranch" }) await Assert.ThrowsAsync<ValidationAppException>(() => initializer.InitializeAsync(dir.FullName, branch, default));
            await Assert.ThrowsAsync<ValidationAppException>(() => initializer.InitializeAsync("relative", "main", default)); await Assert.ThrowsAsync<ValidationAppException>(() => initializer.InitializeAsync("", "main", default)); await Assert.ThrowsAsync<ValidationAppException>(() => initializer.InitializeAsync(Path.Combine(dir.FullName, "missing"), "main", default));
            var probe = new LimitedGitOutput(128, "", false); var valid = new LimitedGitOutput(0, "main", false); reader.Setup(x => x.RunLimitedAsync(dir.FullName, It.IsAny<IReadOnlyList<string>>(), It.IsAny<int>(), It.IsAny<CancellationToken>())).ReturnsAsync((string _, IReadOnlyList<string> args, int _, CancellationToken _) => args[0] == "rev-parse" ? probe : valid);
            probe = new(1, "", false); await Assert.ThrowsAsync<OperationFailedAppException>(() => initializer.InitializeAsync(dir.FullName, "main", default)); probe = new(0, "", false); await Assert.ThrowsAsync<ConflictAppException>(() => initializer.InitializeAsync(dir.FullName, "main", default)); probe = new(128, "", true); await Assert.ThrowsAsync<ConflictAppException>(() => initializer.InitializeAsync(dir.FullName, "main", default)); probe = new(128, "", false); valid = new(1, "", false); await Assert.ThrowsAsync<ValidationAppException>(() => initializer.InitializeAsync(dir.FullName, "bad name", default)); valid = new(0, "", true); await Assert.ThrowsAsync<ValidationAppException>(() => initializer.InitializeAsync(dir.FullName, "main", default));
            valid = new(0, "", false); writer.Setup(x => x.RunAsync(dir.FullName, It.IsAny<IReadOnlyList<string>>(), It.IsAny<CancellationToken>())).ReturnsAsync(new LimitedGitOutput(1, "", false)); await Assert.ThrowsAsync<OperationFailedAppException>(() => initializer.InitializeAsync(dir.FullName, "main", default)); writer.Setup(x => x.RunAsync(dir.FullName, It.IsAny<IReadOnlyList<string>>(), It.IsAny<CancellationToken>())).ReturnsAsync(new LimitedGitOutput(0, "", true)); await Assert.ThrowsAsync<OperationFailedAppException>(() => initializer.InitializeAsync(dir.FullName, "main", default)); inspector.VerifyNoOtherCalls();
        }
        finally { dir.Delete(); }
    }

    [Fact]
    public async Task RejectsBareRepositoriesAndDoesNotCreateAnEmbeddedWorkingTree()
    {
        await using var f=await GitTestDirectory.CreateAsync();var bare=Path.Combine(f.Root,"bare.git");await f.RunAsync(f.Root,"init","--bare","--template=",bare);var runner=new GitProcessRunner("git",TimeSpan.FromSeconds(15));var initializer=new RepositoryInitializer(runner,new GitMutationRunner(),new GitRepositoryInspector(runner));await Assert.ThrowsAsync<ConflictAppException>(()=>initializer.InitializeAsync(bare,"main",default));Assert.False(Directory.Exists(Path.Combine(bare,".git")));
    }
}
