using System.ComponentModel;
using System.Diagnostics;
using System.Runtime.InteropServices;
namespace GitCosmos.API.Runtime;
public static class AppWindowLauncher
{
    public static IEnumerable<string> Candidates()
    {
        foreach(var root in new[]{Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86),Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles),Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData)})
            foreach(var browser in new[]{Path.Combine(root,"Microsoft","Edge","Application","msedge.exe"),Path.Combine(root,"Google","Chrome","Application","chrome.exe")})if(File.Exists(browser))yield return browser;
    }
    public static ProcessStartInfo Build(string url,string? browser)
    {
        if(!Uri.TryCreate(url,UriKind.Absolute,out var uri)||uri.Scheme!="http"||uri.Host!="127.0.0.1"||uri.Port<LoopbackPorts.First||uri.Port>LoopbackPorts.Last||uri.PathAndQuery!="/"||uri.Fragment.Length>0||uri.UserInfo.Length>0)throw new InvalidOperationException("Invalid local application address.");
        if(browser is null)return new(url){UseShellExecute=true};
        var info=new ProcessStartInfo(browser){UseShellExecute=false,CreateNoWindow=true};info.ArgumentList.Add("--app="+url);info.ArgumentList.Add("--new-window");return info;
    }
    public static ProcessStartInfo BuildManaged(string url,string browser,string profileDirectory,string? webRoot=null)
    {
        if(string.IsNullOrWhiteSpace(browser)||!Path.IsPathFullyQualified(browser))throw new InvalidOperationException("An installed browser is required.");
        if(!Path.IsPathFullyQualified(profileDirectory))throw new InvalidOperationException("The application browser profile must be absolute.");
        var info=Build(url,browser);
        // A build-specific navigation also bypasses HTML cached by older releases
        // which did not yet send no-store. Keep the browser profile and user data.
        var build=FrontendAssets.BuildId(webRoot??Path.Combine(AppContext.BaseDirectory,"wwwroot"));
        info.ArgumentList[0]="--app="+url.TrimEnd('/')+"/?build="+build;
        info.ArgumentList.Add("--user-data-dir="+Path.GetFullPath(profileDirectory));
        info.ArgumentList.Add("--no-first-run");
        info.ArgumentList.Add("--no-default-browser-check");
        info.ArgumentList.Add("--disable-background-mode");
        return info;
    }
    public static void ReportFailure(string message,bool desktop)
    {
        Console.Error.WriteLine(message);
        if(desktop&&OperatingSystem.IsWindows())MessageBox(IntPtr.Zero,message,"GitCosmos",0x10);
    }
    [DllImport("user32.dll",EntryPoint="MessageBoxW",CharSet=CharSet.Unicode)]
    private static extern int MessageBox(IntPtr window,string text,string caption,uint type);
}
