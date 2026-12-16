using System.Security.Cryptography;
using GitCosmos.Application.Interfaces.Services;
using Microsoft.AspNetCore.Hosting.Server;
using Microsoft.AspNetCore.Hosting.Server.Features;
namespace GitCosmos.API.Runtime;
public sealed class LocalApplicationRuntime:IApplicationSessionHost
{
    private readonly string id=Guid.NewGuid().ToString("N"),token=Convert.ToHexString(RandomNumberGenerator.GetBytes(32));
    private IHostApplicationLifetime? lifetime;
    private IServer? server;
    private int requested;
    public string DataContext {get;set;}="";
    public string Url=>server?.Features.Get<IServerAddressesFeature>()?.Addresses.FirstOrDefault()??"";
    public void Attach(WebApplication app)
    {
        lifetime=app.Lifetime;
        // Read the bound address directly: ApplicationStarted callbacks may run in
        // reverse registration order, including the callback that opens the window.
        server=app.Services.GetRequiredService<IServer>();
    }
    public ApplicationSessionInfo Read()=>new(id,token,lifetime is not null&&!lifetime.ApplicationStopping.IsCancellationRequested&&Volatile.Read(ref requested)==0);
    public void RequestShutdown()=>Interlocked.Exchange(ref requested,1);
    public Task CompleteShutdownAsync(){if(Volatile.Read(ref requested)==1)lifetime?.StopApplication();return Task.CompletedTask;}
}
