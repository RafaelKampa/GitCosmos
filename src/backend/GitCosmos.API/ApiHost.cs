using GitCosmos.API.Extensions;
using GitCosmos.API.Middlewares;
using GitCosmos.Application;
using GitCosmos.Infrastructure;
using Microsoft.AspNetCore.Mvc;
using Scalar.AspNetCore;

namespace GitCosmos.API;

public static class ApiHost
{
    public static WebApplication Build(string[] args,Runtime.LocalApplicationRuntime? runtime=null)
    {
        var builder = WebApplication.CreateBuilder(new WebApplicationOptions {Args=args,ContentRootPath=Runtime.RuntimePaths.Packaged?AppContext.BaseDirectory:null});
        builder.WebHost.UseUrls("http://127.0.0.1:5210");
        builder.WebHost.UseSockets(options=>options.CreateBoundListenSocket=Runtime.LoopbackPorts.Bind);
        var session=runtime??new Runtime.LocalApplicationRuntime();
        builder.Services.AddSingleton<GitCosmos.Application.Interfaces.Services.IApplicationSessionHost>(session);
        builder.Services.AddScoped<Filters.GitProfileOperationFilter>();
        builder.Services.AddControllers(options=>options.Filters.AddService<Filters.GitProfileOperationFilter>()).AddApplicationPart(typeof(ApiHost).Assembly);
        builder.Services.Configure<ApiBehaviorOptions>(options => options.InvalidModelStateResponseFactory = ApiConfiguration.InvalidModelState);
        builder.Services.AddOpenApi();
        builder.Services.AddSignalR();
        builder.Services.AddSingleton<Services.OperationQueue>();
        builder.Services.AddSingleton<GitCosmos.Application.Interfaces.Services.IOperationQueue>(provider => provider.GetRequiredService<Services.OperationQueue>());
        builder.Services.AddHostedService<Services.DatabaseMigrationService>();
        builder.Services.AddHostedService<Services.GitInstallationWarmup>();
        builder.Services.AddHostedService<Services.WorkspaceHistoryWarmup>();
        builder.Services.AddHostedService(provider => provider.GetRequiredService<Services.OperationQueue>());
        builder.Services.AddApplication();
        var connection=builder.Configuration.GetConnectionString("GitCosmos") ?? "Data Source=gitcosmos.db";
        if(Runtime.RuntimePaths.Packaged||builder.Configuration.GetValue<bool>("GitCosmos:Desktop")||!string.IsNullOrWhiteSpace(Environment.GetEnvironmentVariable("GITCOSMOS_DATA_DIR")))
        {
            var data=Runtime.RuntimePaths.UserDataDirectory;Directory.CreateDirectory(data);
            connection=new Microsoft.Data.Sqlite.SqliteConnectionStringBuilder {DataSource=Path.Combine(data,"gitcosmos.db")}.ToString();
        }
        builder.Services.AddInfrastructure(connection);
        if(runtime is not null)runtime.DataContext=Path.GetFullPath(new Microsoft.Data.Sqlite.SqliteConnectionStringBuilder(connection).DataSource);
        var app = builder.Build();
        session.Attach(app);
        app.UseMiddleware<RequestLanguageMiddleware>();
        app.UseMiddleware<RequestLoggingMiddleware>();
        app.UseMiddleware<ExceptionHandlingMiddleware>();
        app.UseMiddleware<LocalOriginMiddleware>();
        app.UseMiddleware<LocalSessionOriginMiddleware>();
        app.UseMiddleware<ExecutionTrackingMiddleware>();
        app.UseDefaultFiles();
        app.UseStaticFiles(Runtime.FrontendAssets.Options());
        app.MapOpenApi();
        app.MapScalarApiReference();
        app.MapControllers();
        app.MapHub<Hubs.OperationsHub>("/hubs/operations");
        app.MapFallbackToFile("index.html",Runtime.FrontendAssets.Options());
        return app;
    }
}
