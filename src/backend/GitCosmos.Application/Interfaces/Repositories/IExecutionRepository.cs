namespace GitCosmos.Application.Interfaces.Repositories;

public record ExecutionStatus(Guid Id, string State);

// Transient execution receipts; no Git output, paths or credentials are stored.
public interface IExecutionRepository
{
    bool TryStart(Guid id);
    void Complete(Guid id, string state);
    ExecutionStatus? Find(Guid id);
}
