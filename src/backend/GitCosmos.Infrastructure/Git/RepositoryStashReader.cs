using System.Globalization;
using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.Common.Localization;
using GitCosmos.Application.Interfaces.Git;
namespace GitCosmos.Infrastructure.Git;
public class RepositoryStashReader(IBoundedGitProcessRunner reader, IGitRepositoryInspector inspector) : IRepositoryStashReader
{
    private async Task<string> Git(string root, IReadOnlyList<string> args, CancellationToken ct)
    {
        var result = await reader.RunLimitedAsync(root, args, 1_000_000, ct);
        if (result.ExitCode != 0) throw GitFailure.From(result);
        if (result.Truncated) throw Failed(); return result.Output;
    }
    private async Task<T> Locked<T>(string root, Func<Task<T>> action, CancellationToken ct)
    {
        var actual = await inspector.InspectAsync(root, ct);
        if (!actual.LocalPath.Equals(Path.TrimEndingDirectorySeparator(Path.GetFullPath(root)), StringComparison.OrdinalIgnoreCase)) throw new ValidationAppException(LocalizedText.Get("repository.invalid_path"));
        var common = (await Git(root, ["rev-parse", "--path-format=absolute", "--git-common-dir"], ct)).Trim();
        var gate = GitRepositoryMutationLock.For(common); await gate.WaitAsync(ct);
        try { return await action(); }
        finally { gate.Release(); }
    }
    public Task<GitStashList> ReadAsync(string root, CancellationToken ct) => Locked(root, () => ReadCore(root, ct), ct);
    private async Task<GitStashList> ReadCore(string root, CancellationToken ct)
    {
            // Derive ordinal references from list order: %gd can be date-based when the user's log.date is configured.
            var output = await Git(root, ["--no-pager", "stash", "list", "--no-color", "--no-show-signature", "--encoding=UTF-8", "-z", "--format=%H%x00%gs%x00%cI", "--max-count=501"], ct);
            var fields = output.Split('\0');
            if (fields[^1] != "" || (fields.Length - 1) % 3 != 0 || fields.Length > 1504) throw Failed();
            var entries = new List<GitStash>();
            for (var i = 0; i < fields.Length - 1; i += 3)
            {
                if (!GitHistoryParser.IsSha(fields[i]) || !DateTimeOffset.TryParse(fields[i + 2], CultureInfo.InvariantCulture, DateTimeStyles.None, out _)) throw Failed();
                entries.Add(new("stash@{" + (i / 3).ToString(CultureInfo.InvariantCulture) + "}", fields[i], fields[i + 1], fields[i + 2]));
            }
            return new(entries.Take(500).ToArray(), entries.Count > 500);
    }
    public Task<IReadOnlyList<GitStashFile>> ReadFilesAsync(string root, string sha, CancellationToken ct) => Locked<IReadOnlyList<GitStashFile>>(root, async () =>
    {
        if (!GitHistoryParser.IsSha(sha) || !(await ReadCore(root, ct)).Entries.Any(entry => entry.Sha.Equals(sha, StringComparison.OrdinalIgnoreCase))) throw new NotFoundAppException(LocalizedText.Get("stash.not_found"));
        var parents = (await Git(root, ["show", "--no-patch", "--no-show-signature", "--format=%P", sha], ct)).Trim().Split(' ', StringSplitOptions.RemoveEmptyEntries);
        if (parents.Length is not (2 or 3) || !parents.All(GitHistoryParser.IsSha)) throw Failed();
        var files = new List<GitStashFile>();
        foreach (var (before, after, area) in new[] { (parents[0], parents[1], "staged"), (parents[1], sha, "working") })
        {
            var diff = await Git(root, ["diff", "--no-ext-diff", "--no-textconv", "--no-color", "--no-renames", "--no-relative", "--name-status", "-z", before, after, "--"], ct);
            files.AddRange(GitHistoryParser.ParseFiles(diff).Select(file => new GitStashFile(file.Path, file.Status, area)));
        }
        if (parents.Length == 3)
        {
            var tree = await Git(root, ["ls-tree", "--full-tree", "-r", "-z", parents[2]], ct);
            if (tree.Length > 0 && tree[^1] != '\0') throw Failed();
            foreach (var row in tree.Split('\0', StringSplitOptions.RemoveEmptyEntries))
            {
                var tab = row.IndexOf('\t'); if (tab < 0) throw Failed(); var parts = row[..tab].Split(' ');
                if (parts.Length != 3 || !GitHistoryParser.IsSha(parts[2]) || parts[0] is not ("100644" or "100755" or "120000" or "160000") || parts[1] != (parts[0] == "160000" ? "commit" : "blob")) throw Failed();
                files.Add(new(row[(tab + 1)..], "A", "untracked"));
            }
        }
        if (files.Count > 10000) throw Failed(); foreach (var file in files) CommitExplorer.SafePath(root, file.Path, false);
        return files;
    }, ct);
    private static OperationFailedAppException Failed() => new(LocalizedText.Get("stash.read_failed"));
}
