using System.Security.Cryptography;
using System.Text;
using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.Common.Localization;
using GitCosmos.Application.Interfaces.Git;

namespace GitCosmos.Infrastructure.Git;

public class RepositoryHistoryReader(IBoundedGitProcessRunner runner, IGitRepositoryInspector inspector) : IRepositoryHistoryReader
{
    private static readonly SemaphoreSlim Slots = new(2, 2);
    private const int MetadataLimit = 2_000_000;
    private const int DiffLimit = RepositoryChangesReader.MaximumDiffCharacters;

    private async Task<T> ReadAsync<T>(string path, Func<Task<T>> read, CancellationToken cancellationToken)
    {
        await Slots.WaitAsync(cancellationToken);
        try
        {
            var root = await inspector.InspectAsync(path, cancellationToken);
            if (!string.Equals(root.LocalPath, Path.TrimEndingDirectorySeparator(Path.GetFullPath(path)), StringComparison.OrdinalIgnoreCase))
                throw new ValidationAppException(LocalizedText.Get("dashboard.root_changed"));
            return await read();
        }
        finally { Slots.Release(); }
    }

    private async Task<string> RunAsync(string path, IReadOnlyList<string> args, CancellationToken cancellationToken)
    {
        var result = await runner.RunLimitedAsync(path, args, MetadataLimit, cancellationToken);
        if (result.ExitCode != 0) throw GitFailure.From(result);
        if (result.Truncated) throw new OperationFailedAppException(LocalizedText.Get("history.limit"));
        return result.Output;
    }

    private async Task<string> SnapshotAsync(string path, CancellationToken cancellationToken)
    {
        var refs = await RunAsync(path, ["for-each-ref", "--format=%(refname)%00%(objectname)%00"], cancellationToken);
        var head = await runner.RunLimitedAsync(path, ["rev-parse", "--verify", "--quiet", "HEAD"], 256, cancellationToken);
        if (head.Truncated) throw new OperationFailedAppException(LocalizedText.Get("history.limit"));
        if (head.ExitCode is not (0 or 1)) throw GitFailure.From(head);
        var symbolic = await runner.RunLimitedAsync(path, ["symbolic-ref", "--quiet", "HEAD"], 32768, cancellationToken);
        if (symbolic.Truncated) throw new OperationFailedAppException(LocalizedText.Get("history.limit"));
        if (symbolic.ExitCode is not (0 or 1)) throw GitFailure.From(symbolic);
        return Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(refs + "\0HEAD\0" + head.Output + "\0" + symbolic.Output)));
    }

    private async Task<IReadOnlyList<GitCommit>> StashesAsync(string path, CancellationToken ct)
    {
        var stashFormat = GitHistoryParser.Format.Replace("%s", "%gs", StringComparison.Ordinal).Replace("%B", "%gs", StringComparison.Ordinal);
        var output = await RunAsync(path, ["stash", "list", "--no-color", "--no-show-signature", "--no-notes", "--encoding=UTF-8", "-z", "--format=" + stashFormat, "--max-count=501"], ct);
        var commits = GitHistoryParser.ParseCommits(output);
        if (commits.Count > 500) throw new OperationFailedAppException(LocalizedText.Get("history.limit"));
        if (commits.Any(commit => commit.Parents.Count is not (2 or 3))) throw new OperationFailedAppException(LocalizedText.Get("history.failed"));
        return commits.Select((commit, index) => commit with { StashReference = "stash@{" + index.ToString(System.Globalization.CultureInfo.InvariantCulture) + "}" }).ToArray();
    }
    private static GitCommit PresentStash(GitCommit commit, IEnumerable<GitCommit> stashes)
    {
        var references = string.Join(", ", stashes.Where(stash => stash.Sha == commit.Sha).Select(stash => stash.StashReference));
        var label = stashes.First(stash => stash.Sha == commit.Sha);
        return commit with { Parents = commit.Parents.Take(1).ToArray(), Refs = references, StashReference = references, Subject = label.Subject, Message = label.Message };
    }

    public Task<GitHistoryPage> ReadAsync(string localPath, int page, int pageSize, string? snapshot, CancellationToken cancellationToken = default) =>
        ReadFilteredAsync(localPath, page, pageSize, snapshot, null, null, cancellationToken);

    public Task<GitHistoryPage> ReadFilteredAsync(string localPath, int page, int pageSize, string? snapshot, string? branch, string? search, CancellationToken cancellationToken = default) => ReadOrderedAsync(localPath,page,pageSize,snapshot,branch,search,"topological",cancellationToken);
    public Task<GitHistoryPage> ReadOrderedAsync(string localPath, int page, int pageSize, string? snapshot, string? branch, string? search, string order, CancellationToken cancellationToken) =>
        ReadAsync(localPath, async () =>
        {
            search = search?.Trim();
            string Scoped(string value) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(value + "\0" + branch + "\0" + search + "\0" + order)));
            var stashes = await StashesAsync(localPath, cancellationToken);
            string StashSnapshot(IReadOnlyList<GitCommit> entries) => string.Join('\0', entries.Select(entry => entry.Sha));
            var stashSnapshot = StashSnapshot(stashes);
            var before = Scoped(await SnapshotAsync(localPath, cancellationToken) + "\0" + stashSnapshot);
            if (snapshot != null && !string.Equals(before, snapshot, StringComparison.OrdinalIgnoreCase)) throw Changed();
            List<string> revisions = ["--all", .. stashes.Select(stash => stash.Sha).Distinct()];
            if (!string.IsNullOrEmpty(branch))
            {
                var valid = await runner.RunLimitedAsync(localPath, ["check-ref-format", "refs/heads/" + branch], 256, cancellationToken);
                if (valid.ExitCode != 0 || valid.Truncated) throw new ValidationAppException(LocalizedText.Get("history.invalid"));
                var tip = await runner.RunLimitedAsync(localPath, ["rev-parse", "--verify", "--quiet", "--end-of-options", "refs/heads/" + branch + "^{commit}"], 256, cancellationToken);
                if (tip.ExitCode != 0 || tip.Truncated || !GitHistoryParser.IsSha(tip.Output.Trim())) throw new NotFoundAppException(LocalizedText.Get("branch.missing"));
                revisions = [tip.Output.Trim()];
            }
            var matches = new List<GitCommit>();
            var searching = !string.IsNullOrEmpty(search); var scanning = searching || stashes.Count > 0;
            var offset = scanning ? 0 : page * pageSize;
            var skipMatches = scanning ? page * pageSize : 0;
            var internalStashCommits = stashes.SelectMany(stash => stash.Parents.Skip(1)).ToHashSet(StringComparer.OrdinalIgnoreCase);
            while (true)
            {
                cancellationToken.ThrowIfCancellationRequested();
                var count = scanning ? 200 : pageSize + 1;
                var output = await RunAsync(localPath,
                    ["log", ..order=="firstParent"?new[]{"--first-parent"}:Array.Empty<string>(), "--single-worktree", order=="date"?"--date-order":"--topo-order", "--no-color", "--no-show-signature", "--no-notes", "--encoding=UTF-8", "--decorate=full", "-z",
                        "--format=" + GitHistoryParser.Format, "--skip=" + offset, "--max-count=" + count, .. revisions, "--"], cancellationToken);
                var commits = GitHistoryParser.ParseCommits(output);
                foreach (var commit in commits)
                {
                    if (internalStashCommits.Contains(commit.Sha)) continue;
                    var presented = stashes.Any(stash => stash.Sha == commit.Sha) ? PresentStash(commit, stashes) : commit;
                    if (searching && !presented.Sha.StartsWith(search!, StringComparison.OrdinalIgnoreCase) && !presented.Message.Contains(search!, StringComparison.OrdinalIgnoreCase) && !presented.Subject.Contains(search!, StringComparison.OrdinalIgnoreCase)) continue;
                    if (skipMatches > 0) { skipMatches--; continue; }
                    matches.Add(order=="firstParent"?presented with{Parents=presented.Parents.Take(1).ToArray()}:presented);
                    if (matches.Count > pageSize) break;
                }
                if (!scanning || matches.Count > pageSize || commits.Count < count) break;
                offset += count;
                if (offset >= 10000) throw new OperationFailedAppException(LocalizedText.Get("history.search_limit"));
            }
            if (before != Scoped(await SnapshotAsync(localPath, cancellationToken) + "\0" + StashSnapshot(await StashesAsync(localPath, cancellationToken)))) throw Changed();
            return new GitHistoryPage(matches.Take(pageSize).ToArray(), before, matches.Count > pageSize);
        }, cancellationToken);

    public Task<GitCommitDetails> ReadCommitAsync(string localPath, string sha, CancellationToken cancellationToken = default) =>
        ReadAsync(localPath, () => ReadCommitCoreAsync(localPath, sha, cancellationToken), cancellationToken);

    private async Task<GitCommitDetails> ReadCommitCoreAsync(string path, string sha, CancellationToken cancellationToken)
    {
        if (!GitHistoryParser.IsSha(sha)) throw new ValidationAppException(LocalizedText.Get("history.invalid"));
        var result = await runner.RunLimitedAsync(path,
            ["show", "--no-patch", "--no-color", "--no-show-signature", "--no-notes", "--encoding=UTF-8", "--decorate=full", "-z", "--format=" + GitHistoryParser.Format, sha, "--"], MetadataLimit, cancellationToken);
        if (result.ExitCode != 0) throw new NotFoundAppException(LocalizedText.Get("history.not_found"));
        if (result.Truncated) throw new OperationFailedAppException(LocalizedText.Get("history.limit"));
        var commits = GitHistoryParser.ParseCommits(result.Output);
        if (commits.Count != 1 || !commits[0].Sha.Equals(sha, StringComparison.OrdinalIgnoreCase))
            throw new NotFoundAppException(LocalizedText.Get("history.not_found"));
        var commit = commits[0];
        var stashes = await StashesAsync(path, cancellationToken);
        if (stashes.Any(stash => stash.Sha == sha)) { var presented = PresentStash(commit, stashes); commit = commit with { Refs = presented.Refs, StashReference = presented.StashReference, Subject = presented.Subject, Message = presented.Message }; }
        var files = await RunAsync(path, [.. DiffArguments(commit), "--name-status", "-z", "--"], cancellationToken);
        var changes = GitHistoryParser.ParseFiles(files).ToList();
        if (commit.StashReference is not null)
        {
            var indexed = await RunAsync(path, [.. DiffArguments(commit with { Sha = commit.Parents[1] }), "--name-status", "-z", "--"], cancellationToken);
            changes.AddRange(GitHistoryParser.ParseFiles(indexed).Where(file => !changes.Any(existing => existing.Path == file.Path)).Select(file => file with { SourceSha = commit.Parents[1], SourceBaseSha = commit.Parents[0] }));
        }
        if (commit.StashReference is not null && commit.Parents.Count == 3)
        {
            var untracked = await RunAsync(path, [.. DiffArguments(commit with { Sha = commit.Parents[2], Parents = [] }), "--name-status", "-z", "--"], cancellationToken);
            changes.AddRange(GitHistoryParser.ParseFiles(untracked).Where(file => !changes.Any(existing => existing.Path == file.Path)).Select(file => file with { SourceSha = commit.Parents[2] }));
        }
        return new(commit, changes);
    }

    private static List<string> DiffArguments(GitCommit commit) =>
        ["--literal-pathspecs", "diff-tree", "--root", "--no-commit-id", "-r", "--no-ext-diff", "--no-textconv", "--no-color",
            "--no-relative", "--no-exit-code", "--no-quiet", "--submodule=short", "--find-renames",
            .. commit.Parents.Take(1), commit.Sha];

    public Task<GitFileDiff> ReadDiffAsync(string localPath, string sha, string path, CancellationToken cancellationToken = default) =>
        ReadAsync(localPath, async () =>
        {
            var details = await ReadCommitCoreAsync(localPath, sha, cancellationToken);
            var file = details.Files.FirstOrDefault(x => x.Path == path) ?? throw new NotFoundAppException(LocalizedText.Get("history.not_found"));
            // Only paths reported by this immutable commit are accepted. No filesystem reads.
            var paths = new List<string> { file.Path };
            if (file.OriginalPath != null) paths.Add(file.OriginalPath);
            var args = DiffArguments(file.SourceSha is null ? details.Commit : details.Commit with { Sha = file.SourceSha, Parents = file.SourceBaseSha is null ? [] : [file.SourceBaseSha] });
            var numbers = await runner.RunLimitedAsync(localPath, [.. args, "--numstat", "-z", "--", .. paths], DiffLimit, cancellationToken);
            if (numbers.ExitCode != 0) throw GitFailure.From(numbers);
            if (numbers.Truncated) return new GitFileDiff(path, "working", "tooLarge", "");
            if (numbers.Output.StartsWith("-\t-\t", StringComparison.Ordinal)) return new GitFileDiff(path, "working", "binary", "");
            var patch = await runner.RunLimitedAsync(localPath, [.. args, "--patch", "--unified=3", "--", .. paths], DiffLimit, cancellationToken);
            if (patch.ExitCode != 0) throw GitFailure.From(patch);
            if (patch.Truncated || patch.Output.Count(x => x == '\n') > 4000) return new GitFileDiff(path, "working", "tooLarge", "");
            return new GitFileDiff(path, "working", patch.Output.Length == 0 ? "empty" : "text", patch.Output);
        }, cancellationToken);

    private static ConflictAppException Changed() => new(LocalizedText.Get("history.changed"));
}
