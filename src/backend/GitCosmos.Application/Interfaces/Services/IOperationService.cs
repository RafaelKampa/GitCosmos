using GitCosmos.Application.Common;
using GitCosmos.Application.DTOs.Requests.Repository;
using GitCosmos.Application.DTOs.Responses.Repository;
namespace GitCosmos.Application.Interfaces.Services;

public interface IOperationService
{
    Task<CustomResponse<OperationSnapshot>> StartAsync(QueueOperationRequest request, CancellationToken ct);
    Task<CustomResponse<OperationSnapshot>> GetAsync(Guid id, CancellationToken ct);
    Task<CustomResponse<IReadOnlyList<OperationSnapshot>>> ListAsync(int page, CancellationToken ct);
    Task<CustomResponse<OperationSnapshot>> ControlAsync(OperationControlRequest request, CancellationToken ct);
    Task<CustomResponse<RepositoryBenchmark>> BenchmarkAsync(RepositoryBenchmarkRequest request, CancellationToken ct);
}
public interface IOperationQueue
{
    Task<OperationSnapshot> EnqueueAsync(QueueOperationRequest request, CancellationToken ct);
    Task<OperationSnapshot> GetAsync(Guid id, CancellationToken ct);
    Task<IReadOnlyList<OperationSnapshot>> ListAsync(int page, CancellationToken ct);
    Task<OperationSnapshot> ControlAsync(OperationControlRequest request, CancellationToken ct);
}
public interface IRepositoryBenchmarkRunner
{
    Task<BenchmarkMeasurement[]> MeasureAsync(string path, string level, CancellationToken ct);
}
