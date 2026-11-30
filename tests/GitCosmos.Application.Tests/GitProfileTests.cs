using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.DTOs.Requests.Profile;
using GitCosmos.Application.Interfaces.Git;
using GitCosmos.Application.Services;
using GitCosmos.Application.UseCases.Profiles;
using GitCosmos.Application.Validators.Profile;
using GitCosmos.Domain.Entities;
using GitCosmos.Domain.Interfaces.Repositories;
using Moq;
namespace GitCosmos.Application.Tests;

public class GitProfileTests
{
    private sealed class Fixture
    {
        public Mock<IGitProfileRepository> Profiles = new(); public Mock<IRepositoryCatalogRepository> Catalog = new(); public Mock<IWorkspaceRepository> Workspaces = new(); public Mock<IRepositoryLinkRepository> Links = new(); public Mock<IGitGlobalIdentity> Global = new();
        public Dictionary<int, GitProfile> Items = new() { [1] = new() { Id = 1, Name = "A", NameKey = "A", AuthorName = "Author A", AuthorEmail = "a@example.invalid" }, [2] = new() { Id = 2, Name = "B", NameKey = "B", AuthorName = "Author B", AuthorEmail = "b@example.invalid" }, [3] = new() { Id = 3, Name = "C", NameKey = "C", AuthorName = "Author C", AuthorEmail = "c@example.invalid" } };
        public Dictionary<(int, int), GitProfileBinding> Bindings = new() { [(1, 0)] = new() { GitRepositoryId = 1, GitProfileId = 1 }, [(0, 20)] = new() { WorkspaceId = 20, GitProfileId = 2 }, [(0, 21)] = new() { WorkspaceId = 21, GitProfileId = 3 } };
        public GitProfileUseCase UseCase;
        public Fixture()
        {
            Catalog.Setup(x => x.FindAsync(It.IsAny<int>(), It.IsAny<CancellationToken>())).ReturnsAsync((int id, CancellationToken _) => id == 1 ? new GitRepository { Id = 1, LocalPath = Path.GetTempPath() } : null);
            Workspaces.Setup(x => x.ExistsAsync(It.IsAny<int>(), It.IsAny<CancellationToken>())).ReturnsAsync((int id, CancellationToken _) => id is 20 or 21 or 22);
            Links.Setup(x => x.GetAllAsync(It.IsAny<int>(), It.IsAny<CancellationToken>())).ReturnsAsync((int id, CancellationToken _) => id == 22 ? [] : [new GitRepository { Id = 1 }]);
            Profiles.Setup(x => x.FindAsync(It.IsAny<int>(), It.IsAny<CancellationToken>())).ReturnsAsync((int id, CancellationToken _) => Items.GetValueOrDefault(id));
            Profiles.Setup(x => x.GetAllAsync(It.IsAny<CancellationToken>())).ReturnsAsync(() => Items.Values.ToArray());
            Profiles.Setup(x => x.GetBindingAsync(It.IsAny<int>(), It.IsAny<int>(), It.IsAny<CancellationToken>())).ReturnsAsync((int repo, int ws, CancellationToken _) => Bindings.GetValueOrDefault((repo, ws)));
            Profiles.Setup(x => x.SaveAsync(It.IsAny<GitProfile>(), It.IsAny<CancellationToken>())).ReturnsAsync((GitProfile p, CancellationToken _) => p);
            Global.Setup(x => x.ReadAsync(It.IsAny<CancellationToken>())).ReturnsAsync(("Global", "global@example.invalid")); Global.Setup(x => x.ReadRemoteUrlsAsync(It.IsAny<string>(), It.IsAny<CancellationToken>())).ReturnsAsync(Array.Empty<string>());
            UseCase = new(Profiles.Object, Catalog.Object, Workspaces.Object, Links.Object, Global.Object);
        }
        public SaveGitProfileRequest Request() => new(0, "New", "New Author", "new@example.invalid");
    }
    [Theory]
    [InlineData(0, 1)]
    [InlineData(20, 2)]
    [InlineData(21, 3)]
    public async Task WorkspaceProfileOverridesTheSameRepositoryAndIndividualOperationsUseItsOwnProfile(int workspace, int expected)
    {
        var f = new Fixture(); var result = await f.UseCase.ResolveAsync(new(1, workspace), null, default); Assert.Equal(expected, result.Id); Assert.Equal(f.Items[expected].AuthorEmail, result.AuthorEmail);
        var view = await f.UseCase.GetEffectiveAsync(new(1, workspace), default); Assert.Equal(workspace == 0 ? "repository" : "workspace", view.Result!.Source); Assert.Equal(expected, view.Result.ProfileId);
    }
    [Fact]
    public async Task ExplicitMachineWorkspaceDoesNotFallBackToTheRepositoryProfile()
    {
        var f = new Fixture(); f.Bindings[(0, 20)] = new() { WorkspaceId = 20, Mode = "machine" }; var p = await f.UseCase.ResolveAsync(new(1, 20), null, default); Assert.Null(p.Id); Assert.True(p.ForceGlobal); Assert.Equal("Global", p.AuthorName);
        var response = await f.UseCase.GetEffectiveAsync(new(1, 20), default); Assert.Equal("machine", response.Result!.Mode); Assert.Equal("workspace", response.Result.Source);
    }
    [Fact]
    public async Task InheritanceAndTemporaryAlternativesDoNotPersistOrChangeOtherWorkspaces()
    {
        var f = new Fixture(); f.Bindings.Remove((0, 20)); Assert.Equal(1, (await f.UseCase.ResolveAsync(new(1, 20), null, default)).Id);
        var alternative = await f.UseCase.ResolveAsync(new(1, 21), 2, default); Assert.Equal(2, alternative.Id); Assert.Equal(3, (await f.UseCase.ResolveAsync(new(1, 21), null, default)).Id);
        Assert.True((await f.UseCase.ResolveAsync(new(1, 21), 0, default)).ForceGlobal); f.Profiles.Verify(x => x.SetBindingAsync(It.IsAny<GitProfileBinding>(), It.IsAny<CancellationToken>()), Times.Never);
        f.Bindings.Clear(); var machine = await f.UseCase.ResolveAsync(new(), null, default); Assert.Null(machine.Id); Assert.Equal("", machine.Fingerprint); Assert.False(machine.ForceGlobal);
    }
    [Fact]
    public async Task ProfileRevisionAndContextArePartOfThePreparedIdentity()
    {
        var f = new Fixture(); var before = await f.UseCase.ResolveAsync(new(1, 20), null, default); f.Items[2].Revision = Guid.NewGuid().ToString("N"); Assert.NotEqual(before.Fingerprint, (await f.UseCase.ResolveAsync(new(1, 20), null, default)).Fingerprint);
        f.Items[2].Authentication = "https"; f.Items[2].Host = "example.com"; f.Items[2].Username = "account"; f.Global.Setup(x => x.ReadRemoteUrlsAsync(It.IsAny<string>(), It.IsAny<CancellationToken>())).ReturnsAsync(new[] { "https://old@example.com/repo.git" }); Assert.Single((await f.UseCase.ResolveAsync(new(1, 20), null, default)).RemoteUrls!);
    }
    [Theory]
    [InlineData(-1, 0)]
    [InlineData(1, -1)]
    public async Task RejectsInvalidScopeIds(int repo, int ws) { var f = new Fixture(); await Assert.ThrowsAsync<ValidationAppException>(() => f.UseCase.ResolveAsync(new(repo, ws), null, default)); }
    [Theory]
    [InlineData(99, 0)]
    [InlineData(1, 99)]
    [InlineData(1, 22)]
    public async Task RejectsUnknownOrUnlinkedScopes(int repo, int ws) { var f = new Fixture(); await Assert.ThrowsAsync<NotFoundAppException>(() => f.UseCase.ResolveAsync(new(repo, ws), null, default)); }
    [Fact] public async Task RejectsMissingProfilesInsteadOfSilentlyUsingAnotherIdentity() { var f = new Fixture(); await Assert.ThrowsAsync<NotFoundAppException>(() => f.UseCase.ResolveAsync(new(1, 20), 99, default)); f.Bindings[(0, 20)].GitProfileId = 99; await Assert.ThrowsAsync<NotFoundAppException>(() => f.UseCase.ResolveAsync(new(1, 20), null, default)); }
    [Theory]
    [InlineData("system")]
    [InlineData("https")]
    [InlineData("ssh")]
    public async Task SavesOnlyProfileMetadataWithNormalizedNamesAndNoSecrets(string authentication)
    {
        var f = new Fixture(); var temp = Path.GetTempFileName(); try { var request = f.Request() with { Name = " New ", Authentication = authentication, Host = "Example.COM", Username = "account", SshKeyPath = temp }; var result = await f.UseCase.SaveAsync(request, default); Assert.Equal("New", result.Result!.Name); Assert.Equal("NEW", f.Profiles.Invocations.Last(x => x.Method.Name == "SaveAsync").Arguments[0] is GitProfile profile ? profile.NameKey : ""); Assert.Equal(authentication, result.Result.Authentication); Assert.Equal(authentication == "ssh" ? temp : "", result.Result.SshKeyPath); Assert.Equal(authentication == "https" ? "account" : "", result.Result.Username); } finally { File.Delete(temp); }
    }
    [Fact]
    public async Task EditingAndDeletionRequireTheDisplayedRevisionAndUniqueName()
    {
        var f = new Fixture(); await Assert.ThrowsAsync<ConflictAppException>(() => f.UseCase.SaveAsync(f.Request() with { Name = "A" }, default)); await Assert.ThrowsAsync<NotFoundAppException>(() => f.UseCase.SaveAsync(f.Request() with { Id = 99 }, default));
        await Assert.ThrowsAsync<ConflictAppException>(() => f.UseCase.SaveAsync(f.Request() with { Id = 1, Revision = new string('b', 32) }, default)); var revision = f.Items[1].Revision; var response = await f.UseCase.SaveAsync(f.Request() with { Id = 1, Name = "A", Revision = revision }, default); Assert.NotEqual(revision, response.Result!.Revision);
        await Assert.ThrowsAsync<ConflictAppException>(() => f.UseCase.DeleteAsync(1, revision, default)); await Assert.ThrowsAsync<NotFoundAppException>(() => f.UseCase.DeleteAsync(99, "", default)); await f.UseCase.DeleteAsync(1, response.Result.Revision, default); f.Profiles.Verify(x => x.DeleteAsync(f.Items[1], It.IsAny<CancellationToken>()), Times.Once);
    }
    [Theory]
    [InlineData("inherit")]
    [InlineData("machine")]
    [InlineData("profile")]
    public async Task AssignsAProfileOrExplicitGlobalPolicyToOneScopeOnly(string mode)
    {
        var f = new Fixture(); await f.UseCase.BindAsync(new(0, 20, mode, mode == "profile" ? 2 : null), default); f.Profiles.Verify(x => x.SetBindingAsync(It.Is<GitProfileBinding>(b => b.WorkspaceId == 20 && b.GitRepositoryId == null && b.Mode == mode), It.IsAny<CancellationToken>()), Times.Once);
        await f.UseCase.BindAsync(new(1, 0, mode, mode == "profile" ? 1 : null), default); f.Profiles.Verify(x => x.SetBindingAsync(It.Is<GitProfileBinding>(b => b.GitRepositoryId == 1 && b.WorkspaceId == null), It.IsAny<CancellationToken>()), Times.Once);
    }
    [Theory]
    [InlineData(0, 0, "inherit", null)]
    [InlineData(1, 20, "profile", 1)]
    [InlineData(1, 0, "unknown", null)]
    [InlineData(1, 0, "profile", null)]
    [InlineData(1, 0, "profile", 99)]
    [InlineData(1, 0, "machine", 1)]
    public async Task RejectsAmbiguousOrInvalidBindings(int repo, int ws, string mode, int? id) { var f = new Fixture(); await Assert.ThrowsAsync<ValidationAppException>(() => f.UseCase.BindAsync(new(repo, ws, mode, id), default)); f.Profiles.Verify(x => x.SetBindingAsync(It.IsAny<GitProfileBinding>(), It.IsAny<CancellationToken>()), Times.Never); }
    [Theory]
    [InlineData("name")]
    [InlineData("email")]
    [InlineData("auth")]
    [InlineData("host")]
    [InlineData("username")]
    [InlineData("key")]
    [InlineData("revision")]
    public async Task ValidatesEveryAuthenticationFieldWithoutTouchingGit(string field)
    {
        var f = new Fixture(); var r = f.Request(); r = field switch { "name" => r with { Name = "" }, "email" => r with { AuthorEmail = "no-email" }, "auth" => r with { Authentication = "shell" }, "host" => r with { Authentication = "https", Host = "https://host", Username = "account" }, "username" => r with { Authentication = "https", Host = "example.com", Username = "user=secret" }, "key" => r with { Authentication = "ssh", SshKeyPath = "relative" }, _ => r with { Revision = "invalid" } };
        await Assert.ThrowsAsync<ValidationAppException>(() => f.UseCase.SaveAsync(r, default));
        await Assert.ThrowsAsync<ValidationAppException>(() => f.UseCase.SaveAsync(f.Request() with { Authentication = "ssh", SshKeyPath = Path.Combine(Path.GetTempPath(), Guid.NewGuid() + ".key") }, default));
    }
    [Fact]
    public async Task ServiceDelegatesToUseCaseAndExposesProfilesWithoutCredentials()
    {
        var f = new Fixture(); var service = new GitProfileService(f.Profiles.Object, f.Catalog.Object, f.Workspaces.Object, f.Links.Object, f.Global.Object); Assert.Equal(3, (await service.GetAllAsync()).Result!.Count); Assert.Equal(2, (await service.GetEffectiveAsync(new(1, 20))).Result!.ProfileId); Assert.Equal(2, (await service.ResolveAsync(new(1, 20), null)).Id); Assert.True((await service.BindAsync(new(1, 0, "inherit"))).Success); var p = await service.SaveAsync(f.Request()); Assert.Equal("New", p.Result!.Name); await service.DeleteAsync(1, f.Items[1].Revision);
    }

    [Fact]
    public async Task MissingPoliciesReportMachineAndNegativeAlternativesAreInvalid()
    {
        var f = new Fixture(); f.Bindings.Clear(); Assert.Equal("machine", (await f.UseCase.GetEffectiveAsync(new(1, 0), default)).Result!.Source); await Assert.ThrowsAsync<ValidationAppException>(() => f.UseCase.ResolveAsync(new(1, 0), -1, default));
        f.Bindings[(1, 0)] = new() { GitRepositoryId = 1, Mode = "machine" }; Assert.Equal("machine", (await f.UseCase.GetEffectiveAsync(new(1, 20), default)).Result!.Mode);
    }

}
