namespace GitCosmos.Application.Interfaces.Git;

public record GitCommit(string Sha, IReadOnlyList<string> Parents, string Author, string Email,
    string AuthoredAt, string Subject, string Refs, string Message, string? StashReference = null);
public record GitHistoryPage(IReadOnlyList<GitCommit> Commits, string Snapshot, bool HasMore);
public record GitCommitFile(string Path, string? OriginalPath, string Status, string? SourceSha = null, string? SourceBaseSha = null);
public record GitCommitDetails(GitCommit Commit, IReadOnlyList<GitCommitFile> Files);

public interface IRepositoryHistoryReader
{
    Task<GitHistoryPage> ReadOrderedAsync(string path, int page, int size, string? snapshot, string? branch, string? search, string order, CancellationToken ct);
    Task<GitHistoryPage> ReadAsync(string localPath, int page, int pageSize, string? snapshot, CancellationToken cancellationToken = default);
    Task<GitHistoryPage> ReadFilteredAsync(string localPath, int page, int pageSize, string? snapshot, string? branch, string? search, CancellationToken cancellationToken = default);
    Task<GitCommitDetails> ReadCommitAsync(string localPath, string sha, CancellationToken cancellationToken = default);
    Task<GitFileDiff> ReadDiffAsync(string localPath, string sha, string path, CancellationToken cancellationToken = default);
}
