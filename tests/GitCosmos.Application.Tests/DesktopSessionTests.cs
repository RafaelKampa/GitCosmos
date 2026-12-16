using GitCosmos.API.Runtime;
using Microsoft.Extensions.Hosting;
using Moq;
using System.Text.Json;
namespace GitCosmos.Application.Tests;

public class DesktopSessionTests
{
    [Fact]
    public void KeepsUserDataOutsideTheInstallationAndRejectsRelativeOverrides()
    {
        var local=Path.GetTempPath();Assert.Equal(Path.Combine(local,"GitCosmos","Data"),RuntimePaths.DataDirectory(local));Assert.Equal(Path.GetFullPath(local),RuntimePaths.DataDirectory("unused",local));Assert.Equal(RuntimePaths.DataDirectory(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),Environment.GetEnvironmentVariable("GITCOSMOS_DATA_DIR")),RuntimePaths.UserDataDirectory);Assert.False(RuntimePaths.Packaged);
        Assert.Throws<InvalidOperationException>(()=>RuntimePaths.DataDirectory(local,"relative"));Assert.Equal(RuntimePaths.DataDirectory(local),RuntimePaths.DataDirectory(local," "));
        Assert.Equal(RuntimePaths.UserDataDirectory,RuntimePaths.SessionDirectory(Path.Combine(RuntimePaths.UserDataDirectory,"gitcosmos.db")));Assert.Contains(RuntimePaths.ContextKey(Path.Combine(local,"test.db")),RuntimePaths.SessionDirectory(Path.Combine(local,"test.db")));Assert.Equal(RuntimePaths.ContextKey(local),RuntimePaths.ContextKey(local.ToLowerInvariant()));
    }
    [Fact]
    public async Task OwnsOneSessionAndRequestsGracefulShutdownWithoutProcessTermination()
    {
        if(!OperatingSystem.IsWindows())return;
        var directory=Path.Combine(Path.GetTempPath(),"GitCosmos-Session-"+Guid.NewGuid());Directory.CreateDirectory(directory);
        try
        {
            var mutex="Local\\GitCosmos-Test-"+Guid.NewGuid();using var owner=new DesktopSession(directory,mutex);Assert.True(owner.Acquire());
            using(var duplicate=new DesktopSession(directory,mutex)){Assert.False(duplicate.Acquire());Assert.False(duplicate.SignalStop());}
            using var started=new CancellationTokenSource();using var stopping=new CancellationTokenSource();var lifetime=new Mock<IHostApplicationLifetime>();lifetime.SetupGet(l=>l.ApplicationStarted).Returns(started.Token);lifetime.SetupGet(l=>l.ApplicationStopping).Returns(stopping.Token);
            var stopped=new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);var reopened=new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);lifetime.Setup(l=>l.StopApplication()).Callback(()=>stopped.TrySetResult());var opened=0;owner.Register(lifetime.Object,()=>{if(Interlocked.Increment(ref opened)==2)reopened.TrySetResult();},()=>"http://127.0.0.1:5212");
            started.Cancel();Assert.Equal(1,opened);Assert.True(File.Exists(Path.Combine(directory,"instance.json")));
            using(var command=new DesktopSession(directory)){Assert.True(await command.ActivateAsync(default));}await reopened.Task.WaitAsync(TimeSpan.FromSeconds(5));Assert.Equal(2,opened);Assert.Equal("http://127.0.0.1:5212",JsonSerializer.Deserialize<DesktopSession.Instance>(File.ReadAllText(Path.Combine(directory,"instance.json")))!.Url);
            using(var command=new DesktopSession(directory)){Assert.True(command.SignalStop());}
            await stopped.Task.WaitAsync(TimeSpan.FromSeconds(3));lifetime.Verify(l=>l.StopApplication(),Times.Once);owner.Dispose();owner.Dispose();Assert.False(File.Exists(Path.Combine(directory,"instance.json")));
            using(var lockedFile=new FileStream(Path.Combine(directory,"desktop.lock"),FileMode.OpenOrCreate,FileAccess.ReadWrite,FileShare.None)){using var blocked=new DesktopSession(directory,mutex);Assert.False(blocked.Acquire());}
            using var next=new DesktopSession(directory,mutex);Assert.True(next.Acquire());
        }
        finally{Directory.Delete(directory,true);}
    }
    [Theory]
    [InlineData("null")]
    [InlineData("{}")]
    [InlineData("invalid json")]
    [InlineData("{\"Event\":\"wrong\"}")]
    [InlineData("{\"Event\":\"Local\\\\GitCosmos-zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz\"}")]
    [InlineData("{\"Event\":\"Local\\\\GitCosmos-short\"}")]
    public void IgnoresMalformedOrStaleSessionMetadata(string json)
    {
        var directory=Path.Combine(Path.GetTempPath(),"GitCosmos-Signal-"+Guid.NewGuid());Directory.CreateDirectory(directory);try{using var session=new DesktopSession(directory);var file=Path.Combine(directory,"instance.json");File.WriteAllText(file,json);Assert.False(session.SignalStop());File.WriteAllText(file,new string('x',4097));Assert.False(session.SignalStop());File.WriteAllText(file,JsonSerializer.Serialize(new DesktopSession.Instance("Local\\GitCosmos-"+Guid.NewGuid().ToString("N"))));Assert.False(session.SignalStop());}finally{Directory.Delete(directory,true);}
    }
    [Fact]
    public void ReleasesWatcherWhenStartupIsCancelledBeforeApplicationStarted()
    {
        if(!OperatingSystem.IsWindows())return;
        var directory=Path.Combine(Path.GetTempPath(),"GitCosmos-Cancel-"+Guid.NewGuid());Directory.CreateDirectory(directory);try{using var session=new DesktopSession(directory);using var started=new CancellationTokenSource();using var stopping=new CancellationTokenSource();var lifetime=new Mock<IHostApplicationLifetime>();lifetime.SetupGet(l=>l.ApplicationStarted).Returns(started.Token);lifetime.SetupGet(l=>l.ApplicationStopping).Returns(stopping.Token);session.Register(lifetime.Object,()=>throw new Exception("Must not launch"));stopping.Cancel();session.Dispose();started.Cancel();lifetime.Verify(l=>l.StopApplication(),Times.Never);}finally{Directory.Delete(directory,true);}
    }
    [Fact]
    public async Task IgnoresStaleActivationAndKeepsDistinctDataContextsIndependent()
    {
        var root=Path.Combine(Path.GetTempPath(),"GitCosmos-Contexts-"+Guid.NewGuid());var first=Path.Combine(root,"one");var second=Path.Combine(root,"two");Directory.CreateDirectory(first);Directory.CreateDirectory(second);
        try{
            using var a=new DesktopSession(first,installationGuard:true);using var b=new DesktopSession(second,installationGuard:true);Assert.True(a.Acquire());Assert.True(b.Acquire());using var duplicate=new DesktopSession(first);Assert.False(duplicate.Acquire());
            Assert.False(await duplicate.ActivateAsync(default,2));await Assert.ThrowsAnyAsync<OperationCanceledException>(()=>duplicate.ActivateAsync(new CancellationToken(true)));await Assert.ThrowsAsync<ArgumentOutOfRangeException>(()=>duplicate.ActivateAsync(default,0));await Assert.ThrowsAsync<ArgumentOutOfRangeException>(()=>duplicate.ActivateAsync(default,51));
        }finally{Directory.Delete(root,true);}
    }
}
