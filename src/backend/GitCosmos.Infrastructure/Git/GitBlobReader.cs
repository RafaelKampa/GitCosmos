using System.ComponentModel;
using System.Diagnostics;
using System.Text;
using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.Common.Localization;
using GitCosmos.Application.Interfaces.Git;
namespace GitCosmos.Infrastructure.Git;

public class GitBlobReader(string executable, TimeSpan timeout) : IGitBlobReader
{
    private readonly Func<string> resolveExecutable=()=>executable;
    public GitBlobReader(Func<string> executable,TimeSpan timeout):this("git",timeout){resolveExecutable=executable;}

    public const int MaximumBytes = 2_000_000;
    private static readonly SemaphoreSlim Slots = new(2, 2);
    public async Task<byte[]> ReadAsync(string root, string oid, CancellationToken cancellationToken)
    {
        await Slots.WaitAsync(cancellationToken);
        try { return await ReadCoreAsync(root, oid, cancellationToken); }
        finally { Slots.Release(); }
    }
    private async Task<byte[]> ReadCoreAsync(string root, string oid, CancellationToken cancellationToken)
    {
        if (!GitHistoryParser.IsSha(oid)) throw new ValidationAppException(LocalizedText.Get("history.invalid"));
        using var limit = new CancellationTokenSource(timeout);
        using var linked = CancellationTokenSource.CreateLinkedTokenSource(limit.Token, cancellationToken);
        linked.Token.ThrowIfCancellationRequested();
        using var process = new Process { StartInfo = new(resolveExecutable()) { WorkingDirectory = root, UseShellExecute = false, CreateNoWindow = true, RedirectStandardOutput = true, RedirectStandardError = true, RedirectStandardInput = true } };
        foreach (var key in process.StartInfo.Environment.Keys.Where(key => key.StartsWith("GIT_", StringComparison.OrdinalIgnoreCase)).ToArray()) process.StartInfo.Environment.Remove(key);
        process.StartInfo.Environment["GIT_TERMINAL_PROMPT"] = "0"; process.StartInfo.Environment["GIT_NO_LAZY_FETCH"] = "1";
        foreach (var arg in new[] { "cat-file", "blob", oid }) process.StartInfo.ArgumentList.Add(arg);
        try { process.Start(); } catch (Win32Exception) { throw Failed(); }
        process.StandardInput.Close();
        var errors = ReadErrorAsync(process.StandardError);
        using var output = new MemoryStream();
        try
        {
            var buffer = new byte[8192]; int count;
            while ((count = await process.StandardOutput.BaseStream.ReadAsync(buffer, linked.Token)) > 0)
            {
                if (output.Length + count > MaximumBytes) throw new ValidationAppException(LocalizedText.Get("commit.limit"));
                output.Write(buffer, 0, count);
            }
            await process.WaitForExitAsync(linked.Token); await errors;
            if (process.ExitCode != 0) throw GitFailure.From(new LimitedGitOutput(process.ExitCode, "", false) { Error = await errors });
            return output.ToArray();
        }
        catch (OperationCanceledException) when (!cancellationToken.IsCancellationRequested)
        {
            throw new OperationFailedAppException(LocalizedText.Get("repository.git_timeout"));
        }
        finally
        {
            try { if (!process.HasExited) process.Kill(entireProcessTree: true); } catch (InvalidOperationException) { }
            await process.WaitForExitAsync(CancellationToken.None); await errors;
        }
    }
    private static async Task<string> ReadErrorAsync(StreamReader reader)
    {
        var value = new StringBuilder(); var buffer = new char[2048];
        int count;
        while ((count = await reader.ReadAsync(buffer.AsMemory())) > 0) { var take = Math.Min(count, 20_000 - value.Length); if (take > 0) value.Append(buffer, 0, take); }
        return value.ToString();
    }
    private static OperationFailedAppException Failed() => new(LocalizedText.Get("history.failed"));
}
