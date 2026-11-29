namespace GitCosmos.Application.Interfaces.FileSystem;

public record RepositoryWatchRoot(int Id, string LocalPath);
public record RepositoryUpdates(string Session, long Cursor, IReadOnlyList<int> RepositoryIds);

public interface IRepositoryChangeMonitor
{
    void Synchronize(IReadOnlyList<RepositoryWatchRoot> roots);
    Task<RepositoryUpdates> WaitAsync(string? session, long cursor, CancellationToken cancellationToken);
}
