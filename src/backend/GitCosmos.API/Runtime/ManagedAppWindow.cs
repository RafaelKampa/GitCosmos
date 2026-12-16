using System.Diagnostics;
using GitCosmos.Application.Common.Localization;
namespace GitCosmos.API.Runtime;

public interface IAppWindowProcess:IDisposable
{
    bool HasExited {get;}
    void Activate();
    void RequestClose();
    Task WaitForCloseAsync(CancellationToken ct);
}

// The browser is started with a dedicated profile. Its lifetime belongs to this
// application session, never to an existing personal Edge/Chrome process.
public sealed class ManagedAppWindow:IAsyncDisposable
{
    private readonly IHostApplicationLifetime lifetime;
    private readonly string profileDirectory;
    private readonly Func<string?> browser;
    private readonly Func<ProcessStartInfo,IAppWindowProcess> start;
    private readonly Action<Exception> report;
    private readonly Action<string> trace;
    private readonly CancellationTokenSource stopping=new();
    private readonly CancellationTokenRegistration registration;
    private readonly object gate=new();
    private IAppWindowProcess? process;
    private Task observer=Task.CompletedTask;
    private bool closed;
    private int stopRequested;

    public ManagedAppWindow(IHostApplicationLifetime lifetime,string profileDirectory,Action<Exception> report,Func<string?>? browser=null,Func<ProcessStartInfo,IAppWindowProcess>? start=null,Action<string>? trace=null)
    {
        this.lifetime=lifetime;this.profileDirectory=profileDirectory;this.report=report;
        this.trace=trace??(_=>{});
        this.browser=browser??(()=>AppWindowLauncher.Candidates().FirstOrDefault());
        this.start=start??BrowserWindowProcess.Start;
        registration=lifetime.ApplicationStopping.Register(Stop);
    }
    public void Open(string url)
    {
        lock(gate)
        {
            if(closed||stopping.IsCancellationRequested)return;
            try
            {
                if(process is not null){if(process.HasExited)lifetime.StopApplication();else{process.Activate();trace("window_activated");}return;}
                var selected=browser();if(selected is null)throw new InvalidOperationException(LocalizedText.Get("session.browser_required"));
                var info=AppWindowLauncher.BuildManaged(url,selected,profileDirectory);
                Directory.CreateDirectory(profileDirectory);
                process=start(info);trace("window_process_started");observer=Observe(process);
            }
            catch(Exception error){report(error);lifetime.StopApplication();}
        }
    }
    private async Task Observe(IAppWindowProcess owned)
    {
        try
        {
            await owned.WaitForCloseAsync(stopping.Token);
            if(!stopping.IsCancellationRequested){trace(owned.HasExited?"browser_process_exited":"application_window_closed");lifetime.StopApplication();}
        }
        catch(OperationCanceledException) when(stopping.IsCancellationRequested){}
        catch(Exception error){if(!stopping.IsCancellationRequested){report(error);lifetime.StopApplication();}}
    }
    private void Stop()
    {
        if(Interlocked.Exchange(ref stopRequested,1)==1)return;
        trace("server_stopping");
        stopping.Cancel();
        lock(gate){if(process is not null&&!process.HasExited)process.RequestClose();}
    }
    public async ValueTask DisposeAsync()
    {
        lock(gate){if(closed)return;closed=true;}
        registration.Dispose();Stop();await observer;process?.Dispose();stopping.Dispose();
    }
}
