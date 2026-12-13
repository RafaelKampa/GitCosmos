using System.ComponentModel;
using System.Diagnostics;
using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.Common.Localization;
using GitCosmos.Application.Interfaces.FileSystem;
namespace GitCosmos.Infrastructure.FileSystem;
public class RepositoryConsole(GitCosmos.Application.Interfaces.Repositories.IConfiguredTools? configured=null) : IRepositoryConsole
{
    protected virtual bool SupportsDesktop => OperatingSystem.IsWindows();
    protected virtual bool Exists(string path) => File.Exists(path);
    protected virtual bool DirectoryExists(string path) => Directory.Exists(path);
    protected virtual Process? Start(ProcessStartInfo info) => Process.Start(info);
    protected virtual IEnumerable<(string Id, string Name, string Path)> Candidates()
    {
        if(configured?.Get("shell") is {} custom)yield return ("configured","Custom",custom.Path);
        yield return ("powershell", "PowerShell 7", Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "PowerShell", "7", "pwsh.exe"));
        yield return ("powershell", "Windows PowerShell", Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.System), "WindowsPowerShell", "v1.0", "powershell.exe"));
        foreach (var root in new[] { Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86), Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Programs") })
        {
            yield return ("gitbash", "Git Bash", Path.Combine(root, "Git", "git-bash.exe"));
            yield return ("vscode", "Visual Studio Code", Path.Combine(root, "Microsoft VS Code", "Code.exe"));
        }
    }
    private Dictionary<string, (string Name, string Path)> Discover()
    {
        var result = new Dictionary<string, (string, string)>();
        if (SupportsDesktop) foreach (var candidate in Candidates()) if (Exists(candidate.Path)) result.TryAdd(candidate.Id, (candidate.Name, candidate.Path));
        return result;
    }
    public IReadOnlyList<RepositoryConsoleTool> Tools() => Discover().Select(pair => new RepositoryConsoleTool(pair.Key, pair.Value.Name)).ToArray();
    public void Open(string root, string tool)
    {
        if (!DirectoryExists(root) || !Discover().TryGetValue(tool, out var installed)) throw new ValidationAppException(LocalizedText.Get("console.unavailable"));
        // Interactive consoles need their own visible window, including when the API was started from a console.
        var info = new ProcessStartInfo(installed.Path) { WorkingDirectory = root, UseShellExecute = true, WindowStyle = ProcessWindowStyle.Normal };
        if (tool == "gitbash") info.ArgumentList.Add("--cd=" + root);
        else if (tool == "vscode") { info.ArgumentList.Add("--new-window"); info.ArgumentList.Add(root); }
        else if(tool=="configured"){foreach(var argument in configured!.Get("shell")!.Arguments)info.ArgumentList.Add(argument.Replace("{result}",root,StringComparison.Ordinal));}
        else { info.ArgumentList.Add("-NoLogo"); info.ArgumentList.Add("-NoExit"); info.ArgumentList.Add("-NoProfile"); }
        try { using var process = Start(info) ?? throw Failed(); }
        catch (Exception cause) when (cause is Win32Exception or IOException or UnauthorizedAccessException) { throw Failed(); }
    }
    private static OperationFailedAppException Failed() => new(LocalizedText.Get("console.failed"));
    public void Reveal(string root)
    {
        if (!SupportsDesktop || !DirectoryExists(root)) throw new ValidationAppException(LocalizedText.Get("repository.invalid_path"));
        var info = new ProcessStartInfo(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Windows), "explorer.exe")) { UseShellExecute = true, WorkingDirectory = root, WindowStyle = ProcessWindowStyle.Normal };
        info.ArgumentList.Add(root);
        try { using var process = Start(info) ?? throw new OperationFailedAppException(LocalizedText.Get("desktop.explorer_failed")); }
        catch (Exception cause) when (cause is Win32Exception or IOException or UnauthorizedAccessException) { throw new OperationFailedAppException(LocalizedText.Get("desktop.explorer_failed")); }
    }
}
