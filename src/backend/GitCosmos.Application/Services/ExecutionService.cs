using GitCosmos.Application.Common;
using GitCosmos.Application.Interfaces.Repositories;
using GitCosmos.Application.Interfaces.Services;
using GitCosmos.Application.UseCases.Repositories;

namespace GitCosmos.Application.Services;

public class ExecutionService(IExecutionRepository executions) : IExecutionService
{
    private readonly ExecutionUseCase _useCase = new(executions);
    public Task<CustomResponse<ExecutionStatus?>> GetStatusAsync(Guid id, CancellationToken cancellationToken = default) => _useCase.GetStatusAsync(id, cancellationToken);
}
