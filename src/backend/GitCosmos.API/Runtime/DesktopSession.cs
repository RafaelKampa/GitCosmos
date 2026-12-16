using System.Text.Json;
namespace GitCosmos.API.Runtime;

// Per-user desktop lifetime. Stop signals an unpredictable named event, never a PID
// or an arbitrary process using port 5210. No credential is written to this file.
public sealed class DesktopSession(string directory,string? mutexName=null,bool installationGuard=false):IDisposable
{
    private FileStream? lease;
    private Mutex? mutex;
    private Mutex? installMutex;
    private EventWaitHandle? stop;
    private EventWaitHandle? activate;
    private readonly ManualResetEvent disposed=new(false);
    private Task? watcher;
    private CancellationTokenRegistration started;
    private CancellationTokenRegistration stopping;
    private bool closed;
    private string eventName="";
    private readonly string instanceFile=Path.Combine(directory,"instance.json");
    public bool Acquire()
    {
        Directory.CreateDirectory(directory);
        if(OperatingSystem.IsWindows()){mutex=new Mutex(false,mutexName??"Local\\GitCosmos-Session-"+RuntimePaths.ContextKey(directory),out var created);if(!created){mutex.Dispose();mutex=null;return false;}}
        try{lease=new FileStream(Path.Combine(directory,"desktop.lock"),FileMode.OpenOrCreate,FileAccess.ReadWrite,FileShare.None);if(installationGuard&&OperatingSystem.IsWindows())installMutex=new Mutex(false,"Local\\GitCosmos.Desktop");return true;}
        catch(IOException){mutex?.Dispose();mutex=null;return false;}
    }
    public void Register(IHostApplicationLifetime lifetime,Action openBrowser,Func<string>? address=null)
    {
        if(!OperatingSystem.IsWindows())throw new PlatformNotSupportedException("Desktop mode requires Windows.");
        eventName="Local\\GitCosmos-"+Guid.NewGuid().ToString("N");stop=new EventWaitHandle(false,EventResetMode.AutoReset,eventName);
        var activationName="Local\\GitCosmos-"+Guid.NewGuid().ToString("N");activate=new EventWaitHandle(false,EventResetMode.AutoReset,activationName);
        started=lifetime.ApplicationStarted.Register(()=>{File.WriteAllText(instanceFile,JsonSerializer.Serialize(new Instance(eventName,activationName,address?.Invoke()??"")));openBrowser();});
        stopping=lifetime.ApplicationStopping.Register(()=>disposed.Set());
        watcher=Task.Run(()=>{while(true){var signal=WaitHandle.WaitAny([stop,disposed,activate]);if(signal==2){openBrowser();continue;}if(signal==0)lifetime.StopApplication();return;}});
    }
    public bool SignalStop()=>Signal(false);
    public async Task<bool> ActivateAsync(CancellationToken ct,int attempts=50)
    {
        ArgumentOutOfRangeException.ThrowIfLessThan(attempts,1);ArgumentOutOfRangeException.ThrowIfGreaterThan(attempts,50);
        for(var attempt=0;attempt<attempts;attempt++){ct.ThrowIfCancellationRequested();if(Signal(true))return true;if(attempt+1<attempts)await Task.Delay(100,ct);}return false;
    }
    private bool Signal(bool activation)
    {
        if(!OperatingSystem.IsWindows())return false;
        try
        {
            var file=new FileInfo(instanceFile);if(!file.Exists||file.Length>4096||file.Attributes.HasFlag(FileAttributes.ReparsePoint))return false;
            var instance=JsonSerializer.Deserialize<Instance>(File.ReadAllText(instanceFile));
            var name=activation?instance?.OpenEvent:instance?.Event;
            if(string.IsNullOrEmpty(name)||!name.StartsWith("Local\\GitCosmos-",StringComparison.Ordinal)||name.Length!=48||!Guid.TryParseExact(name[16..],"N",out _))return false;
            if(!EventWaitHandle.TryOpenExisting(name,out var handle))return false;
            using(handle){return handle.Set();}
        }
        catch(JsonException){return false;}catch(IOException){return false;}catch(UnauthorizedAccessException){return false;}
    }
    public void Dispose()
    {
        if(closed)return;closed=true;
        started.Dispose();stopping.Dispose();disposed.Set();watcher?.GetAwaiter().GetResult();
        // The owning process alone removes its instance file; duplicate launches cannot
        // remove another process's signal or release its lease.
        if(lease is not null){if(File.Exists(instanceFile))File.Delete(instanceFile);lease.Dispose();lease=null;}
        stop?.Dispose();
        activate?.Dispose();
        mutex?.Dispose();
        installMutex?.Dispose();
        disposed.Dispose();
    }
    public record Instance(string Event,string OpenEvent="",string Url="");
}
