namespace GitCosmos.Application.Interfaces.Git;
public record StatisticsCommit(string Sha,string Author,string Email,DateTimeOffset CommittedAt);
public record StatisticsHistory(string ReferenceSha,IReadOnlyList<StatisticsCommit> Commits);
public record StatisticsTreeItem(string Path,string Kind,long Bytes,int Files);
public record StatisticsTree(string ReferenceSha,string Path,IReadOnlyList<StatisticsTreeItem> Items,long Bytes,int Files);
public interface IRepositoryStatisticsReader
{
 Task<StatisticsHistory> ReadAsync(string root,string reference,DateOnly from,DateOnly to,CancellationToken ct);
 Task<StatisticsTree> TreeAsync(string root,string reference,string path,CancellationToken ct);
}
