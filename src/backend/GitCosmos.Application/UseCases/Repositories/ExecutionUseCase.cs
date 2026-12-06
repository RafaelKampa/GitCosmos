using GitCosmos.Application.Common;
using GitCosmos.Application.Interfaces.Repositories;

namespace GitCosmos.Application.UseCases.Repositories;

public class ExecutionUseCase(IExecutionRepository executions)
{
    public Task<CustomResponse<ExecutionStatus?>> GetStatusAsync(Guid id, CancellationToken cancellationToken = default)
    {
        cancellationToken.ThrowIfCancellationRequested();
        // Null means unknown (including a restarted server), never successful.
        return Task.FromResult(CustomResponse<ExecutionStatus?>.Ok(executions.Find(id)));
    }
}
