using GitCosmos.Application.Common;
using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.Common.Localization;
using GitCosmos.Application.DTOs.Requests.Repository;
using GitCosmos.Application.Interfaces.FileSystem;
using GitCosmos.Application.Interfaces.Git;
using GitCosmos.Application.Validators;
using GitCosmos.Application.Validators.Repository;
using GitCosmos.Domain.Interfaces.Repositories;
namespace GitCosmos.Application.UseCases.Repositories;
public class RepositoryConsoleUseCase(IRepositoryCatalogRepository catalog, IWorkspaceRepository workspaces, IRepositoryLinkRepository links, IGitRepositoryInspector inspector, IRepositoryConsole console, IRepositoryBranches? branches = null)
{
    private async Task<string> Root(RepositoryConsoleRequest request, CancellationToken ct)
    {
        new RepositoryStashRequestValidator().ValidateAndThrowApp(new(request.RepositoryId, request.WorkspaceId));
        string root;
        if (request.WorkspaceId == 0) root = (await catalog.FindAsync(request.RepositoryId, ct) ?? throw Missing()).LocalPath;
        else
        {
            if (!await workspaces.ExistsAsync(request.WorkspaceId, ct)) throw new NotFoundAppException(LocalizedText.Get("workspace.not_found"));
            root = (await links.GetAllAsync(request.WorkspaceId, ct)).SingleOrDefault(repo => repo.Id == request.RepositoryId)?.LocalPath ?? throw Missing();
        }
        var actual = await inspector.InspectAsync(root, ct);
        if (!actual.LocalPath.Equals(Path.TrimEndingDirectorySeparator(Path.GetFullPath(root)), StringComparison.OrdinalIgnoreCase)) throw new ValidationAppException(LocalizedText.Get("repository.invalid_path"));
        if (request.SubmodulePath is null) throw new ValidationAppException(LocalizedText.Get("repository.invalid_path"));
        if (request.SubmodulePath.Length == 0) return actual.LocalPath;
        if (request.SubmodulePath.Length > 2000 || request.SubmodulePath.Any(char.IsControl) || Path.IsPathRooted(request.SubmodulePath)) throw new ValidationAppException(LocalizedText.Get("repository.invalid_path"));
        if (branches is null || !(await branches.ReadSidebarAsync(actual.LocalPath, ct)).Submodules.Contains(request.SubmodulePath, StringComparer.Ordinal)) throw new ValidationAppException(LocalizedText.Get("repository.invalid_path"));
        var childPath = Path.GetFullPath(Path.Combine(actual.LocalPath, request.SubmodulePath));
        if (!childPath.StartsWith(Path.TrimEndingDirectorySeparator(actual.LocalPath) + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase)) throw new ValidationAppException(LocalizedText.Get("repository.invalid_path"));
        var child = await inspector.InspectAsync(childPath, ct);
        if (!child.LocalPath.Equals(childPath, StringComparison.OrdinalIgnoreCase)) throw new ValidationAppException(LocalizedText.Get("repository.invalid_path"));
        return child.LocalPath;
    }
    public async Task<CustomResponse<IReadOnlyList<RepositoryConsoleTool>>> ToolsAsync(RepositoryConsoleRequest request, CancellationToken ct)
    {
        await Root(request, ct); return CustomResponse<IReadOnlyList<RepositoryConsoleTool>>.Ok(console.Tools().Where(tool => request.Tool == "editors" ? tool.Id == "vscode" : tool.Id != "vscode").ToArray());
    }
    public async Task<CustomResponse<bool>> OpenAsync(RepositoryConsoleRequest request, CancellationToken ct)
    {
        var root = await Root(request, ct);
        if (request.Tool is not ("gitbash" or "powershell" or "vscode" or "configured") || !console.Tools().Any(tool => tool.Id == request.Tool)) throw new ValidationAppException(LocalizedText.Get("console.unavailable"));
        ct.ThrowIfCancellationRequested(); console.Open(root, request.Tool); return CustomResponse<bool>.Ok(true);
    }
    private static NotFoundAppException Missing() => new(LocalizedText.Get("repository.link_not_found"));
    public async Task<CustomResponse<bool>> RevealAsync(RepositoryConsoleRequest request, CancellationToken ct)
    { var root = await Root(request, ct); ct.ThrowIfCancellationRequested(); console.Reveal(root); return CustomResponse<bool>.Ok(true); }
}
