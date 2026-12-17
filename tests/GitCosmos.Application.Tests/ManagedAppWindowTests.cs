using System.ComponentModel;
using System.Diagnostics;
using GitCosmos.API.Runtime;
using GitCosmos.Application.Common.Localization;
using Microsoft.Extensions.Hosting;
using Moq;
namespace GitCosmos.Application.Tests;

public class ManagedAppWindowTests
{
    private sealed class Window:IAppWindowProcess
    {
        private readonly TaskCompletionSource exit=new(TaskCreationOptions.RunContinuationsAsynchronously);
        public bool HasExited {get;set;}
        public int Activations,Closes,Disposals;
        public Exception? ActivationError;
        public void Activate(){if(ActivationError is not null)throw ActivationError;Activations++;}
        public void RequestClose()=>Closes++;
        public Task WaitForCloseAsync(CancellationToken ct)=>exit.Task.WaitAsync(ct);
        public void Dispose()=>Disposals++;
        public void Close(){HasExited=true;exit.TrySetResult();}
        public void CloseWindowOnly()=>exit.TrySetResult();
        public void Fail()=>exit.TrySetException(new InvalidOperationException("browser watcher failed"));
    }
    private sealed class Fixture:IDisposable
    {
        public readonly string Directory=Path.Combine(Path.GetTempPath(),"GitCosmos-Window-"+Guid.NewGuid());
        public readonly Window Process=new();
        public readonly CancellationTokenSource Stopping=new();
        public readonly Mock<IHostApplicationLifetime> Lifetime=new();
        public readonly TaskCompletionSource Stopped=new(TaskCreationOptions.RunContinuationsAsynchronously);
        public readonly List<ProcessStartInfo> Starts=[];
        public readonly List<Exception> Errors=[];
        public Fixture(){Lifetime.SetupGet(l=>l.ApplicationStopping).Returns(Stopping.Token);Lifetime.Setup(l=>l.StopApplication()).Callback(()=>{Stopping.Cancel();Stopped.TrySetResult();});}
        public ManagedAppWindow Create(Func<string?>? browser=null,Func<ProcessStartInfo,IAppWindowProcess>? start=null)=>new(Lifetime.Object,Directory,Errors.Add,browser??(()=>Path.Combine(Path.GetTempPath(),"msedge.exe")),start??(info=>{Starts.Add(info);return Process;}));
        public void Dispose(){Stopping.Dispose();if(System.IO.Directory.Exists(Directory))System.IO.Directory.Delete(Directory,true);}
    }
    [Fact]
    public async Task OneDedicatedBrowserIsReactivatedAndClosingItStopsTheServer()
    {
        using var fixture=new Fixture();await using(var managed=fixture.Create())
        {
            managed.Open("http://127.0.0.1:5212");managed.Open("http://127.0.0.1:5212");
            Assert.Single(fixture.Starts);Assert.Equal(1,fixture.Process.Activations);fixture.Lifetime.Verify(l=>l.StopApplication(),Times.Never);
            Assert.Contains("--user-data-dir="+Path.GetFullPath(fixture.Directory),fixture.Starts[0].ArgumentList);Assert.Contains("--disable-background-mode",fixture.Starts[0].ArgumentList);Assert.Contains("--no-first-run",fixture.Starts[0].ArgumentList);Assert.False(fixture.Starts[0].UseShellExecute);
            // A page refresh leaves the dedicated browser process alive, so it does
            // not notify the server. Actual window/process closure completes it.
            Assert.False(fixture.Stopped.Task.IsCompleted);fixture.Process.Close();await fixture.Stopped.Task.WaitAsync(TimeSpan.FromSeconds(5));fixture.Lifetime.Verify(l=>l.StopApplication(),Times.Once);Assert.Empty(fixture.Errors);
        }
        Assert.Equal(1,fixture.Process.Disposals);Assert.Equal(0,fixture.Process.Closes);
    }
    [Fact]
    public async Task ShutdownFromTheHeaderRequestsNormalCloseOfOnlyTheOwnedWindow()
    {
        using var fixture=new Fixture();var managed=fixture.Create();managed.Open("http://127.0.0.1:5210");fixture.Stopping.Cancel();await managed.DisposeAsync();Assert.True(fixture.Process.Closes>=1);Assert.Equal(1,fixture.Process.Disposals);Assert.Empty(fixture.Errors);fixture.Lifetime.Verify(l=>l.StopApplication(),Times.Never);
        managed.Open("http://127.0.0.1:5210");await managed.DisposeAsync();Assert.Single(fixture.Starts);Assert.Equal(1,fixture.Process.Disposals);
    }
    [Fact]
    public async Task ClosingTheNativeWindowStopsTheHostEvenIfTheBrowserProcessIsStillAlive()
    {
        using var fixture=new Fixture();await using var managed=fixture.Create();managed.Open("http://127.0.0.1:5210");fixture.Process.CloseWindowOnly();await fixture.Stopped.Task.WaitAsync(TimeSpan.FromSeconds(5));Assert.False(fixture.Process.HasExited);fixture.Lifetime.Verify(l=>l.StopApplication(),Times.Once);Assert.Equal(1,fixture.Process.Closes);Assert.Empty(fixture.Errors);
    }
    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task MissingBrowserOrLaunchFailureDoesNotLeaveAHeadlessServer(bool fails)
    {
        using var fixture=new Fixture();await using var managed=fixture.Create(()=>fails?Path.Combine(Path.GetTempPath(),"chrome.exe"):null,_=>throw new Win32Exception("cannot start"));managed.Open("http://127.0.0.1:5210");await fixture.Stopped.Task.WaitAsync(TimeSpan.FromSeconds(5));Assert.Single(fixture.Errors);fixture.Lifetime.Verify(l=>l.StopApplication(),Times.Once);Assert.Empty(fixture.Starts);managed.Open("http://127.0.0.1:5210");Assert.Single(fixture.Errors);
    }
    [Fact]
    public async Task WatcherFailureStopsTheHostWithoutKillingOrRetryingTheBrowser()
    {
        using var fixture=new Fixture();await using var managed=fixture.Create();managed.Open("http://127.0.0.1:5210");fixture.Process.Fail();await fixture.Stopped.Task.WaitAsync(TimeSpan.FromSeconds(5));Assert.Single(fixture.Errors);Assert.Single(fixture.Starts);Assert.Equal(1,fixture.Process.Closes);
    }
    [Fact]
    public async Task ReactivationAfterTheWindowExitedDoesNotCreateAnotherProcess()
    {
        using var fixture=new Fixture();await using var managed=fixture.Create();managed.Open("http://127.0.0.1:5210");fixture.Process.HasExited=true;managed.Open("http://127.0.0.1:5210");await fixture.Stopped.Task.WaitAsync(TimeSpan.FromSeconds(5));Assert.Single(fixture.Starts);Assert.Equal(0,fixture.Process.Activations);
    }
    [Fact]
    public async Task ReactivationErrorsAndStartupCancellationAreHandled()
    {
        using var fixture=new Fixture();await using(var managed=fixture.Create()){managed.Open("http://127.0.0.1:5210");fixture.Process.ActivationError=new InvalidOperationException("closed");managed.Open("http://127.0.0.1:5210");await fixture.Stopped.Task.WaitAsync(TimeSpan.FromSeconds(5));Assert.Single(fixture.Errors);}
        using var cancelled=new Fixture();cancelled.Stopping.Cancel();await using var inactive=cancelled.Create();inactive.Open("http://127.0.0.1:5210");Assert.Empty(cancelled.Starts);Assert.Empty(cancelled.Errors);
    }
    [Fact]
    public async Task DisposingWithoutOpeningDoesNotStartOrStopAnyProcess()
    {
        using var fixture=new Fixture();var managed=fixture.Create();await managed.DisposeAsync();await managed.DisposeAsync();Assert.Empty(fixture.Starts);fixture.Lifetime.Verify(l=>l.StopApplication(),Times.Never);
    }
    [Fact]
    public void ManagedArgumentsKeepThePersonalBrowserProfileUntouched()
    {
        var profile=Path.Combine(Path.GetTempPath(),"GitCosmos profile with spaces");var info=AppWindowLauncher.BuildManaged("http://127.0.0.1:5309",Path.Combine(Path.GetTempPath(),"chrome.exe"),profile);Assert.StartsWith("--app=http://127.0.0.1:5309/?build=",info.ArgumentList[0]);Assert.Contains("--user-data-dir="+profile,info.ArgumentList);Assert.Contains("--no-default-browser-check",info.ArgumentList);Assert.True(info.CreateNoWindow);
        Assert.Throws<InvalidOperationException>(()=>AppWindowLauncher.BuildManaged("http://127.0.0.1:5210","",profile));Assert.Throws<InvalidOperationException>(()=>AppWindowLauncher.BuildManaged("http://127.0.0.1:5210","relative.exe",profile));Assert.Throws<InvalidOperationException>(()=>AppWindowLauncher.BuildManaged("http://127.0.0.1:5210",Path.Combine(Path.GetTempPath(),"chrome.exe"),"relative"));
    }
    [Theory]
    [InlineData("pt-BR")][InlineData("en")][InlineData("es")]
    public void MissingBrowserAndLaunchErrorsAreLocalized(string language)
    {
        RequestLanguage.Current=language;Assert.NotEmpty(LocalizedText.Get("session.browser_required"));Assert.NotEmpty(LocalizedText.Get("session.window_failed"));
    }
    [Fact]
    public async Task ProcessAdapterTracksOnlyTheProcessItStarted()
    {
        if(!OperatingSystem.IsWindows())return;
        var info=new ProcessStartInfo(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.System),"cmd.exe")){UseShellExecute=false,CreateNoWindow=true};info.ArgumentList.Add("/c");info.ArgumentList.Add("exit");info.ArgumentList.Add("0");
        using var process=BrowserWindowProcess.Start(info);process.Activate();await process.WaitForCloseAsync(default).WaitAsync(TimeSpan.FromSeconds(5));Assert.True(process.HasExited);process.RequestClose();process.Activate();
        Assert.Throws<Win32Exception>(()=>BrowserWindowProcess.Start(new ProcessStartInfo(Path.Combine(Path.GetTempPath(),"GitCosmos-missing-"+Guid.NewGuid()+".exe")){UseShellExecute=false,CreateNoWindow=true}));
    }
}
