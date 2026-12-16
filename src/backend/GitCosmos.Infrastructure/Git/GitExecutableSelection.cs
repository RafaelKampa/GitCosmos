using System.Text.RegularExpressions;
using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.Common.Localization;
using GitCosmos.Application.Interfaces.Repositories;
namespace GitCosmos.Infrastructure.Git;

public class GitExecutableSelection
{
    private string? executable;
    public string? CurrentPath=>Volatile.Read(ref executable);
    public string Executable=>(CurrentPath??"git") is {Length:>0} path?path:throw new OperationFailedAppException(LocalizedText.Get("repository.git_unavailable"));
    public void Initialize(string path)=>Interlocked.CompareExchange(ref executable,path,null);
    public virtual IEnumerable<string> Candidates()
    {
        var standard=new[]{Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles),"Git","cmd"),Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86),"Git","cmd"),Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"Programs","Git","cmd")};
        return ((Environment.GetEnvironmentVariable("PATH")??"").Split(Path.PathSeparator).Concat(standard)).Where(path=>!string.IsNullOrWhiteSpace(path)&&Path.IsPathFullyQualified(path.Trim('"'))).Select(path=>Path.Combine(path.Trim('"'),OperatingSystem.IsWindows()?"git.exe":"git")).Distinct(StringComparer.OrdinalIgnoreCase).Where(File.Exists).Take(6);
    }
    public static bool Supported(string output)
    {
        var match=Regex.Match(output,@"^git version (\d+)\.(\d+)(?:\.(\d+))?",RegexOptions.CultureInvariant);
        return match.Success&&Version.TryParse(match.Groups[1].Value+"."+match.Groups[2].Value,out var version)&&version>=new Version(2,38);
    }
    public virtual async Task<GitInstallation> ProbeAsync(string path,CancellationToken ct)
    {
        if(!Path.IsPathFullyQualified(path)||path.Any(char.IsControl)||!Path.GetFileName(path).Equals(OperatingSystem.IsWindows()?"git.exe":"git",StringComparison.OrdinalIgnoreCase)||!File.Exists(path))return new(path,"",false);
        try{var result=await new GitProcessRunner(path,TimeSpan.FromSeconds(5)).RunLimitedAsync(Path.GetDirectoryName(path)!,["--version"],256,ct);return new(path,result.Output.Trim(),result.ExitCode==0&&!result.Truncated&&Supported(result.Output));}
        catch(OperationFailedAppException){return new(path,"",false);}
    }
}
