using System.ComponentModel;
using System.Diagnostics;
using System.Text;
using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.Common.Localization;
using GitCosmos.Application.Interfaces.Git;
namespace GitCosmos.Infrastructure.Git;

public class GitSshKeys(string? home = null, Func<string, string[], CancellationToken, Task<int>>? toolRunner = null) : IGitSshKeys
{
    private readonly string folder = Path.Combine(home ?? Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), ".ssh");
    private readonly Func<string, string[], CancellationToken, Task<int>> run = toolRunner ?? Run;
    public async Task<IReadOnlyList<GitSshKey>> ListAsync(CancellationToken ct)
    {
        if (!Directory.Exists(folder)) return [];
        CheckFolder(); var result = new List<GitSshKey>();
        foreach (var path in Directory.EnumerateFiles(folder, "*.pub").Take(200))
        {
            ct.ThrowIfCancellationRequested(); var file = new FileInfo(path); var privateFile = new FileInfo(path[..^4]);
            if (file.Length > 16384 || Linked(file) || !privateFile.Exists || Linked(privateFile)) continue;
            var text = await File.ReadAllTextAsync(path, ct);
            if (text.StartsWith("ssh-", StringComparison.Ordinal) || text.StartsWith("ecdsa-", StringComparison.Ordinal)) result.Add(new(privateFile.Name, privateFile.FullName, text.Trim()));
        }
        return result;
    }
    public async Task<GitSshKey> GenerateAsync(string name, string comment, CancellationToken ct)
    {
        Directory.CreateDirectory(folder); CheckFolder();
        var path = Path.Combine(folder, "gitcosmos-" + name);
        if (File.Exists(path) || File.Exists(path + ".pub") || Directory.Exists(path) || Directory.Exists(path + ".pub")) throw new ConflictAppException(LocalizedText.Get("ssh.exists"));
        // Generate in an exclusive random folder; Move(false) can never overwrite a key created concurrently.
        var temporary = Path.Combine(folder, ".gitcosmos-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(temporary);
        var candidate = Path.Combine(temporary, "key");
        try
        {
            if (await run("ssh-keygen", ["-t", "ed25519", "-f", candidate, "-N", "", "-C", comment], ct) != 0) throw Failed();
            var publicKey = await File.ReadAllTextAsync(candidate + ".pub", ct);
            ct.ThrowIfCancellationRequested(); File.Move(candidate, path, false);
            // Cancellation after the private-key move must not hide a half-installed key pair.
            try { File.Move(candidate + ".pub", path + ".pub", false); }
            catch { throw new OperationFailedAppException(LocalizedText.Get("ssh.partial")); }
            return new(Path.GetFileName(path), path, publicKey.Trim());
        }
        finally
        {
            foreach (var file in Directory.EnumerateFiles(temporary)) File.Delete(file);
            Directory.Delete(temporary);
        }
    }
    public async Task<bool> AgentAvailableAsync(CancellationToken ct) => await run("ssh-add", ["-l"], ct) is 0 or 1;
    private void CheckFolder()
    {
        for (var directory = new DirectoryInfo(folder); directory != null; directory = directory.Parent)
            if (Linked(directory)) throw Failed();
    }
    private static bool Linked(FileSystemInfo file) => file.LinkTarget != null || file.Attributes.HasFlag(FileAttributes.ReparsePoint);
    private static async Task<int> Run(string tool, string[] arguments, CancellationToken ct)
    {
        using var process = new Process { StartInfo = new(tool) { UseShellExecute = false, CreateNoWindow = true, RedirectStandardInput = true, RedirectStandardOutput = true, RedirectStandardError = true, StandardOutputEncoding = Encoding.UTF8, StandardErrorEncoding = Encoding.UTF8 } };
        foreach (var argument in arguments) process.StartInfo.ArgumentList.Add(argument);
        using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(15)); using var linked = CancellationTokenSource.CreateLinkedTokenSource(ct, timeout.Token);
        try { process.Start(); } catch (Win32Exception) { if (tool == "ssh-add") return 2; throw Failed(); }
        process.StandardInput.Close();
        // No native diagnostics or key material are returned to the browser.
        var output = process.StandardOutput.BaseStream.CopyToAsync(Stream.Null); var error = process.StandardError.BaseStream.CopyToAsync(Stream.Null);
        try { await process.WaitForExitAsync(linked.Token); await Task.WhenAll(output, error); return process.ExitCode; }
        catch (OperationCanceledException)
        {
            try { process.Kill(true); } catch (InvalidOperationException) { }
            await process.WaitForExitAsync(CancellationToken.None); await Task.WhenAll(output, error);
            if (ct.IsCancellationRequested) throw;
            throw Failed();
        }
    }
    private static OperationFailedAppException Failed() => new(LocalizedText.Get("ssh.failed"));
}
