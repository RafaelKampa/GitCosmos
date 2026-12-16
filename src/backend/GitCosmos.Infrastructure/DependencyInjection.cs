using GitCosmos.Infrastructure.Data;
using GitCosmos.Domain.Interfaces.Repositories;
using GitCosmos.Application.Interfaces.Git;
using GitCosmos.Infrastructure.Git;
using GitCosmos.Application.Interfaces.FileSystem;
using GitCosmos.Infrastructure.FileSystem;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace GitCosmos.Infrastructure;

public static class DependencyInjection
{
    public static IServiceCollection AddInfrastructure(this IServiceCollection services, string connectionString) =>
        services.AddDbContext<GitCosmosDbContext>(options => options.UseSqlite(connectionString))
            .AddScoped<GitCosmos.Application.Interfaces.Repositories.IOperationHistoryRepository, Repositories.OperationHistoryRepository>()
            .AddScoped<GitCosmos.Application.Interfaces.Services.IRepositoryBenchmarkRunner, RepositoryBenchmarkRunner>()
            .AddSingleton<GitCosmos.Application.Interfaces.Repositories.IExecutionRepository, Repositories.ExecutionRepository>()
            .AddScoped<GitCosmos.Application.Interfaces.Repositories.IApplicationSettingsRepository, Repositories.ApplicationSettingsRepository>()
            .AddScoped<GitCosmos.Application.Interfaces.Repositories.IConfiguredTools, Repositories.ApplicationSettingsRepository>()
            .AddSingleton<GitExecutableSelection>()
            .AddScoped<GitCosmos.Application.Interfaces.Repositories.IGitInstallationRepository, Repositories.GitInstallationRepository>()
            .AddScoped<IRepositoryInitializer, RepositoryInitializer>()
            .AddScoped<IGitProfileRepository, Repositories.GitProfileRepository>()
            .AddScoped<IGitAccountRepository, Repositories.GitAccountRepository>()
            .AddSingleton<IGitSecretStore, WindowsGitSecretStore>()
            .AddSingleton(TimeProvider.System)
            .AddSingleton<GitCosmos.Application.Common.Profiles.GitHubLoginSessions>()
            .AddSingleton<IGitHubOAuthClient>(provider => new GitHubOAuthClient(clock: provider.GetRequiredService<TimeProvider>()))
            .AddSingleton<IGitAccountTokens, GitAccountTokens>()
            .AddSingleton<IGitAccountProvider, GitAccountProvider>()
            .AddSingleton<IGitSshKeys, GitSshKeys>()
            .AddScoped<IGitGlobalIdentity, GitGlobalIdentity>()
            .AddScoped<IWorkspaceRepository, Repositories.WorkspaceRepository>()
            .AddScoped<IRepositoryLinkRepository, Repositories.RepositoryLinkRepository>()
            .AddScoped<IRepositoryCatalogRepository, Repositories.RepositoryCatalogRepository>()
            .AddSingleton<IGitProcessRunner>(provider => new GitProcessRunner(() => provider.GetRequiredService<GitExecutableSelection>().Executable, TimeSpan.FromSeconds(10)))
            .AddSingleton<IBoundedGitProcessRunner>(provider => new GitProcessRunner(() => provider.GetRequiredService<GitExecutableSelection>().Executable, TimeSpan.FromSeconds(10)))
            .AddScoped<IRepositoryChangesReader, RepositoryChangesReader>()
            .AddScoped<IRepositoryHistoryReader, RepositoryHistoryReader>()
            .AddScoped<IRepositoryStatisticsReader, RepositoryStatisticsReader>()
            .AddScoped<IWorkspaceHistoryIndexReader, WorkspaceHistoryIndexReader>()
            .AddScoped<GitCosmos.Application.Interfaces.Repositories.IWorkspaceHistoryRepository, Repositories.WorkspaceHistoryRepository>()
            .AddScoped<ICommitExplorer, CommitExplorer>()
            .AddScoped<IRepositoryConflicts, RepositoryConflicts>()
            .AddScoped<IRepositoryLineEditor, RepositoryLineEditor>()
            .AddScoped<ILocalFiles, LocalFiles>()
            .AddScoped<IRepositoryStashReader, RepositoryStashReader>()
            .AddScoped<IRepositoryConsole, RepositoryConsole>()
            .AddSingleton<IWorkingFileEditors, WorkingFileEditors>()
            .AddSingleton<IGitBlobReader>(provider => new GitBlobReader(() => provider.GetRequiredService<GitExecutableSelection>().Executable, TimeSpan.FromSeconds(10)))
            .AddScoped<ICommitFileDesktop, CommitFileDesktop>()
            .AddScoped<IRepositoryAdvanced, RepositoryAdvanced>().AddScoped<IRepositoryEditor, RepositoryEditor>()
            .AddScoped<IRepositoryBranches, RepositoryBranches>()
            .AddSingleton<IGitMutationRunner, GitMutationRunner>()
            .AddScoped<IGitRepositoryInspector, GitRepositoryInspector>()
            .AddScoped<IRepositoryStatusReader, RepositoryStatusReader>()
            .AddSingleton<IWindowsFolderDialogFactory, WindowsFolderDialogFactory>()
            .AddSingleton<ILocalFolderPicker, WindowsFolderPicker>()
            .AddSingleton<IChildFolderReader, ChildFolderReader>()
            .AddSingleton<IRepositoryChangeMonitor, RepositoryChangeMonitor>()
            .AddSingleton<IGitCloneRunner, GitCloneRunner>()
            .AddScoped<IRepositoryCloner, RepositoryCloner>();
}
