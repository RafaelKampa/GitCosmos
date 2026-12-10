using GitCosmos.Application.Interfaces.Services;
using GitCosmos.Domain.Interfaces.Repositories;
namespace GitCosmos.API.Services;

// Incremental local reads once per process start; no timer, fetch or Git mutation.
public sealed class WorkspaceHistoryWarmup(IServiceScopeFactory scopes, ILogger<WorkspaceHistoryWarmup> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        try
        {
            for (var page = 0; ; page++)
            {
                await using var scope = scopes.CreateAsyncScope();
                var workspaces = await scope.ServiceProvider.GetRequiredService<IWorkspaceRepository>().GetPageAsync(page, 50, stoppingToken);
                foreach (var workspace in workspaces.Items)
                {
                    stoppingToken.ThrowIfCancellationRequested();
                    try { await using var workspaceScope = scopes.CreateAsyncScope(); await workspaceScope.ServiceProvider.GetRequiredService<IWorkspaceHistoryService>().GetAsync(workspace.Id, stoppingToken); }
                    catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested) { throw; }
                    catch (Exception error) { logger.LogWarning("Workspace history indexing failed for {WorkspaceId}: {Type}", workspace.Id, error.GetType().Name); }
                }
                if (workspaces.Items.Count < 50) break;
            }
        }
        catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested) { }
        catch (Exception error) { logger.LogWarning("Workspace history startup indexing stopped: {Type}", error.GetType().Name); }
    }
}
