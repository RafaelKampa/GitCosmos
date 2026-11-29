namespace GitCosmos.Application.Interfaces.Git;
public record GitStash(string Reference, string Sha, string Message, string CreatedAt);
public record GitStashList(IReadOnlyList<GitStash> Entries, bool HasMore);
public record GitStashFile(string Path, string Status, string Area);
public interface IRepositoryStashReader
{
    Task<GitStashList> ReadAsync(string root, CancellationToken ct);
    Task<IReadOnlyList<GitStashFile>> ReadFilesAsync(string root, string sha, CancellationToken ct);
}
