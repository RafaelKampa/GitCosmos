using GitCosmos.API.Controllers;
using GitCosmos.API.Middlewares;
using GitCosmos.Application.Common;
using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.Common.Localization;
using GitCosmos.Application.Interfaces.Repositories;
using GitCosmos.Application.Services;
using GitCosmos.Infrastructure.Repositories;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;

namespace GitCosmos.Application.Tests;

public class ExecutionTrackingTests
{
    [Fact]
    public void Receipts_AreIsolatedAndCannotStartTwice()
    {
        var repository = new ExecutionRepository(); var first = Guid.NewGuid(); var second = Guid.NewGuid();
        Assert.False(repository.TryStart(Guid.Empty)); Assert.True(repository.TryStart(first)); Assert.True(repository.TryStart(second));
        Assert.False(repository.TryStart(first)); Assert.Equal("running", repository.Find(first)!.State);
        repository.Complete(first, "completed"); Assert.Equal("completed", repository.Find(first)!.State); Assert.Equal("running", repository.Find(second)!.State);
        repository.Complete(first, "failed"); repository.Complete(Guid.NewGuid(), "cancelled");
        Assert.Equal("completed", repository.Find(first)!.State); Assert.Null(repository.Find(Guid.NewGuid()));
        Assert.Throws<ArgumentOutOfRangeException>(() => repository.Complete(second, "unknown"));
    }

    [Fact]
    public void Retention_NeverEvictsAnActiveExecution()
    {
        var repository = new ExecutionRepository(); var active = Guid.NewGuid(); var oldest = Guid.NewGuid();
        repository.TryStart(active); repository.TryStart(oldest); repository.Complete(oldest, "completed");
        for (var index = 0; index < 1024; index++) { var id = Guid.NewGuid(); repository.TryStart(id); repository.Complete(id, "failed"); }
        Assert.Null(repository.Find(oldest)); Assert.Equal("running", repository.Find(active)!.State);
    }

    [Fact]
    public void ConcurrentStarts_AllowExactlyOneExecution()
    {
        var repository = new ExecutionRepository(); var id = Guid.NewGuid(); var accepted = 0;
        Parallel.For(0, 20, _ => { if (repository.TryStart(id)) Interlocked.Increment(ref accepted); });
        Assert.Equal(1, accepted);
    }

    [Theory]
    [InlineData("GET", "valid")]
    [InlineData("POST", "invalid")]
    [InlineData("POST", "empty")]
    [InlineData("DELETE", "")]
    public async Task UntrackedRequests_AreUnchanged(string method, string header)
    {
        var id = Guid.NewGuid(); var repository = new ExecutionRepository(); var context = new DefaultHttpContext();
        context.Request.Method = method; context.Request.Headers["X-GitCosmos-Execution-ID"] = header == "valid" ? id.ToString() : header == "empty" ? Guid.Empty.ToString() : header;
        var calls = 0; var middleware = new ExecutionTrackingMiddleware(_ => { calls++; return Task.CompletedTask; });
        await middleware.InvokeAsync(context, repository); Assert.Equal(1, calls); Assert.Null(repository.Find(id));
    }

    [Theory]
    [InlineData("POST", 200, "completed")]
    [InlineData("PUT", 400, "failed")]
    [InlineData("DELETE", 500, "failed")]
    public async Task TracksTheEntireRequestAndRejectsDuplicateIds(string method, int status, string expected)
    {
        var id = Guid.NewGuid(); var repository = new ExecutionRepository(); var context = Context(id, method);
        var middleware = new ExecutionTrackingMiddleware(_ => { Assert.Equal("running", repository.Find(id)!.State); context.Response.StatusCode = status; return Task.CompletedTask; });
        await middleware.InvokeAsync(context, repository);
        Assert.Equal(expected, repository.Find(id)!.State); Assert.Equal(id.ToString(), context.Response.Headers["X-GitCosmos-Execution-ID"]);
        await Assert.ThrowsAsync<ConflictAppException>(() => middleware.InvokeAsync(Context(id, method), repository));
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task RecordsFailuresAndCancellationWithoutSwallowingExceptions(bool cancellation)
    {
        var id = Guid.NewGuid(); var repository = new ExecutionRepository();
        var middleware = new ExecutionTrackingMiddleware(_ => throw (cancellation ? new OperationCanceledException() : new InvalidOperationException("technical output")));
        await Assert.ThrowsAnyAsync<Exception>(() => middleware.InvokeAsync(Context(id, "POST"), repository));
        Assert.Equal(cancellation ? "cancelled" : "failed", repository.Find(id)!.State);
        Assert.DoesNotContain("technical output", repository.Find(id)!.ToString());
    }

    [Fact]
    public async Task CancelledRequest_IsTerminalOnlyAfterTheExecutorReturns()
    {
        var id = Guid.NewGuid(); var repository = new ExecutionRepository(); var context = Context(id, "POST");
        using var cancellation = new CancellationTokenSource(); context.RequestAborted = cancellation.Token;
        var gate = new TaskCompletionSource(); var middleware = new ExecutionTrackingMiddleware(async _ => await gate.Task);
        var pending = middleware.InvokeAsync(context, repository); cancellation.Cancel();
        Assert.Equal("running", repository.Find(id)!.State); gate.SetResult(); await pending; Assert.Equal("cancelled", repository.Find(id)!.State);
    }

    [Fact]
    public async Task ControllerServiceAndUseCase_ReturnUnknownWithoutInventingCompletion()
    {
        var repository = new ExecutionRepository(); var service = new ExecutionService(repository); var id = Guid.NewGuid();
        Assert.Null((await service.GetStatusAsync(id)).Result);
        repository.TryStart(id); var controller = new ExecutionController(service);
        var response = Assert.IsType<OkObjectResult>(await controller.GetStatus(id, CancellationToken.None));
        Assert.Equal("running", Assert.IsType<CustomResponse<ExecutionStatus?>>(response.Value).Result!.State);
        using var cancellation = new CancellationTokenSource(); cancellation.Cancel();
        await Assert.ThrowsAnyAsync<OperationCanceledException>(() => service.GetStatusAsync(id, cancellation.Token));
    }

    [Theory]
    [InlineData("pt-BR")]
    [InlineData("es")]
    [InlineData("en")]
    public void DuplicateExecution_IsLocalized(string language)
    {
        RequestLanguage.Current = language; var text = LocalizedText.Get("execution.duplicate"); Assert.NotEmpty(text); Assert.NotEqual("execution.duplicate", text);
    }

    private static DefaultHttpContext Context(Guid id, string method)
    {
        var context = new DefaultHttpContext(); context.Request.Method = method; context.Request.Headers["X-GitCosmos-Execution-ID"] = id.ToString(); return context;
    }
}
