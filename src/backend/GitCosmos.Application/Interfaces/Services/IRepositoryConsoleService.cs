using GitCosmos.Application.Common;
using GitCosmos.Application.DTOs.Requests.Repository;
using GitCosmos.Application.Interfaces.FileSystem;
namespace GitCosmos.Application.Interfaces.Services;
public interface IRepositoryConsoleService
{
    Task<CustomResponse<IReadOnlyList<RepositoryConsoleTool>>> ToolsAsync(RepositoryConsoleRequest request, CancellationToken ct);
    Task<CustomResponse<bool>> OpenAsync(RepositoryConsoleRequest request, CancellationToken ct);
    Task<CustomResponse<bool>> RevealAsync(RepositoryConsoleRequest request, CancellationToken ct);
}
