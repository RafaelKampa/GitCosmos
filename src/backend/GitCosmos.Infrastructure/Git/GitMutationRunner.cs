using GitCosmos.Application.Interfaces.Git;

namespace GitCosmos.Infrastructure.Git;

public class GitMutationRunner(GitExecutableSelection? selection=null) : IGitMutationRunner
{
    private readonly GitProcessRunner _runner = new(()=>selection?.Executable??"git", TimeSpan.FromMinutes(2));
    public Task<LimitedGitOutput> RunWithIndexAsync(string localPath, IReadOnlyList<string> arguments, string indexPath, CancellationToken cancellationToken = default) =>
        _runner.RunWithIndexAsync(localPath, arguments, 200_000, indexPath, cancellationToken);
    public Task<LimitedGitOutput> RunAsync(string localPath, IReadOnlyList<string> arguments, CancellationToken cancellationToken = default) =>
        _runner.RunLimitedAsync(localPath, arguments, 200_000, cancellationToken);
}
