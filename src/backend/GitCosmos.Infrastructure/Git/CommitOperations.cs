using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.Common.Localization;
using GitCosmos.Application.DTOs.Requests.Repository;
using GitCosmos.Application.Interfaces.Git;

namespace GitCosmos.Infrastructure.Git;

public class CommitOperations(IBoundedGitProcessRunner reader, IGitMutationRunner writer)
{
    public static bool Handles(string operation) => operation.StartsWith("commit", StringComparison.Ordinal) || operation is "stashApply" or "stashRename" or "stashDelete";
    private async Task<string> Read(string root, IReadOnlyList<string> args, CancellationToken token)
    { var value = await reader.RunLimitedAsync(root, args, 2_000_000, token); if (value.ExitCode != 0 || value.Truncated) throw GitFailure.From(value); return value.Output; }
    private async Task<string> Sha(string root, string value, CancellationToken token)
    { var sha = (await Read(root, ["rev-parse", "--verify", "--end-of-options", value + "^{commit}"], token)).Trim(); if (!GitHistoryParser.IsSha(sha)) throw Invalid(); return sha; }
    private async Task<string[]> Stashes(string root, CancellationToken token, int limit = 501)
    { var fields = (await Read(root, ["stash", "list", "--no-color", "--no-show-signature", "--encoding=UTF-8", "-z", "--format=%H%x00%gs", "--max-count=" + limit], token)).Split('\0'); if (fields[^1] != "" || (fields.Length - 1) % 2 != 0 || fields.Where((_, index) => index < fields.Length - 1 && index % 2 == 0).Any(value => !GitHistoryParser.IsSha(value))) throw Invalid(); return fields[..^1]; }
    public async Task<CommitActionContext> ContextAsync(string root, string sha, CancellationToken token)
    {
        if (!GitHistoryParser.IsSha(sha)) throw Invalid(); sha = await Sha(root, sha, token);
        var headResult = await reader.RunLimitedAsync(root, ["rev-parse", "--verify", "HEAD"], 256, token);
        if (headResult.Truncated || headResult.ExitCode is not (0 or 1 or 128) || headResult.ExitCode == 0 && !GitHistoryParser.IsSha(headResult.Output.Trim())) throw GitFailure.From(headResult);
        var head = headResult.ExitCode == 0 ? headResult.Output.Trim() : "";
        var branch = await reader.RunLimitedAsync(root, ["symbolic-ref", "--quiet", "--short", "HEAD"], 32768, token);
        if (branch.Truncated || branch.ExitCode is not (0 or 1)) throw GitFailure.From(branch);
        var lineage = (await Read(root, ["rev-list", "--parents", "-1", sha], token)).Trim().Split(' ', StringSplitOptions.RemoveEmptyEntries);
        if (lineage.Length == 0 || lineage[0] != sha) throw Invalid();
        var parents = lineage.Skip(1).ToArray();
        if (parents.Any(parent => !GitHistoryParser.IsSha(parent))) throw Invalid();
        var ancestor = false;
        if (head.Length > 0) { var result = await reader.RunLimitedAsync(root, ["merge-base", "--is-ancestor", sha, head], 256, token); if (result.Truncated || result.ExitCode is not (0 or 1)) throw GitFailure.From(result); ancestor = result.ExitCode == 0; }
        var stashes = await Stashes(root, token); string? reference = null;
        for (var index = 0; index + 1 < stashes.Length; index += 2) if (stashes[index] == sha) { reference = "stash@{" + index / 2 + "}"; break; }
        string? origin = null;
        if (reference is not null)
        {
            var subject = (await Read(root, ["show", "--no-patch", "--no-show-signature", "--format=%s", sha], token)).Trim();
            var match = Regex.Match(subject, @"^(?:WIP on|On) ([^:\r\n]+):");
            if (match.Success && match.Groups[1].Value != "(no branch)" && match.Groups[1].Value != "HEAD") origin = match.Groups[1].Value;
        }
        return new(sha, head, branch.Output.Trim(), ancestor, parents, reference) { SourceBranch = origin };
    }
    private async Task<CommitActionContext> ContextForRequest(string root, RepositoryBranchRequest request, CancellationToken token)
    {
        var context = await ContextAsync(root, request.Name, token);
        if (!request.Operation.StartsWith("stash", StringComparison.Ordinal) || request.Upstream.Length == 0) return context;
        var match = Regex.Match(request.Upstream, @"^stash@\{([0-9]+)\}$");
        var values = await Stashes(root, token);
        if (!match.Success || !int.TryParse(match.Groups[1].Value, out var index) || index > 500 || index * 2 >= values.Length || values[index * 2] != context.Sha) throw new ConflictAppException(LocalizedText.Get("edit.stale"));
        return context with { StashReference = request.Upstream };
    }
    public async Task<string> PatchAsync(string root, CommitActionQuery request, CancellationToken token)
    {
        var context = await ContextAsync(root, request.Sha, token);
        if (request.Local)
        {
            var path = request.Path ?? ""; if (path.Length > 0) RepositoryGroupOperations.RelativePath(root, path, false);
            return await Read(root, ["diff", "--no-ext-diff", "--no-textconv", "--binary", context.Sha, "--", .. (path.Length > 0 ? new[] { ":(literal)" + path } : Array.Empty<string>())], token);
        }
        return context.StashReference is not null ? await Read(root, ["stash", "show", "--include-untracked", "--no-ext-diff", "--no-textconv", "--binary", "--patch", context.Sha], token)
            : context.Parents.Count > 0 ? await Read(root, ["diff", "--no-ext-diff", "--no-textconv", "--binary", context.Parents[0], context.Sha, "--"], token)
            : await Read(root, ["show", "--format=", "--root", "--binary", "--no-ext-diff", "--no-textconv", context.Sha, "--"], token);
    }
    public async Task<IReadOnlyList<GitCommitFile>> ComparisonAsync(string root, string sha, CancellationToken token) => GitHistoryParser.ParseFiles(await Read(root, ["diff", "--no-ext-diff", "--no-textconv", "--name-status", "-z", await Sha(root, sha, token), "--"], token));
    public async Task<RepositoryBranchPlan> PrepareAsync(string root, RepositoryBranchRequest request, CancellationToken token)
    {
        if (!Handles(request.Operation) || request.IsRemote) throw Invalid();
        var context = await ContextForRequest(root, request, token);
        if (request.Operation == "stashApply" && request.ExpectedCurrentBranch is not null && request.ExpectedCurrentBranch != context.CurrentBranch) throw new ConflictAppException(LocalizedText.Get("edit.stale"));
        var state = await Read(root, ["status", "--porcelain=v2", "-z", "--untracked-files=all"], token);
        if(request.Operation=="commitCreate")BranchCreation.Validate(request,state.Length>0);
        var gitDir = (await Read(root, ["rev-parse", "--absolute-git-dir"], token)).Trim();
        if (new[] { "MERGE_HEAD", "rebase-merge", "rebase-apply", "CHERRY_PICK_HEAD", "REVERT_HEAD", "BISECT_LOG" }.Any(name => Path.Exists(Path.Combine(gitDir, name)))) throw new ConflictAppException(LocalizedText.Get("edit.in_progress"));
        var rewrites = request.Operation is "commitReset" or "commitRebase" or "commitInteractiveRebase" or "commitReword" or "commitEdit" or "commitSquash" or "commitFixup" or "commitDrop";
        // Stash apply can preserve unrelated local changes; Git diagnoses overlapping files itself.
        if (request.Operation is not ("commitCreate" or "commitTag" or "stashApply" or "stashRename" or "stashDelete") && state.Length > 0 && !(request.Operation == "commitRebase" && request.AutoStash)) throw new ConflictAppException(LocalizedText.Get("branch.checkout_blocked"));
        if (rewrites && context.CurrentBranch.Length == 0) throw Invalid();
        if (request.Operation.StartsWith("stash", StringComparison.Ordinal) && context.StashReference is null) throw new NotFoundAppException(LocalizedText.Get("stash.not_found"));
        var target = context.Sha; IReadOnlyList<RebaseCommit> commits = [];
        bool? canApply = null;
        if (request.Operation is "commitCherryPick" or "commitRevert" && context.Head.Length > 0 && context.Parents.Count > 0)
        {
            var pickParentIndex = context.Parents.Count == 1 ? 0 : int.TryParse(request.Destination, out var number) && number >= 1 && number <= context.Parents.Count ? number - 1 : -1;
            if (pickParentIndex >= 0) { var reverting = request.Operation == "commitRevert"; var preview = await reader.RunLimitedAsync(root, ["merge-tree", "--write-tree", "--no-messages", "--merge-base=" + (reverting ? context.Sha : context.Parents[pickParentIndex]), context.Head, reverting ? context.Parents[pickParentIndex] : context.Sha], 200_000, token); if (!preview.Truncated && preview.ExitCode is 0 or 1) canApply = preview.ExitCode == 0; }
        }
        var publishHash = request.Operation == "commitTag" && request.PublishTag ? await TagPublication.Validate(reader, root, request.Remote, token) : "";
        if (request.Operation is "commitCreate" or "commitTag")
        {
            var prefix = request.Operation == "commitCreate" ? "refs/heads/" : "refs/tags/";
            var valid = await reader.RunLimitedAsync(root, ["check-ref-format", prefix + request.NewName], 256, token); if (valid.Truncated || valid.ExitCode != 0) throw Invalid();
            if ((await Read(root, ["for-each-ref", "--format=%(refname)", prefix + request.NewName], token)).Split('\n').Any(item => item.TrimEnd('\r') == prefix + request.NewName)) throw new ConflictAppException(LocalizedText.Get(request.Operation == "commitTag" ? "tag.exists" : "branch.exists"));
        }
        if (request.Operation == "commitReset" && (request.Destination is not ("soft" or "mixed" or "hard") || request.Confirmation != context.Sha)) throw Invalid();
        if (request.Operation is "commitCherryPick" or "commitRevert" && context.Parents.Count > 1 && (!int.TryParse(request.Destination, out var parent) || parent < 1 || parent > context.Parents.Count)) throw Invalid();
        if (request.Operation == "stashRename" && (string.IsNullOrWhiteSpace(request.Message) || request.Message.Length > 200 || request.Message.Any(char.IsControl))) throw Invalid();
        if (request.Operation is "commitInteractiveRebase" or "commitReword" or "commitEdit" or "commitSquash" or "commitFixup" or "commitDrop")
        {
            if (request.Operation != "commitInteractiveRebase" && !context.IsAncestor) throw Invalid();
            target = request.Operation == "commitInteractiveRebase" ? context.Sha : context.Parents.FirstOrDefault() ?? "--root";
            if (request.Operation is "commitSquash" or "commitFixup") { if (context.Parents.Count != 1) throw Invalid(); var parentContext = await ContextAsync(root, context.Parents[0], token); if (parentContext.Parents.Count > 1) throw Invalid(); target = parentContext.Parents.FirstOrDefault() ?? "--root"; }
            var range = GitHistoryParser.ParseCommits(await Read(root, ["log", "--reverse", "--topo-order", "--no-show-signature", "--no-notes", "--encoding=UTF-8", "-z", "--format=" + GitHistoryParser.Format, "--max-count=201", target == "--root" ? context.Head : target + ".." + context.Head, "--"], token));
            if (range.Count is 0 or > 200 || range.Any(item => item.Parents.Count > 1)) throw new ValidationAppException(LocalizedText.Get("branch.rebase_range"));
            commits = range.Select(item => new RebaseCommit(item.Sha, item.Subject, item.Author, item.AuthoredAt)).ToArray();
            if (request.Steps is not null && (request.Steps.Length != commits.Count || request.Steps.Select(step => step.Sha).Distinct().Count() != commits.Count || request.Steps.Any(step => !commits.Any(item => item.Sha == step.Sha)) || request.Steps.All(step => step.Action == "drop") || request.Steps.First(step => step.Action != "drop").Action is "squash" or "fixup")) throw Invalid();
            if (request.Operation == "commitReword" && string.IsNullOrWhiteSpace(request.Message)) throw Invalid();
        }
        var refs = await Read(root, ["for-each-ref", "--format=%(refname)%00%(objectname)"], token); var index = await Read(root, ["ls-files", "--stage", "-z"], token); var stashes = await Stashes(root, token);
        var discardState=request.Operation=="commitCreate" ? await BranchCreation.DiscardStateAsync(reader,root,request,token) : "";
        string Fingerprint(RepositoryBranchRequest value) => JsonSerializer.Serialize(new { Profile = GitCosmos.Application.Common.Profiles.GitProfileExecution.Fingerprint,  Root = root, Request = value, context, State = state, Refs = refs, Index = index, DiscardState=discardState, Stashes = stashes, Target = target, Commits = commits });
        var fingerprint = Fingerprint(request) + publishHash;
        return new(Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(fingerprint))), request.Operation, request.Name, request.NewName, context.Sha)
        { HasLocalChanges=state.Length>0, ParentCount = context.Parents.Count, StashReference = context.StashReference, SourceBranch = context.SourceBranch, CurrentBranch = context.CurrentBranch, Head = context.Head, Target = target, StateToken = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(Fingerprint(request with { Steps = null, UpdateRefs = false, BackupBranch = false })))), RewritesHistory = rewrites, Commits = commits, CanMerge = canApply, PublishTargetHash = publishHash, Published = rewrites && (await Read(root, ["for-each-ref", "--contains=" + context.Head, "--format=%(refname)", "refs/remotes/"], token)).Trim().Length > 0 };
    }
    public async Task<string> ExecuteAsync(string root, RepositoryBranchRequest request, RepositoryBranchPlan plan, CancellationToken token)
    {
        if(request.Operation=="commitCreate"){await BranchCreation.ExecuteAsync(reader,writer,root,request,plan,token);return plan.Sha;}
        if (plan.Commits.Count > 0)
        {
            var action = request.Operation switch { "commitReword" => "reword", "commitEdit" => "edit", "commitSquash" => "squash", "commitFixup" => "fixup", "commitDrop" => "drop", _ => "pick" };
            var steps = request.Operation == "commitInteractiveRebase" ? request.Steps ?? throw Invalid() : plan.Commits.Select(commit => new RebaseStep(commit.Sha, commit.Sha == plan.Sha ? action : "pick")).ToArray();
            if (steps.All(step => step.Action == "drop")) throw Invalid();
            return await InteractiveRebase.ExecuteAsync(root, plan.Target, steps, writer, token, request.Operation == "commitReword" ? request.Message : null, request.UpdateRefs, request.BackupBranch ? plan.Head : null, (await Read(root, ["rev-parse", "--absolute-git-dir"], token)).Trim(), RepositoryCommandPreview.BackupReference(plan));
        }
        var context = await ContextForRequest(root, request, token);
        string[] mainline = context.Parents.Count > 1 ? ["-m", request.Destination] : [];
        string[] args = RepositoryCommandArguments.Commit(request, context, mainline);
        LimitedGitOutput result;
        string? renamedStashSha = null;
        if (request.Operation == "stashRename")
        {
            var tree = (await Read(root, ["show", "-s", "--format=%T", context.Sha], token)).Trim();
            if (!GitHistoryParser.IsSha(tree)) throw Invalid();
            var create = new List<string> { "commit-tree", tree };
            foreach (var parent in context.Parents) { create.Add("-p"); create.Add(parent); }
            create.Add("-m"); create.Add(request.Message);
            renamedStashSha = (await Read(root, create, token)).Trim();
            if (!GitHistoryParser.IsSha(renamedStashSha)) throw Invalid();
            var label = "On " + (context.CurrentBranch.Length > 0 ? context.CurrentBranch : "HEAD") + ": " + request.Message;
            result = await writer.RunAsync(root, ["stash", "store", "-m", label, renamedStashSha], token);
        }
        else result = await writer.RunAsync(root, args, token);
        if (result.ExitCode != 0) throw GitFailure.From(result);
        if (request.Operation == "stashApply" && request.DropStashAfterApply)
        {
            var currentStashes = await Stashes(root, token);
            var stashIndex = int.Parse(context.StashReference![7..^1], System.Globalization.CultureInfo.InvariantCulture);
            var entry = stashIndex * 2;
            if (entry >= currentStashes.Length || currentStashes[entry] != context.Sha) throw new ConflictAppException(LocalizedText.Get("edit.stale"));
            var drop = await writer.RunAsync(root, ["stash", "drop", "stash@{" + (entry / 2) + "}"], token);
            if (drop.ExitCode != 0) throw GitFailure.From(drop);
        }
        if (request.Operation == "commitTag" && request.PublishTag) await TagPublication.PublishCreated(reader, writer, root, request.Remote, request.NewName, plan.PublishTargetHash, token);
        if (request.Operation == "stashRename")
        {
            var original = int.Parse(context.StashReference![7..^1], System.Globalization.CultureInfo.InvariantCulture);
            var values = await Stashes(root, token, 502); if (values.Length < (original + 2) * 2 || values[0] != renamedStashSha || values[(original + 1) * 2] != context.Sha) throw new ConflictAppException(LocalizedText.Get("edit.stale"));
            var drop = await writer.RunAsync(root, ["stash", "drop", "stash@{" + (original + 1) + "}"], token); if (drop.ExitCode != 0) throw GitFailure.From(drop);
        }
        if(request.UpdateSubmodulesAfterCheckout && (request.Operation=="commitCheckout" || request.Operation=="commitCreate"&&request.CheckoutAfterCreate))await CheckoutSubmodules.UpdateAsync(writer,root,token);
        return context.Sha;
    }
    private static ValidationAppException Invalid() => new(LocalizedText.Get("branch.invalid"));
}
