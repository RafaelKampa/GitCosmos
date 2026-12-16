namespace GitCosmos.Application.Interfaces.Repositories;

public record GitInstallation(string Path, string Version, bool Available);
public record GitInstallationSettings(string SelectedPath, GitInstallation Active, IReadOnlyList<GitInstallation> Installations, bool RestartRequired=false);
public record SelectGitInstallationRequest(string Path);
public interface IGitInstallationRepository
{
    Task<GitInstallationSettings> GetAsync(CancellationToken ct);
    Task<GitInstallation> ValidateAsync(string path, CancellationToken ct);
    Task SaveAsync(string path, CancellationToken ct);
}
