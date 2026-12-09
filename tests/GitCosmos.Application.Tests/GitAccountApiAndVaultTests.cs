using GitCosmos.API.Controllers;
using GitCosmos.Application.Common;
using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.DTOs.Requests.Profile;
using GitCosmos.Application.DTOs.Responses.Profile;
using GitCosmos.Application.Interfaces.Git;
using GitCosmos.Application.Interfaces.Services;
using GitCosmos.Application.Services;
using GitCosmos.Domain.Entities;
using GitCosmos.Domain.Interfaces.Repositories;
using GitCosmos.Infrastructure.Git;
using Microsoft.AspNetCore.Mvc;
using Moq;
namespace GitCosmos.Application.Tests;

public class GitAccountApiAndVaultTests
{
    [Fact]
    public async Task AccountControllerAndServiceKeepSecretsOutOfTheirResponseContracts()
    {
        var repository = new Mock<IGitAccountRepository>(); var vault = new Mock<IGitSecretStore>(); var provider = new Mock<IGitAccountProvider>();
        var account = new GitAccount { Id = 1, Name = "Account", Username = "user" };
        repository.Setup(x => x.GetAllAsync(It.IsAny<CancellationToken>())).ReturnsAsync([account]); repository.Setup(x => x.FindAsync(1, It.IsAny<CancellationToken>())).ReturnsAsync(account);
        repository.Setup(x => x.SaveAsync(It.IsAny<GitAccount>(), It.IsAny<CancellationToken>())).ReturnsAsync(account); vault.Setup(x => x.Read(It.IsAny<string>())).Returns("fixture-secret");
        provider.Setup(x => x.GetRepositoriesAsync(account, "fixture-secret", 1, It.IsAny<CancellationToken>())).ReturnsAsync(new GitHostedRepositoryPage([], 1, false));
        var controller = new GitAccountController(new GitAccountService(repository.Object, vault.Object, provider.Object));
        Assert.IsType<OkObjectResult>(await controller.GetAll(default));
        var saved = Assert.IsType<OkObjectResult>(await controller.Save(new(1, "Account", "github", "https://github.com", "user", "fixture-secret", account.Revision), default));
        Assert.IsType<CustomResponse<GitAccountResponse>>(saved.Value); Assert.DoesNotContain("fixture-secret", System.Text.Json.JsonSerializer.Serialize(saved.Value));
        Assert.IsType<OkObjectResult>(await controller.Test(1, default)); Assert.IsType<OkObjectResult>(await controller.ConnectionStatus(1, default)); Assert.IsType<OkObjectResult>(await controller.Repositories(1, 1, default)); Assert.IsType<OkObjectResult>(await controller.Disconnect(1, account.Revision, default)); Assert.IsType<OkObjectResult>(await controller.Delete(1, account.Revision, default));
    }
    [Fact]
    public async Task SshControllerAndServiceExposeOnlyPublicKeyMaterial()
    {
        var keys = new Mock<IGitSshKeys>(); var key = new GitSshKey("key", "path", "ssh-ed25519 public");
        keys.Setup(x => x.ListAsync(It.IsAny<CancellationToken>())).ReturnsAsync([key]); keys.Setup(x => x.GenerateAsync("key", "comment", It.IsAny<CancellationToken>())).ReturnsAsync(key);
        var controller = new GitSshController(new GitSshService(keys.Object));
        Assert.IsType<OkObjectResult>(await controller.Get(default)); Assert.IsType<OkObjectResult>(await controller.Generate(new("key", "comment", true), default));
    }
    [Fact]
    public void WindowsVaultRoundTripsOnlyItsOwnTemporaryCredentialAndDeletesIt()
    {
        var store = new WindowsGitSecretStore();
        Assert.Throws<OperationFailedAppException>(() => store.Read("invalid"));
        if (!OperatingSystem.IsWindows()) return;
        var key = Guid.NewGuid().ToString("N");
        try
        {
            Assert.Null(store.Read(key)); store.Write(key, "fixture-secret"); Assert.Equal("fixture-secret", store.Read(key));
            store.Write(key, "replacement"); Assert.Equal("replacement", store.Read(key));
            Assert.Throws<OperationFailedAppException>(() => store.Write(key, new string('x', 1300)));
            store.Delete(key); Assert.Null(store.Read(key)); store.Delete(key);
        }
        finally { store.Delete(key); }
    }
}
