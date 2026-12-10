using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.Common.Localization;
using GitCosmos.Application.Interfaces.Git;
namespace GitCosmos.Infrastructure.Git;

public class WorkspaceHistoryIndexReader(IBoundedGitProcessRunner runner, IGitRepositoryInspector inspector) : IWorkspaceHistoryIndexReader
{
    private async Task<string> Run(string path, IReadOnlyList<string> arguments, CancellationToken ct)
    {
        var result = await runner.RunLimitedAsync(path, arguments, 2_000_000, ct);
        if (result.ExitCode != 0) throw GitFailure.From(result);
        if (result.Truncated) throw new OperationFailedAppException(LocalizedText.Get("history.limit"));
        return result.Output;
    }
    private async Task<string[]> Tips(string path, CancellationToken ct)
    {
        var refs = await Run(path, ["for-each-ref", "--format=%(if:equals=commit)%(objecttype)%(then)%(objectname)%(else)%(if:equals=commit)%(*objecttype)%(then)%(*objectname)%(end)%(end)", "refs/heads", "refs/remotes", "refs/tags"], ct);
        var head = await runner.RunLimitedAsync(path, ["rev-parse", "--verify", "--quiet", "HEAD^{commit}"], 256, ct);
        if (head.ExitCode is not (0 or 1)) throw GitFailure.From(head);
        if (head.Truncated) throw new OperationFailedAppException(LocalizedText.Get("history.limit"));
        return (refs + "\n" + (head.ExitCode == 0 ? head.Output : "")).Split(['\r', '\n'], StringSplitOptions.RemoveEmptyEntries)
            .Select(value => value.Trim()).Where(GitHistoryParser.IsSha).Distinct(StringComparer.Ordinal).Order(StringComparer.Ordinal).ToArray();
    }
    public async Task<HistoryIndexDelta> ReadAsync(string path, string[] previousTips, CancellationToken ct)
    {
        var root = await inspector.InspectAsync(path, ct);
        if (!string.Equals(root.LocalPath, Path.TrimEndingDirectorySeparator(Path.GetFullPath(path)), StringComparison.OrdinalIgnoreCase))
            throw new ValidationAppException(LocalizedText.Get("dashboard.root_changed"));
        var tips = await Tips(path, ct);
        if (tips.SequenceEqual(previousTips)) return new(tips, "", false, []);
        var rebuild = previousTips.Length == 0 || tips.Length == 0;
        if (!rebuild)
        {
            // Detect removed ancestry (reset/rebase/deleted branches), including objects already pruned.
            var ancestry = await runner.RunLimitedAsync(path, ["rev-list", "--max-count=1", .. previousTips, "--not", .. tips, "--"], 512, ct);
            rebuild = ancestry.ExitCode != 0 || ancestry.Truncated || ancestry.Output.Trim().Length != 0;
        }
        var commits = new List<GitCommit>();
        if (tips.Length > 0)
        {
            for (var offset = 0; ; offset += 100)
            {
                var output = await Run(path, ["log", "--date-order", "--no-color", "--no-show-signature", "--no-notes", "--encoding=UTF-8", "--decorate=full", "-z", "--format=" + GitHistoryParser.Format,
                    "--skip=" + offset, "--max-count=100", .. tips, .. (rebuild ? Array.Empty<string>() : new[] { "--not" }.Concat(previousTips)), "--"], ct);
                var page = GitHistoryParser.ParseCommits(output); commits.AddRange(page);
                if (page.Count < 100) break;
            }
        }
        var after = await Tips(path, ct);
        if (!tips.SequenceEqual(after)) throw new ConflictAppException(LocalizedText.Get("history.changed"));
        return new(tips, commits.FirstOrDefault()?.Sha ?? "", rebuild, commits);
    }
}
