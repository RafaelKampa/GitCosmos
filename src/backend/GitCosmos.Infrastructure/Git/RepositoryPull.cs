using GitCosmos.Application.Common.Localization;
using GitCosmos.Application.Interfaces.Git;

namespace GitCosmos.Infrastructure.Git;

// Called under the repository mutation lock. Never restore automatically after a failed
// integration: Git may have left a merge/rebase in progress. Keep the saved stash instead.
public static class RepositoryPull
{
    public static string[] Integrate(string strategy, string sha) => strategy switch
    {
        "rebase" => ["-c", "core.editor=true", "rebase", "--no-autostash", "--no-update-refs", "--no-rebase-merges", sha],
        "merge" => ["merge", "--ff", "--no-edit", "--no-autostash", "--no-overwrite-ignore", sha],
        _ => ["merge", "--ff-only", "--no-edit", "--no-autostash", "--no-overwrite-ignore", sha]
    };

    public static async Task<LimitedGitOutput> RunAsync(IBoundedGitProcessRunner reader, IGitMutationRunner writer,
        string path, bool autoStash, Func<Task<LimitedGitOutput>> integrate, CancellationToken ct, string operation = "pull")
    {
        string saved = "";
        if (autoStash)
        {
            var status = await reader.RunLimitedAsync(path, ["status", "--porcelain=v2", "-z", "--untracked-files=all"], 1_000_000, ct);
            if (status.ExitCode != 0 || status.Truncated) throw GitFailure.From(status);
            if (status.Output.Length > 0)
            {
                var before = await StashSha(reader, path, ct, operation);
                var stash = await writer.RunAsync(path, ["stash", "push", "--include-untracked", "-m", "GitCosmos " + operation + " " + Guid.NewGuid().ToString("N")], ct);
                if (stash.ExitCode != 0) return stash;
                saved = await StashSha(reader, path, ct, operation);
                if (saved.Length == 0 || saved == before) return Failure(LocalizedText.Get(operation+".stash_not_created"));
            }
        }
        var result = await integrate();
        if (result.ExitCode != 0)
        {
            if (saved.Length > 0) return Retained(result, saved, operation);
            var diagnostic = result.Output + "\n" + result.Error;
            if (diagnostic.Contains("would be overwritten", StringComparison.OrdinalIgnoreCase) ||
                diagnostic.Contains("cannot pull with rebase", StringComparison.OrdinalIgnoreCase) ||
                diagnostic.Contains("cannot rebase", StringComparison.OrdinalIgnoreCase))
                return result with { Error = result.Error + Environment.NewLine + LocalizedText.Get("pull.local_changes") };
            return result;
        }
        if (saved.Length == 0) return result;
        var restore = await writer.RunAsync(path, ["stash", "apply", "--index", saved], ct);
        if (restore.ExitCode != 0) return Retained(restore with { Output = result.Output + Environment.NewLine + restore.Output }, saved, operation);
        // Never drop a different stash if an external Git process changed refs/stash.
        if (await StashSha(reader, path, ct, operation) != saved) return Retained(Failure(LocalizedText.Get(operation+".stash_changed")), saved, operation);
        var drop = await writer.RunAsync(path, ["stash", "drop", "stash@{0}"], ct);
        if (drop.ExitCode != 0) return Retained(drop, saved, operation);
        return result;
    }

    private static async Task<string> StashSha(IBoundedGitProcessRunner reader, string path, CancellationToken ct, string operation)
    {
        var result = await reader.RunLimitedAsync(path, ["rev-parse", "--verify", "--quiet", "refs/stash"], 256, ct);
        if (result.Truncated || result.ExitCode is not (0 or 1)) throw GitFailure.From(result);
        if (result.ExitCode == 1) return "";
        var sha = result.Output.Trim();
        if (!GitHistoryParser.IsSha(sha)) throw GitFailure.From(Failure(LocalizedText.Get(operation+".stash_not_created")));
        return sha;
    }
    private static LimitedGitOutput Failure(string message) => new(1, "", false) { Error = message };
    private static LimitedGitOutput Retained(LimitedGitOutput result, string sha, string operation) => result with
    { Error = result.Error + Environment.NewLine + LocalizedText.Get(operation+".stash_retained") + " " + sha };
}
