using GitCosmos.API;
using GitCosmos.API.Runtime;
using GitCosmos.Application.Common.Localization;

internal static class Program
{
    public static async Task Main(string[] args)
    {
        RequestLanguage.Current=System.Globalization.CultureInfo.CurrentUICulture.Name;
        var desktop=RuntimePaths.Packaged||args.Contains("--desktop");var runtime=new LocalApplicationRuntime();
        var options=args.Where(arg=>arg is not ("--desktop" or "--stop")).ToArray();
        await using var app=ApiHost.Build(desktop?[..options,"--GitCosmos:Desktop=true"]:options,runtime);
        var directory=RuntimePaths.SessionDirectory(runtime.DataContext);
        using var session=new DesktopSession(directory,installationGuard:desktop);
        if(args.Contains("--stop")){Console.WriteLine(session.SignalStop()?"GitCosmos: shutdown requested.":"GitCosmos: no running instance found.");return;}
        if(!session.Acquire())
        {
            if(!await session.ActivateAsync(CancellationToken.None)){AppWindowLauncher.ReportFailure(LocalizedText.Get("session.unreachable"),desktop);Environment.ExitCode=1;}
            return;
        }
        var diagnostics=new SessionDiagnostics(directory);
        await using var window=new ManagedAppWindow(app.Lifetime,Path.Combine(directory,"Browser"),error=>{diagnostics.Record("window_failed");Environment.ExitCode=1;AppWindowLauncher.ReportFailure(LocalizedText.Get("session.window_failed")+Environment.NewLine+error.Message,desktop);},trace:diagnostics.Record);
        using var http=new HttpClient(new SocketsHttpHandler{UseProxy=false,AllowAutoRedirect=false,UseCookies=false}){Timeout=TimeSpan.FromSeconds(2),MaxResponseContentBufferSize=8192};
        var startup=new ReadyApplicationWindow(new LocalBackendReadiness(http),window.Open,()=>runtime.Url,()=>runtime.Read().InstanceId);
        session.Register(app.Lifetime,startup.Activate,()=>runtime.Url);
        try
        {
            diagnostics.Record("server_starting");
            await app.StartAsync();
            diagnostics.Record("server_started");
            await startup.StartAsync(app.Lifetime.ApplicationStopping);
            diagnostics.Record("startup_ready");
            Console.WriteLine("GitCosmos: "+runtime.Url);
            await app.WaitForShutdownAsync();
        }
        catch(OperationCanceledException) when(app.Lifetime.ApplicationStopping.IsCancellationRequested){await app.StopAsync();}
        catch(Exception error)
        {
            diagnostics.Record("startup_failed");
            await app.StopAsync();
            await File.WriteAllTextAsync(Path.Combine(directory,"startup-error.log"),DateTimeOffset.UtcNow+" "+error.GetType().Name+Environment.NewLine+"Readiness: "+(error.Data["Readiness"]??"not_reached")+Environment.NewLine+"GitCosmos could not start. Check local ports 5210–5309 and folder permissions.");
            AppWindowLauncher.ReportFailure(LocalizedText.Get("session.start_failed")+Environment.NewLine+error.Message,desktop);
            Environment.ExitCode=1;
        }
    }
}
