using GitCosmos.Application.Common;
using GitCosmos.Application.DTOs.Requests.Repository;
using GitCosmos.Application.DTOs.Responses.Repository;
using GitCosmos.Application.Interfaces.Services;
using GitCosmos.Application.UseCases.Repositories;
using GitCosmos.Domain.Interfaces.Repositories;
namespace GitCosmos.Application.Services;

public class OperationService(IOperationQueue queue, IRepositoryCatalogRepository catalog, IWorkspaceRepository workspaces,
    IRepositoryLinkRepository links, IRepositoryBenchmarkRunner benchmark) : IOperationService
{
    private readonly OperationUseCase useCase = new(queue, catalog, workspaces, links, benchmark);
    public Task<CustomResponse<OperationSnapshot>> StartAsync(QueueOperationRequest request, CancellationToken ct) => useCase.StartAsync(request, ct);
    public Task<CustomResponse<OperationSnapshot>> GetAsync(Guid id, CancellationToken ct) => useCase.GetAsync(id, ct);
    public Task<CustomResponse<IReadOnlyList<OperationSnapshot>>> ListAsync(int page, CancellationToken ct) => useCase.ListAsync(page, ct);
    public Task<CustomResponse<OperationSnapshot>> ControlAsync(OperationControlRequest request, CancellationToken ct) => useCase.ControlAsync(request, ct);
    public Task<CustomResponse<RepositoryBenchmark>> BenchmarkAsync(RepositoryBenchmarkRequest request, CancellationToken ct) => useCase.BenchmarkAsync(request, ct);
}
