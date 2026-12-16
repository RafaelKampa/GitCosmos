using GitCosmos.Application.Interfaces.Services;
using GitCosmos.Application.Services;
using Microsoft.Extensions.DependencyInjection;

namespace GitCosmos.Application;

public static class DependencyInjection
{
    public static IServiceCollection AddApplication(this IServiceCollection services) =>
        services.AddScoped<IApplicationSessionService, ApplicationSessionService>().AddScoped<IGitInstallationService, GitInstallationService>().AddScoped<IRepositoryStatisticsService, RepositoryStatisticsService>().AddScoped<IRepositoryAdvancedService, RepositoryAdvancedService>().AddScoped<IApplicationSettingsService, ApplicationSettingsService>().AddScoped<IOperationService, OperationService>()
        .AddScoped<IGitHubLoginService, GitHubLoginService>().AddScoped<IGitSshService, GitSshService>().AddScoped<IGitAccountService, GitAccountService>().AddScoped<IExecutionService, ExecutionService>().AddScoped<IRepositoryInitializationService, RepositoryInitializationService>().AddScoped<IGitProfileService, GitProfileService>().AddScoped<ISystemService, SystemService>()
            .AddScoped<IWorkspaceService, WorkspaceService>()
            .AddScoped<IWorkspaceRepositoryService, WorkspaceRepositoryService>()
            .AddScoped<ILocalFolderService, LocalFolderService>()
            .AddScoped<IRepositoryCloneService, RepositoryCloneService>()
            .AddScoped<IRepositoryImportService, RepositoryImportService>()
            .AddScoped<IWorkspaceDashboardService, WorkspaceDashboardService>()
            .AddScoped<IWorkspaceHistoryService, WorkspaceHistoryService>()
            .AddScoped<IRepositoryChangesService, RepositoryChangesService>()
            .AddScoped<IRepositoryHistoryService, RepositoryHistoryService>()
            .AddScoped<ICommitExplorerService, CommitExplorerService>()
            .AddScoped<IRepositoryConflictService, RepositoryConflictService>()
            .AddScoped<IRepositoryLinesService, RepositoryLinesService>()
            .AddScoped<ILocalFilesService, LocalFilesService>()
            .AddScoped<IRepositoryStashService, RepositoryStashService>()
            .AddScoped<IRepositoryConsoleService, RepositoryConsoleService>()
            .AddScoped<IRepositoryEditService, RepositoryEditService>()
            .AddScoped<IRepositoryBranchService, RepositoryBranchService>()
            .AddScoped<IRepositoryCatalogService, RepositoryCatalogService>()
            .AddScoped<IRepositoryWatchService, RepositoryWatchService>();
}
