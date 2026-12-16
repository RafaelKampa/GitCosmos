using System.Net;
using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.Common.Localization;
namespace GitCosmos.API.Middlewares;
public sealed class LocalSessionOriginMiddleware(RequestDelegate next)
{
    public Task InvokeAsync(HttpContext context)
    {
        if(context.Request.Path.StartsWithSegments("/api/ApplicationSession")&&
            (context.Connection.RemoteIpAddress is not {} remote||!IPAddress.IsLoopback(remote)||context.Request.Host.Host is not ("127.0.0.1" or "localhost")))throw new AccessDeniedAppException(LocalizedText.Get("session.invalid"));
        return next(context);
    }
}
