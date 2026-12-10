using GitCosmos.Domain.Entities;
using GitCosmos.Domain.Interfaces.Repositories;
using GitCosmos.Domain.ReadModels;
using GitCosmos.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace GitCosmos.Infrastructure.Repositories;

public class WorkspaceRepository(GitCosmosDbContext context) : Repository<Workspace>(context), IWorkspaceRepository
{
    public async Task<int> CreateWithRepositoriesAsync(Workspace workspace, IReadOnlyList<int> repositoryIds, CancellationToken cancellationToken = default)
    {
        var repositories = await Context.GitRepositories.Where(item => item.Active && repositoryIds.Contains(item.Id)).ToListAsync(cancellationToken);
        if (repositories.Count != repositoryIds.Count) return 0;
        workspace.Repositories = repositories.Select(item => new GitCosmos.Domain.Entities.WorkspaceRepository { Workspace = workspace, GitRepository = item }).ToList();
        Context.Workspaces.Add(workspace);
        // A single SaveChanges transaction creates the workspace and every selected link.
        await Context.SaveChangesAsync(cancellationToken);
        return workspace.Id;
    }
    public Task<bool> ExistsAsync(int id, CancellationToken cancellationToken = default) =>
        Context.Workspaces.AnyAsync(x => x.Id == id && x.Active, cancellationToken);
    public Task<bool> NameExistsAsync(string nameKey, CancellationToken cancellationToken = default) =>
        NameExistsAsync(nameKey, 0, cancellationToken);

    public Task<bool> NameExistsAsync(string nameKey, int excludingId, CancellationToken cancellationToken = default) =>
        Context.Workspaces.AnyAsync(x => x.Active && x.NameKey == nameKey && x.Id != excludingId, cancellationToken);

    public Task<Workspace?> GetFullByIdAsync(int id, CancellationToken cancellationToken = default) =>
        Context.Workspaces.Include(x => x.Repositories).SingleOrDefaultAsync(x => x.Id == id && x.Active, cancellationToken);

    public async Task<int> UpdateAsync(Workspace workspace, CancellationToken cancellationToken = default)
    {
        // GetFullByIdAsync returns a tracked entity; save only the changed properties.
        await Context.SaveChangesAsync(cancellationToken);
        return workspace.Id;
    }

    public async Task<int> DeleteAsync(Workspace workspace, CancellationToken cancellationToken = default)
    {
        Context.WorkspaceRepositories.RemoveRange(workspace.Repositories);
        // The lifecycle change and link removals are committed in one transaction.
        await Context.SaveChangesAsync(cancellationToken);
        return workspace.Id;
    }

    public async Task<int> DeleteWithRepositoriesAsync(Workspace workspace, CancellationToken cancellationToken = default)
    {
        // All database changes succeed or roll back together; no Git/filesystem calls.
        await using var transaction = await Context.Database.BeginTransactionAsync(System.Data.IsolationLevel.Serializable, cancellationToken);
        var repositoryIds = await Context.WorkspaceRepositories.Where(link => link.WorkspaceId == workspace.Id)
            .Select(link => link.GitRepositoryId).ToListAsync(cancellationToken);
        await Context.WorkspaceRepositories.Where(link => repositoryIds.Contains(link.GitRepositoryId)).ExecuteDeleteAsync(cancellationToken);
        await Context.BatchCommitMembers.Where(member => repositoryIds.Contains(member.RepositoryId)).ExecuteDeleteAsync(cancellationToken);
        await Context.GitRepositories.Where(repository => repositoryIds.Contains(repository.Id)).ExecuteDeleteAsync(cancellationToken);
        await Context.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return workspace.Id;
    }

    public async Task<WorkspacePage> GetPageAsync(int page, int pageSize, CancellationToken cancellationToken = default)
    {
        var query = Context.Workspaces.AsNoTracking().Where(x => x.Active);
        var total = await query.CountAsync(cancellationToken);
        var items = await query.OrderBy(x => x.NameKey).ThenBy(x => x.Id)
            .Skip(page * pageSize).Take(pageSize).Include(x => x.Repositories).ToListAsync(cancellationToken);
        return new(items, total);
    }
}

