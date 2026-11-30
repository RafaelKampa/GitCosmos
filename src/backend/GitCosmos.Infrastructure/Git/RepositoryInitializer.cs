using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.Common.Localization;
using GitCosmos.Application.Interfaces.Git;
namespace GitCosmos.Infrastructure.Git;

public class RepositoryInitializer(IBoundedGitProcessRunner reader, IGitMutationRunner writer, IGitRepositoryInspector inspector) : IRepositoryInitializer
{
    public async Task<LocalGitRepository> InitializeAsync(string path, string branch, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(path) || !Path.IsPathFullyQualified(path) || !Directory.Exists(path) || string.IsNullOrWhiteSpace(branch) || branch.Length > 255 || branch.StartsWith('-') || branch.Any(char.IsControl)) throw Invalid();
        var root = Path.TrimEndingDirectorySeparator(Path.GetFullPath(path));
        for (var parent = new DirectoryInfo(root); parent != null; parent = parent.Parent) if (parent.Attributes.HasFlag(FileAttributes.ReparsePoint) || parent.Name.Equals(".git", StringComparison.OrdinalIgnoreCase)) throw Invalid();
        var gate = GitRepositoryMutationLock.For(root); await gate.WaitAsync(ct);
        try
        {
            if (Path.Exists(Path.Combine(root, ".git"))) throw new ConflictAppException(LocalizedText.Get("init.exists"));
            var probe = await reader.RunLimitedAsync(root, ["rev-parse", "--absolute-git-dir"], 4000, ct); if (probe.Truncated || probe.ExitCode == 0) throw new ConflictAppException(LocalizedText.Get("init.exists")); if (probe.ExitCode != 128) throw GitFailure.From(probe);
            var valid = await reader.RunLimitedAsync(root, ["check-ref-format", "--branch", branch], 1000, ct); if (valid.ExitCode != 0 || valid.Truncated) throw Invalid();
            var result = await writer.RunAsync(root, ["init", "--template=", "--initial-branch=" + branch, "--", root], ct); if (result.ExitCode != 0 || result.Truncated) throw GitFailure.From(result);
            return await inspector.InspectAsync(root, ct);
        }
        finally { gate.Release(); }
    }
    private static ValidationAppException Invalid() => new(LocalizedText.Get("init.invalid"));
}
