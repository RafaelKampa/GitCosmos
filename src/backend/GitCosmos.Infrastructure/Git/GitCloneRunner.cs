using GitCosmos.Application.Interfaces.Git;

namespace GitCosmos.Infrastructure.Git;

public class GitCloneRunner : IGitCloneRunner
{
    private readonly GitProcessRunner _runner = new("git", Timeout.InfiniteTimeSpan);
    private readonly SemaphoreSlim _slots = new(2, 2);
    public async Task<GitCommandResult> CloneAsync(string remoteUrl, string destinationPath, CancellationToken cancellationToken = default)
    {
        await _slots.WaitAsync(cancellationToken);
        try
        {
            var result=await _runner.RunLimitedAsync(Path.GetDirectoryName(destinationPath)!, ["clone", "--", remoteUrl, destinationPath], 200_000, cancellationToken);
            if(result.ExitCode!=0)throw GitFailure.From(result);
            return new(result.ExitCode,result.Output) { Error = result.Error };
        }
        finally { _slots.Release(); }
    }
}
