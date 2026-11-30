namespace GitCosmos.Application.Interfaces.Git;

public interface IRepositoryInitializer { Task<LocalGitRepository> InitializeAsync(string path, string branch, CancellationToken ct); }
