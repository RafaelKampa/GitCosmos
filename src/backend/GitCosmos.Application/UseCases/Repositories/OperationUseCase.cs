using GitCosmos.Application.Common;
using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.Common.Localization;
using GitCosmos.Application.DTOs.Requests.Repository;
using GitCosmos.Application.DTOs.Responses.Repository;
using GitCosmos.Application.Interfaces.Services;
using GitCosmos.Domain.Interfaces.Repositories;
namespace GitCosmos.Application.UseCases.Repositories;

public class OperationUseCase(IOperationQueue queue, IRepositoryCatalogRepository catalog, IWorkspaceRepository workspaces,
    IRepositoryLinkRepository links, IRepositoryBenchmarkRunner benchmark)
{
    public async Task<CustomResponse<OperationSnapshot>> StartAsync(QueueOperationRequest request, CancellationToken ct) => CustomResponse<OperationSnapshot>.Ok(await queue.EnqueueAsync(request, ct));
    public async Task<CustomResponse<OperationSnapshot>> GetAsync(Guid id, CancellationToken ct) => CustomResponse<OperationSnapshot>.Ok(await queue.GetAsync(id, ct));
    public async Task<CustomResponse<IReadOnlyList<OperationSnapshot>>> ListAsync(int page, CancellationToken ct) => CustomResponse<IReadOnlyList<OperationSnapshot>>.Ok(await queue.ListAsync(page, ct));
    public async Task<CustomResponse<OperationSnapshot>> ControlAsync(OperationControlRequest request, CancellationToken ct) => CustomResponse<OperationSnapshot>.Ok(await queue.ControlAsync(request, ct));
    public async Task<CustomResponse<RepositoryBenchmark>> BenchmarkAsync(RepositoryBenchmarkRequest request, CancellationToken ct)
    {
        if (request.RepositoryId <= 0 || request.WorkspaceId < 0 || request.Level is not ("summary" or "detailed")) throw new ValidationAppException(LocalizedText.Get("operation.invalid"));
        string? path;
        if (request.WorkspaceId == 0) path = (await catalog.FindAsync(request.RepositoryId, ct))?.LocalPath;
        else
        {
            if (!await workspaces.ExistsAsync(request.WorkspaceId, ct)) throw new NotFoundAppException(LocalizedText.Get("workspace.not_found"));
            path = (await links.GetAllAsync(request.WorkspaceId, ct)).SingleOrDefault(item => item.Id == request.RepositoryId)?.LocalPath;
        }
        if (path is null) throw new NotFoundAppException(LocalizedText.Get("repository.link_not_found"));
        return CustomResponse<RepositoryBenchmark>.Ok(new(request.RepositoryId, DateTimeOffset.UtcNow, request.Level, await benchmark.MeasureAsync(path, request.Level, ct)));
    }
}
