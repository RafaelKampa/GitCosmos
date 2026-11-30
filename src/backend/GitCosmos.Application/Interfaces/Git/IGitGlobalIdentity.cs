namespace GitCosmos.Application.Interfaces.Git;

public interface IGitGlobalIdentity { Task<(string Name, string Email)> ReadAsync(CancellationToken ct); Task<IReadOnlyList<string>> ReadRemoteUrlsAsync(string path, CancellationToken ct); }
