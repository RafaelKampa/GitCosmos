using System.Text.Json;
using GitCosmos.Application.Common;
using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.DTOs.Requests.Repository;
using GitCosmos.Application.DTOs.Responses.Repository;
using GitCosmos.Application.Interfaces.Git;
using GitCosmos.Application.Interfaces.Repositories;
using GitCosmos.Application.Interfaces.Services;
using GitCosmos.Application.Services;
using GitCosmos.API.Controllers;
using GitCosmos.Domain.Entities;
using GitCosmos.Domain.Interfaces.Repositories;
using GitCosmos.Infrastructure.Data;
using GitCosmos.Infrastructure.Git;
using GitCosmos.Infrastructure.Repositories;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Moq;
namespace GitCosmos.Application.Tests;

public class OperationHistoryTests
{
    private static OperationSnapshot Snapshot(string state = "running") => new(Guid.NewGuid(), 1, state, DateTimeOffset.UtcNow, null, 1,
        [new(1, 1, 2, "Repo", "fetch", "running", "Work", ""), new(2, 2, 2, "Other", "push", "queued", "Work", ""), new(3, 3, 2, "Done", "fetch", "success", "Work", "", DateTimeOffset.UtcNow, DateTimeOffset.UtcNow)]);
    [Fact]
    public async Task DurablyReadsMetadataPagesAndRecoversInterruptedWorkWithoutReplay()
    {
        await using var connection = new SqliteConnection("Data Source=:memory:"); await connection.OpenAsync();
        await using var db = new GitCosmosDbContext(new DbContextOptionsBuilder<GitCosmosDbContext>().UseSqlite(connection).Options); await db.Database.EnsureCreatedAsync();
        var repository = new OperationHistoryRepository(db); var snapshot = Snapshot();
        snapshot = snapshot with { Items = snapshot.Items.Select(item => item.State == "success" ? item with { Operation = "commit", ResultSha = new string('c', 40) } : item).ToArray() };
        Assert.Null(await repository.FindAsync(snapshot.Id, default));
        await repository.SaveAsync(snapshot with { Items = snapshot.Items.Select(item => item with { Diagnostic = "sensitive transient diagnostic" }).ToArray() }, "hash", default);
        Assert.DoesNotContain("sensitive transient", (await db.OperationHistory.SingleAsync()).Snapshot);
        await repository.SaveAsync(snapshot with { Revision = 3 }, "hash", default);
        await repository.SaveAsync(snapshot with { Revision = 2 }, "hash", default);
        Assert.Equal(3, (await repository.FindAsync(snapshot.Id, default))!.Value.Snapshot.Revision);
        await repository.RecoverAsync(default); var recovered = (await repository.FindAsync(snapshot.Id, default))!.Value;
        Assert.Equal("hash", recovered.Hash); Assert.Equal("interrupted", recovered.Snapshot.State); Assert.Equal(4, recovered.Snapshot.Revision);
        Assert.Equal(["uncertain", "cancelled", "success"], recovered.Snapshot.Items.Select(item => item.State));
        Assert.Equal(new string('c', 40), recovered.Snapshot.Items[2].ResultSha);
        Assert.Equal("interrupted", recovered.Snapshot.Items[0].Code); Assert.Equal("cancelled", recovered.Snapshot.Items[1].Code);
        Assert.NotNull(recovered.Snapshot.FinishedAt); Assert.Single(await repository.ListAsync(0, 20, default)); Assert.Empty(await repository.ListAsync(20, 20, default));
        await repository.RecoverAsync(default); Assert.Equal(4, (await repository.FindAsync(snapshot.Id, default))!.Value.Snapshot.Revision);
    }
    [Fact]
    public async Task RetentionKeepsActiveJobsAndBoundsTerminalMetadataByAgeAndCount()
    {
        await using var connection = new SqliteConnection("Data Source=:memory:"); await connection.OpenAsync();
        await using var db = new GitCosmosDbContext(new DbContextOptionsBuilder<GitCosmosDbContext>().UseSqlite(connection).Options); await db.Database.EnsureCreatedAsync();
        var repository = new OperationHistoryRepository(db); var active = Snapshot(); await repository.SaveAsync(active, "active", default);
        for (var index = 0; index < 502; index++)
        {
            var snapshot = Snapshot("done") with { CreatedAt = DateTimeOffset.UtcNow.AddMinutes(-index), FinishedAt = DateTimeOffset.UtcNow };
            db.OperationHistory.Add(new OperationHistory { Id = snapshot.Id, CreatedAt = snapshot.CreatedAt, FinishedAt = snapshot.FinishedAt, Snapshot = JsonSerializer.Serialize(snapshot), State = "done" });
        }
        var old = Snapshot("done") with { CreatedAt = DateTimeOffset.UtcNow.AddDays(-31), FinishedAt = DateTimeOffset.UtcNow.AddDays(-31) };
        db.OperationHistory.Add(new OperationHistory { Id = old.Id, CreatedAt = old.CreatedAt, FinishedAt = old.FinishedAt, Snapshot = JsonSerializer.Serialize(old), State = "done" }); await db.SaveChangesAsync();
        await repository.PruneAsync(default); Assert.Equal(501, await db.OperationHistory.CountAsync()); Assert.NotNull(await repository.FindAsync(active.Id, default)); Assert.Null(await repository.FindAsync(old.Id, default));
    }
    [Theory]
    [InlineData("summary", 3)] [InlineData("detailed", 4)]
    public async Task BenchmarkRunsOnlyBoundedLocalReadsAndNeverReturnsOutputOrPaths(string level, int count)
    {
        var runner = new Mock<IGitProcessRunner>();
        runner.Setup(x => x.RunAsync("private-directory", It.IsAny<IReadOnlyList<string>>(), It.IsAny<CancellationToken>())).ReturnsAsync(new GitCommandResult(0, "credential=secret"));
        var result = await new RepositoryBenchmarkRunner(runner.Object).MeasureAsync("private-directory", level, default);
        Assert.Equal(count, result.Length); Assert.All(result, item => Assert.True(item.Milliseconds >= 0)); Assert.DoesNotContain("secret", JsonSerializer.Serialize(result)); Assert.DoesNotContain("private", JsonSerializer.Serialize(result));
        runner.Verify(x => x.RunAsync("private-directory", It.Is<IReadOnlyList<string>>(args => args[0] == "status" || args[0] == "for-each-ref" || args[0] == "log"), It.IsAny<CancellationToken>()), Times.Exactly(3));
        runner.Setup(x => x.RunAsync(It.IsAny<string>(), It.Is<IReadOnlyList<string>>(args => args[0] == "log"), It.IsAny<CancellationToken>())).ReturnsAsync(new GitCommandResult(128, "no commits"));
        Assert.Equal("historyUnavailable", (await new RepositoryBenchmarkRunner(runner.Object).MeasureAsync("private-directory", level, default))[2].Name);
        runner.Setup(x => x.RunAsync(It.IsAny<string>(), It.Is<IReadOnlyList<string>>(args => args[0] == "status"), It.IsAny<CancellationToken>())).ReturnsAsync(new GitCommandResult(1, "secret"));
        await Assert.ThrowsAsync<OperationFailedAppException>(() => new RepositoryBenchmarkRunner(runner.Object).MeasureAsync("private-directory", level, default));
    }
    [Fact]
    public async Task ServiceAndControllerDelegateAndBenchmarkChecksWorkspaceMembership()
    {
        var queue = new Mock<IOperationQueue>(); var catalog = new Mock<IRepositoryCatalogRepository>(); var workspaces = new Mock<IWorkspaceRepository>(); var links = new Mock<IRepositoryLinkRepository>(); var benchmark = new Mock<IRepositoryBenchmarkRunner>(); var snapshot = Snapshot();
        queue.Setup(x => x.EnqueueAsync(It.IsAny<QueueOperationRequest>(), It.IsAny<CancellationToken>())).ReturnsAsync(snapshot);
        queue.Setup(x => x.GetAsync(snapshot.Id, It.IsAny<CancellationToken>())).ReturnsAsync(snapshot);
        queue.Setup(x => x.ListAsync(1, It.IsAny<CancellationToken>())).ReturnsAsync([snapshot]);
        queue.Setup(x => x.ControlAsync(It.IsAny<OperationControlRequest>(), It.IsAny<CancellationToken>())).ReturnsAsync(snapshot);
        catalog.Setup(x => x.FindAsync(1, It.IsAny<CancellationToken>())).ReturnsAsync(new GitRepository { Id = 1, LocalPath = "private-directory" });
        benchmark.Setup(x => x.MeasureAsync("private-directory", "summary", It.IsAny<CancellationToken>())).ReturnsAsync([new("status", 1)]);
        var service = new OperationService(queue.Object, catalog.Object, workspaces.Object, links.Object, benchmark.Object); var controller = new OperationsController(service);
        Assert.IsType<CustomResponse<OperationSnapshot>>(Assert.IsType<OkObjectResult>(await controller.Start(new(snapshot.Id, []), default)).Value);
        Assert.IsType<OkObjectResult>(await controller.Get(snapshot.Id, default)); Assert.IsType<OkObjectResult>(await controller.List()); Assert.IsType<OkObjectResult>(await controller.Control(new(snapshot.Id, "stop"), default));
        var result = Assert.IsType<CustomResponse<RepositoryBenchmark>>(Assert.IsType<OkObjectResult>(await controller.Benchmark(new(1), default)).Value); Assert.Equal(1, result.Result!.RepositoryId);
        await Assert.ThrowsAsync<ValidationAppException>(() => service.BenchmarkAsync(new(0), default)); await Assert.ThrowsAsync<ValidationAppException>(() => service.BenchmarkAsync(new(1, Level: "raw"), default));
        await Assert.ThrowsAsync<ValidationAppException>(() => service.BenchmarkAsync(new(1, -1), default)); await Assert.ThrowsAsync<NotFoundAppException>(() => service.BenchmarkAsync(new(2), default));
        await Assert.ThrowsAsync<NotFoundAppException>(() => service.BenchmarkAsync(new(1, 9), default));
        workspaces.Setup(x => x.ExistsAsync(9, It.IsAny<CancellationToken>())).ReturnsAsync(true); links.Setup(x => x.GetAllAsync(9, It.IsAny<CancellationToken>())).ReturnsAsync([]);
        await Assert.ThrowsAsync<NotFoundAppException>(() => service.BenchmarkAsync(new(1, 9), default));
        links.Setup(x => x.GetAllAsync(9, It.IsAny<CancellationToken>())).ReturnsAsync([new GitRepository { Id = 1, LocalPath = "private-directory" }]);
        Assert.Single((await service.BenchmarkAsync(new(1, 9), default)).Result!.Measurements);
    }
}
