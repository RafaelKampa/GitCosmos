using GitCosmos.Application.Interfaces.Repositories;
using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.Common.Localization;

namespace GitCosmos.API.Middlewares;

public class ExecutionTrackingMiddleware(RequestDelegate next)
{
    public async Task InvokeAsync(HttpContext context, IExecutionRepository executions)
    {
        var header = context.Request.Headers["X-GitCosmos-Execution-ID"].ToString();
        if (!HttpMethods.IsPost(context.Request.Method) && !HttpMethods.IsPut(context.Request.Method) && !HttpMethods.IsDelete(context.Request.Method) || !Guid.TryParse(header, out var id) || id == Guid.Empty)
        { await next(context); return; }
        if (!executions.TryStart(id)) throw new ConflictAppException(LocalizedText.Get("execution.duplicate"));
        context.Response.Headers["X-GitCosmos-Execution-ID"] = id.ToString();
        try
        {
            await next(context);
            executions.Complete(id, context.RequestAborted.IsCancellationRequested ? "cancelled" : context.Response.StatusCode >= 400 ? "failed" : "completed");
        }
        catch (OperationCanceledException) { executions.Complete(id, "cancelled"); throw; }
        catch { executions.Complete(id, "failed"); throw; }
    }
}
