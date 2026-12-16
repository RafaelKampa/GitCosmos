using GitCosmos.Application.Interfaces.Repositories;
namespace GitCosmos.API.Services;
public class GitInstallationWarmup(IServiceScopeFactory scopes):IHostedService
{
    public async Task StartAsync(CancellationToken ct){await using var scope=scopes.CreateAsyncScope();await scope.ServiceProvider.GetRequiredService<IGitInstallationRepository>().GetAsync(ct);}
    public Task StopAsync(CancellationToken ct)=>Task.CompletedTask;
}
