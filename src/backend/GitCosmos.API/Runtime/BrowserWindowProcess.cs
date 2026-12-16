using System.ComponentModel;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;
using GitCosmos.Application.Common.Localization;
namespace GitCosmos.API.Runtime;
public sealed class BrowserWindowProcess: IAppWindowProcess
{
    private readonly Process process;
    private IntPtr window;
    private BrowserWindowProcess(Process process)=>this.process=process;
    public static IAppWindowProcess Start(ProcessStartInfo info)=>new BrowserWindowProcess(Process.Start(info)??throw new InvalidOperationException("The application browser could not be started."));
    public bool HasExited=>process.HasExited;
    public async Task WaitForCloseAsync(CancellationToken ct)
    {
        if(!OperatingSystem.IsWindows()){await process.WaitForExitAsync(ct);return;}
        var startup=Stopwatch.StartNew();
        try
        {
            while(true)
            {
            ct.ThrowIfCancellationRequested();
            if(process.HasExited)return;
            var captured=Volatile.Read(ref window);
            if(captured!=IntPtr.Zero){if(!Owned(captured))return;}
            else
            {
                var candidate=FindApplicationWindow();
                if(candidate!=IntPtr.Zero)Interlocked.CompareExchange(ref window,candidate,IntPtr.Zero);
                else if(startup.Elapsed>TimeSpan.FromSeconds(60))throw new InvalidOperationException(LocalizedText.Get("session.window_timeout"));
            }
            // Observe a native window, not a document heartbeat. A page reload keeps
            // this HWND and never shuts down the host.
            await Task.Delay(250,ct);
            }
        }
        catch(InvalidOperationException) when(process.HasExited){}
    }
    private bool Owned(IntPtr handle)=>IsWindow(handle)&&GetWindowThreadProcessId(handle,out var owner)!=0&&owner==(uint)process.Id;
    public static bool IsApplicationTitle(string title)=>title.Equals("GitCosmos",StringComparison.Ordinal)||title.StartsWith("GitCosmos - ",StringComparison.Ordinal)||title.StartsWith("GitCosmos — ",StringComparison.Ordinal)||title.StartsWith("GitCosmos – ",StringComparison.Ordinal);
    private IntPtr FindApplicationWindow()
    {
        var found=IntPtr.Zero;
        EnumWindows((handle,_)=>
        {
            if(!Owned(handle)||!IsWindowVisible(handle))return true;
            var title=new StringBuilder(256);GetWindowText(handle,title,title.Capacity);
            if(!IsApplicationTitle(title.ToString()))return true;
            found=handle;return false;
        },IntPtr.Zero);
        return found;
    }
    public void Activate()
    {
        if(!OperatingSystem.IsWindows())return;
        try
        {
            var captured=Volatile.Read(ref window);if(captured==IntPtr.Zero)captured=FindApplicationWindow();
            if(captured==IntPtr.Zero||!Owned(captured))return;
            ShowWindow(captured,9);SetForegroundWindow(captured);
        }
        catch(InvalidOperationException){}catch(Win32Exception){}
    }
    public void RequestClose()
    {
        try
        {
            if(process.HasExited)return;
            if(!OperatingSystem.IsWindows()){process.CloseMainWindow();return;}
            // Close only top-level windows of our dedicated browser process. This
            // also closes help windows it opened, without touching personal browsers.
            EnumWindows((handle,_)=>{if(Owned(handle)&&IsWindowVisible(handle))PostMessage(handle,0x0010,IntPtr.Zero,IntPtr.Zero);return true;},IntPtr.Zero);
        }
        catch(InvalidOperationException){}catch(Win32Exception){}
    }
    public void Dispose()=>process.Dispose();
    [DllImport("user32.dll")]
    [return:MarshalAs(UnmanagedType.Bool)]
    private static extern bool ShowWindow(IntPtr window,int command);
    [DllImport("user32.dll")]
    [return:MarshalAs(UnmanagedType.Bool)]
    private static extern bool SetForegroundWindow(IntPtr window);
    [DllImport("user32.dll")]
    [return:MarshalAs(UnmanagedType.Bool)]
    private static extern bool IsWindow(IntPtr window);
    [DllImport("user32.dll")]
    [return:MarshalAs(UnmanagedType.Bool)]
    private static extern bool IsWindowVisible(IntPtr window);
    [DllImport("user32.dll")]
    private static extern uint GetWindowThreadProcessId(IntPtr window,out uint processId);
    private delegate bool EnumWindowCallback(IntPtr window,IntPtr data);
    [DllImport("user32.dll")]
    [return:MarshalAs(UnmanagedType.Bool)]
    private static extern bool EnumWindows(EnumWindowCallback callback,IntPtr data);
    [DllImport("user32.dll",CharSet=CharSet.Unicode)]
    [return:MarshalAs(UnmanagedType.Bool)]
    private static extern bool PostMessage(IntPtr window,uint message,IntPtr wParam,IntPtr lParam);
    [DllImport("user32.dll",CharSet=CharSet.Unicode)]
    private static extern int GetWindowText(IntPtr window,StringBuilder text,int maximumCount);
}
