using GitCosmos.Application.Common;
using GitCosmos.Application.Interfaces.Repositories;

namespace GitCosmos.Application.Interfaces.Services;

public interface IExecutionService
{
    Task<CustomResponse<ExecutionStatus?>> GetStatusAsync(Guid id, CancellationToken cancellationToken = default);
}
