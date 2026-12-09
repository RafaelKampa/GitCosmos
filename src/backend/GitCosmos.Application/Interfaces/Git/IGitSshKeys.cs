namespace GitCosmos.Application.Interfaces.Git;

public record GitSshKey(string Name, string PrivateKeyPath, string PublicKey);
public interface IGitSshKeys
{
    Task<IReadOnlyList<GitSshKey>> ListAsync(CancellationToken ct);
    Task<GitSshKey> GenerateAsync(string name, string comment, CancellationToken ct);
    Task<bool> AgentAvailableAsync(CancellationToken ct);
}
