namespace GitCosmos.Application.Interfaces.Git;

public record HistoryIndexDelta(string[] Tips, string LastCommitSha, bool Rebuilt, IReadOnlyList<GitCommit> Commits);
public interface IWorkspaceHistoryIndexReader
{
    Task<HistoryIndexDelta> ReadAsync(string path, string[] previousTips, CancellationToken ct);
}
