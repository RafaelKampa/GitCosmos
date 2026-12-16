using System.Net;
using System.Net.Sockets;
using System.Net.Http.Json;
using GitCosmos.API.Controllers;
using GitCosmos.API.Middlewares;
using GitCosmos.API.Runtime;
using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.Common;
using GitCosmos.Application.Interfaces.Services;
using GitCosmos.Application.Services;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Hosting.Server;
using Microsoft.AspNetCore.Hosting.Server.Features;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.Features;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Server.Kestrel.Transport.Sockets;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Moq;
namespace GitCosmos.Application.Tests;

public class ApplicationSessionTests
{
    [Fact]
    public async Task ValidatesSessionAndOnlyStopsAfterCompletingTheResponse()
    {
        var info=new ApplicationSessionInfo("instance",new string('a',64),true);var host=new Mock<IApplicationSessionHost>();host.Setup(h=>h.Read()).Returns(info);host.Setup(h=>h.CompleteShutdownAsync()).Returns(Task.CompletedTask);
        var service=new ApplicationSessionService(host.Object);var context=new DefaultHttpContext();var feature=new Mock<IHttpResponseFeature>();var headers=new HeaderDictionary();feature.SetupGet(f=>f.Headers).Returns(headers);Func<object,Task>? complete=null;object? state=null;feature.Setup(f=>f.OnCompleted(It.IsAny<Func<object,Task>>(),It.IsAny<object>())).Callback((Func<object,Task> action,object value)=>{complete=action;state=value;});context.Features.Set(feature.Object);
        var controller=new ApplicationSessionController(service){ControllerContext=new ControllerContext{HttpContext=context}};
        Assert.IsType<OkObjectResult>(await controller.Get(default));Assert.Equal("no-store",headers["Cache-Control"].ToString());
        foreach(var request in new[]{new ShutdownApplicationRequest("wrong",info.Token),new(info.InstanceId,"bad"),new(info.InstanceId,new string('b',64)),new(info.InstanceId,null!)})await Assert.ThrowsAsync<AccessDeniedAppException>(()=>service.ShutdownAsync(request,default));
        host.Verify(h=>h.RequestShutdown(),Times.Never);
        Assert.IsType<OkObjectResult>(await controller.Shutdown(new(info.InstanceId,info.Token),default));host.Verify(h=>h.RequestShutdown(),Times.Once);host.Verify(h=>h.CompleteShutdownAsync(),Times.Never);await complete!(state!);host.Verify(h=>h.CompleteShutdownAsync(),Times.Once);
        host.Setup(h=>h.Read()).Returns(info with{CanShutdown=false});await Assert.ThrowsAsync<AccessDeniedAppException>(()=>service.ShutdownAsync(new(info.InstanceId,info.Token),default));
        await Assert.ThrowsAnyAsync<OperationCanceledException>(()=>service.GetAsync(new CancellationToken(true)));await Assert.ThrowsAnyAsync<OperationCanceledException>(()=>service.ShutdownAsync(new(info.InstanceId,info.Token),new CancellationToken(true)));
    }
    [Theory]
    [InlineData("/api/ApplicationSession/Get","127.0.0.1","127.0.0.1:5211",true)]
    [InlineData("/api/ApplicationSession/Shutdown","::1","localhost:5212",true)]
    [InlineData("/api/ApplicationSession/Get",null,"localhost:5210",false)]
    [InlineData("/api/ApplicationSession/Get","192.0.2.1","127.0.0.1:5210",false)]
    [InlineData("/api/ApplicationSession/Get","127.0.0.1","evil.example:5210",false)]
    [InlineData("/api/System/Get","192.0.2.1","example.com",true)]
    public async Task ControlEndpointsRequireLocalConnectionAndLiteralLocalHost(string path,string? ip,string host,bool allowed)
    {
        var context=new DefaultHttpContext();context.Request.Path=path;context.Request.Host=new HostString(host);context.Connection.RemoteIpAddress=ip is null?null:IPAddress.Parse(ip);var called=false;var middleware=new LocalSessionOriginMiddleware(_=>{called=true;return Task.CompletedTask;});
        if(allowed)await middleware.InvokeAsync(context);else await Assert.ThrowsAsync<AccessDeniedAppException>(()=>middleware.InvokeAsync(context));Assert.Equal(allowed,called);
        context.Request.Headers.Origin="https://evil.example";await Assert.ThrowsAsync<AccessDeniedAppException>(()=>new LocalOriginMiddleware(middleware.InvokeAsync).InvokeAsync(context));
    }
    [Fact]
    public void PortBindingSkipsOccupiedOrReservedPortsWithoutReleasingTheBoundSocket()
    {
        var visited=new List<int>();using var expected=new Socket(AddressFamily.InterNetwork,SocketType.Stream,ProtocolType.Tcp);
        var actual=LoopbackPorts.BindRange(5210,5213,endpoint=>{var ip=Assert.IsType<IPEndPoint>(endpoint);Assert.Equal(IPAddress.Loopback,ip.Address);visited.Add(ip.Port);if(ip.Port==5210)throw new SocketException((int)SocketError.AddressAlreadyInUse);if(ip.Port==5211)throw new SocketException((int)SocketError.AccessDenied);return expected;});Assert.Same(expected,actual);Assert.Equal(new[]{5210,5211,5212},visited);
        Assert.Throws<SocketException>(()=>LoopbackPorts.BindRange(5210,5211,_=>throw new SocketException((int)SocketError.AddressAlreadyInUse)));
        Assert.Throws<SocketException>(()=>LoopbackPorts.BindRange(5210,5212,_=>throw new SocketException((int)SocketError.NetworkDown)));
        Assert.Throws<InvalidOperationException>(()=>LoopbackPorts.Bind(new IPEndPoint(IPAddress.Any,5210)));Assert.Throws<InvalidOperationException>(()=>LoopbackPorts.Bind(new IPEndPoint(IPAddress.Loopback,6000)));Assert.Throws<InvalidOperationException>(()=>LoopbackPorts.Bind(new DnsEndPoint("localhost",5210)));
        Assert.Throws<ArgumentOutOfRangeException>(()=>LoopbackPorts.BindRange(0,5210,_=>expected));Assert.Throws<ArgumentOutOfRangeException>(()=>LoopbackPorts.BindRange(5210,65536,_=>expected));Assert.Throws<ArgumentOutOfRangeException>(()=>LoopbackPorts.BindRange(5210,5209,_=>expected));
    }
    [Fact]
    public async Task RuntimeReturnsAnEphemeralTokenAndHonorsGracefulStopping()
    {
        var runtime=new LocalApplicationRuntime();Assert.False(runtime.Read().CanShutdown);Assert.Equal(64,runtime.Read().Token.Length);Assert.Equal(runtime.Read(),runtime.Read());Assert.NotEqual(runtime.Read().InstanceId,new LocalApplicationRuntime().Read().InstanceId);
        var features=new FeatureCollection();features.Set<IServerAddressesFeature>(new ServerAddressesFeature());features.Get<IServerAddressesFeature>()!.Addresses.Add("http://127.0.0.1:5212");var server=new Mock<IServer>();server.SetupGet(s=>s.Features).Returns(features);
        // The generic host requires its own ApplicationLifetime implementation.
        // Observe the real stopping token instead of replacing this host service.
        var builder=WebApplication.CreateBuilder();builder.Services.AddSingleton(server.Object);await using var app=builder.Build();
        runtime.Attach(app);
        var otherRuntime=new LocalApplicationRuntime();otherRuntime.Attach(app);
        var stoppingNotifications=0;
        using var registration=app.Lifetime.ApplicationStopping.Register(()=>stoppingNotifications++);
        Assert.Equal("http://127.0.0.1:5212",runtime.Url);
        Assert.True(runtime.Read().CanShutdown);
        await runtime.CompleteShutdownAsync();
        Assert.False(app.Lifetime.ApplicationStopping.IsCancellationRequested);
        Assert.Equal(0,stoppingNotifications);
        runtime.RequestShutdown();
        Assert.False(runtime.Read().CanShutdown);
        Assert.True(otherRuntime.Read().CanShutdown);
        Assert.False(app.Lifetime.ApplicationStopping.IsCancellationRequested);
        await runtime.CompleteShutdownAsync();
        Assert.True(app.Lifetime.ApplicationStopping.IsCancellationRequested);
        Assert.Equal(1,stoppingNotifications);
        Assert.False(otherRuntime.Read().CanShutdown);
        await runtime.CompleteShutdownAsync();
        Assert.Equal(1,stoppingNotifications);
    }
    [Fact]
    public async Task KestrelPublishesTheActualFallbackAddressAndKeepsTheOtherListenerAlive()
    {
        using var occupied=LoopbackPorts.BindRange(32000,32100,SocketTransportOptions.CreateDefaultBoundListenSocket);occupied.Listen(1);var first=((IPEndPoint)occupied.LocalEndPoint!).Port;
        var builder=WebApplication.CreateBuilder();builder.WebHost.UseUrls("http://127.0.0.1:"+first);builder.WebHost.UseSockets(options=>options.CreateBoundListenSocket=_=>LoopbackPorts.BindRange(first,first+20,SocketTransportOptions.CreateDefaultBoundListenSocket));await using var app=builder.Build();var runtime=new LocalApplicationRuntime();runtime.Attach(app);app.MapGet("/ping",()=>"alive");
        await app.StartAsync();try{var actual=new Uri(runtime.Url);Assert.Equal("127.0.0.1",actual.Host);Assert.InRange(actual.Port,first+1,first+20);using var http=new HttpClient{Timeout=TimeSpan.FromSeconds(5)};Assert.Equal("alive",await http.GetStringAsync(runtime.Url+"/ping"));Assert.Equal(first,((IPEndPoint)occupied.LocalEndPoint!).Port);}finally{await app.StopAsync();}
    }
    [Fact]
    public async Task HttpShutdownAcknowledgementArrivesBeforeTheHostStops()
    {
        var runtime=new LocalApplicationRuntime();var builder=WebApplication.CreateBuilder();builder.WebHost.UseUrls("http://127.0.0.1:0");builder.Services.AddSingleton<IApplicationSessionHost>(runtime);builder.Services.AddScoped<IApplicationSessionService,ApplicationSessionService>();builder.Services.AddControllers().AddApplicationPart(typeof(ApplicationSessionController).Assembly);await using var app=builder.Build();runtime.Attach(app);app.UseMiddleware<LocalOriginMiddleware>();app.UseMiddleware<LocalSessionOriginMiddleware>();app.MapControllers();await app.StartAsync();
        var stopped=new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);using var registration=app.Lifetime.ApplicationStopping.Register(()=>stopped.TrySetResult());
        try{
            using var client=new HttpClient{BaseAddress=new Uri(runtime.Url),Timeout=TimeSpan.FromSeconds(5)};var info=await client.GetFromJsonAsync<CustomResponse<ApplicationSessionInfo>>("/api/ApplicationSession/Get");Assert.NotNull(info?.Result);
            using var response=await client.PostAsJsonAsync("/api/ApplicationSession/Shutdown",new ShutdownApplicationRequest(info.Result.InstanceId,info.Result.Token));response.EnsureSuccessStatusCode();Assert.True((await response.Content.ReadFromJsonAsync<CustomResponse<bool>>())!.Result);await stopped.Task.WaitAsync(TimeSpan.FromSeconds(5));Assert.True(app.Lifetime.ApplicationStopping.IsCancellationRequested);
        }finally{await app.StopAsync();}
    }
    [Theory]
    [InlineData("http://127.0.0.1:5210")]
    [InlineData("http://127.0.0.1:5309/")]
    public void LauncherUsesAppModeWithoutShellCommands(string url)
    {
        var info=AppWindowLauncher.Build(url,"C:/Browser/browser.exe");Assert.False(info.UseShellExecute);Assert.True(info.CreateNoWindow);Assert.Equal(new[]{"--app="+url,"--new-window"},info.ArgumentList);Assert.True(AppWindowLauncher.Build(url,null).UseShellExecute);Assert.All(AppWindowLauncher.Candidates(),path=>Assert.True(File.Exists(path)));
    }
    [Theory]
    [InlineData("https://example.com/")][InlineData("http://localhost:5210/")][InlineData("http://127.0.0.1:5210/?x")][InlineData("http://127.0.0.1:5210/#x")][InlineData("http://user@127.0.0.1:5210/")][InlineData("http://127.0.0.1:5209/")][InlineData("http://127.0.0.1:5310/")][InlineData("invalid")]
    public void LauncherRejectsForeignOrMalformedAddresses(string url)=>Assert.Throws<InvalidOperationException>(()=>AppWindowLauncher.Build(url,null));
}
