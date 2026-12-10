using GitCosmos.API.Services;
using GitCosmos.Application.Common;
using GitCosmos.Application.Interfaces.Repositories;
using GitCosmos.Application.Interfaces.Services;
using GitCosmos.Domain.Entities;
using GitCosmos.Domain.Interfaces.Repositories;
using GitCosmos.Domain.ReadModels;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;
using Moq;
namespace GitCosmos.Application.Tests;

public class WorkspaceHistoryWarmupTests
{
    [Fact]
    public async Task StartsAtPageZeroAndUsesANewScopeForEachWorkspaceWithoutTimersOrGitMutations()
    {
        var catalog = new Mock<IWorkspaceRepository>(); var history = new Mock<IWorkspaceHistoryService>();
        catalog.Setup(x => x.GetPageAsync(0, 50, It.IsAny<CancellationToken>())).ReturnsAsync(new WorkspacePage(Enumerable.Range(1, 50).Select(id => new Workspace { Id = id }).ToList(), 51));
        catalog.Setup(x => x.GetPageAsync(1, 50, It.IsAny<CancellationToken>())).ReturnsAsync(new WorkspacePage([new() { Id = 51 }], 51));
        history.Setup(x => x.GetAsync(It.IsAny<int>(), It.IsAny<CancellationToken>(), null)).ReturnsAsync(CustomResponse<WorkspaceHistoryBatches>.Ok(new([])));
        history.Setup(x => x.GetAsync(2, It.IsAny<CancellationToken>(), null)).ThrowsAsync(new IOException("inaccessible repository"));
        await using var provider = new ServiceCollection().AddSingleton(catalog.Object).AddSingleton(history.Object).BuildServiceProvider();
        using var warmup = new WorkspaceHistoryWarmup(provider.GetRequiredService<IServiceScopeFactory>(), NullLogger<WorkspaceHistoryWarmup>.Instance);
        await warmup.StartAsync(default); await warmup.ExecuteTask!.WaitAsync(TimeSpan.FromSeconds(5)); await warmup.StopAsync(default);
        history.Verify(x => x.GetAsync(It.IsAny<int>(), It.IsAny<CancellationToken>(), null), Times.Exactly(51));
        catalog.Verify(x => x.GetPageAsync(0, 50, It.IsAny<CancellationToken>()), Times.Once);
    }
    [Fact]
    public async Task DatabaseListingFailureDoesNotStopTheApiOrRetryAutomatically()
    {
        var catalog = new Mock<IWorkspaceRepository>(); catalog.Setup(x => x.GetPageAsync(0, 50, It.IsAny<CancellationToken>())).ThrowsAsync(new IOException("database temporarily unavailable"));
        await using var provider = new ServiceCollection().AddSingleton(catalog.Object).BuildServiceProvider();
        using var warmup = new WorkspaceHistoryWarmup(provider.GetRequiredService<IServiceScopeFactory>(), NullLogger<WorkspaceHistoryWarmup>.Instance);
        await warmup.StartAsync(default); await warmup.ExecuteTask!.WaitAsync(TimeSpan.FromSeconds(5));
        catalog.Verify(x => x.GetPageAsync(0, 50, It.IsAny<CancellationToken>()), Times.Once);
    }
    [Theory]
    [InlineData(false)] [InlineData(true)]
    public async Task ShutdownCancelsEitherTheCatalogReadOrAWorkspaceIndex(bool workspaceRead)
    {
        var catalog = new Mock<IWorkspaceRepository>(); var history = new Mock<IWorkspaceHistoryService>(); var started = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        if (workspaceRead)
        {
            catalog.Setup(x => x.GetPageAsync(0, 50, It.IsAny<CancellationToken>())).ReturnsAsync(new WorkspacePage([new() { Id = 1 }], 1));
            history.Setup(x => x.GetAsync(1, It.IsAny<CancellationToken>(), null)).Returns(async (int _, CancellationToken ct, IReadOnlyList<WorkspaceBatchIdentity>? _) => { started.SetResult(); await Task.Delay(Timeout.Infinite, ct); return CustomResponse<WorkspaceHistoryBatches>.Ok(new([])); });
        }
        else catalog.Setup(x => x.GetPageAsync(0, 50, It.IsAny<CancellationToken>())).Returns(async (int _, int _, CancellationToken ct) => { started.SetResult(); await Task.Delay(Timeout.Infinite, ct); return new WorkspacePage([], 0); });
        await using var provider = new ServiceCollection().AddSingleton(catalog.Object).AddSingleton(history.Object).BuildServiceProvider();
        using var warmup = new WorkspaceHistoryWarmup(provider.GetRequiredService<IServiceScopeFactory>(), NullLogger<WorkspaceHistoryWarmup>.Instance);
        await warmup.StartAsync(default); await started.Task.WaitAsync(TimeSpan.FromSeconds(5)); await warmup.StopAsync(default); await warmup.ExecuteTask!.WaitAsync(TimeSpan.FromSeconds(5));
    }
}
