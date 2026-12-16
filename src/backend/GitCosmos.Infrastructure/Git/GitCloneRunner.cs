using GitCosmos.Application.Interfaces.Git;

namespace GitCosmos.Infrastructure.Git;

public class GitCloneRunner(GitExecutableSelection? selection=null) : IGitCloneRunner
{
    public static string[] Arguments(string remoteUrl,string destinationPath,string branch,bool submodules)=>
        [..submodules?new[]{"-c","protocol.file.allow=never","-c","protocol.ext.allow=never"}:Array.Empty<string>(),"clone",..branch.Length>0?new[]{"--branch="+branch}:Array.Empty<string>(),..submodules?new[]{"--recurse-submodules"}:Array.Empty<string>(),"--",remoteUrl,destinationPath];
    private readonly GitProcessRunner _runner = new(()=>selection?.Executable??"git", Timeout.InfiniteTimeSpan);
    private readonly SemaphoreSlim _slots = new(2, 2);
    public async Task<GitCommandResult> CloneAsync(string remoteUrl, string destinationPath, CancellationToken cancellationToken = default)
        => await CloneAsync(remoteUrl,destinationPath,"",false,cancellationToken);
    public async Task<GitCommandResult> CloneAsync(string remoteUrl,string destinationPath,string branch,bool submodules,CancellationToken cancellationToken)
    {
        await _slots.WaitAsync(cancellationToken);
        try
        {
            var result=await _runner.RunLimitedAsync(Path.GetDirectoryName(destinationPath)!, Arguments(remoteUrl,destinationPath,branch,submodules), 200_000, cancellationToken);
            if(result.ExitCode!=0)throw GitFailure.From(result);
            return new(result.ExitCode,result.Output) { Error = result.Error };
        }
        finally { _slots.Release(); }
    }
}
