using GitCosmos.Application.Interfaces.Repositories;

namespace GitCosmos.Infrastructure.Repositories;

public sealed class ExecutionRepository : IExecutionRepository
{
    private readonly object _gate = new();
    private readonly Dictionary<Guid, ExecutionStatus> _entries = [];
    private readonly Queue<Guid> _completed = new();
    public bool TryStart(Guid id)
    {
        lock (_gate)
        {
            if (id == Guid.Empty || _entries.ContainsKey(id)) return false;
            _entries.Add(id, new(id, "running"));
            return true;
        }
    }
    public void Complete(Guid id, string state)
    {
        if (state is not ("completed" or "failed" or "cancelled")) throw new ArgumentOutOfRangeException(nameof(state));
        lock (_gate)
        {
            if (!_entries.TryGetValue(id, out var entry) || entry.State != "running") return;
            _entries[id] = entry with { State = state };
            _completed.Enqueue(id);
            // Keep active receipts and the most recent 1024 terminal executions.
            while (_completed.Count > 1024) _entries.Remove(_completed.Dequeue());
        }
    }
    public ExecutionStatus? Find(Guid id) { lock (_gate) return _entries.GetValueOrDefault(id); }
}
