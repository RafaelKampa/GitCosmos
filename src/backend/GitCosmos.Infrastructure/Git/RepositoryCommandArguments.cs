using GitCosmos.Application.DTOs.Requests.Repository;
using GitCosmos.Application.Interfaces.Git;
using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.Common.Localization;
namespace GitCosmos.Infrastructure.Git;
// Shared by execution and the read-only command preview.
public static class RepositoryCommandArguments
{
    public static List<string> Branch(RepositoryBranchRequest request, RepositoryBranchPlan plan, string remoteBranch)
    {
        return request.Operation switch
        {
            "create" => ["branch", "--no-track", "--no-recurse-submodules", "--", request.NewName, plan.Sha],
            "checkoutRemote" when plan.Target.Length > 0 => ["switch", "--no-guess", "--no-overwrite-ignore", "--no-recurse-submodules", "--", plan.Target],
            "checkoutRemote" => ["switch", "--no-guess", "--no-overwrite-ignore", "--no-recurse-submodules", "--track", "-c", request.NewName, "--", "refs/remotes/" + request.Name],
            "worktree" when request.IsRemote => ["worktree", "add", "--track", "-b", request.NewName, "--", plan.Target, "refs/remotes/" + request.Name],
            "worktree" when request.NewName.Length > 0 => ["worktree", "add", "--no-track", "-b", request.NewName, "--", plan.Target, plan.Sha],
            "worktree" => ["worktree", "add", "--", plan.Target, request.Name],
            "fastForward" when plan.CurrentBranch == request.Name => ["merge", "--ff-only", "--no-edit", "--no-autostash", "--no-overwrite-ignore", plan.TargetSha],
            "fastForward" => ["update-ref", "-m", "GitCosmos fast-forward", "refs/heads/" + request.Name, plan.TargetSha, plan.Sha],
            "merge" => ["merge", request.MergeOption switch { "default" => "--ff", "noFastForward" => "--no-ff", "fastForwardOnly" => "--ff-only", "squash" => "--squash", _ => throw Invalid() }, "--no-edit", "--no-autostash", "--no-overwrite-ignore", plan.Sha],
            "rebase" => ["-c", "core.editor=true", "rebase", request.AutoStash ? "--autostash" : "--no-autostash", "--no-update-refs", "--no-rebase-merges", plan.Sha],
            "tag" when request.AnnotatedTag || request.Message.Length > 0 => ["tag", "-a", "-m", request.Message.Length > 0 ? request.Message : request.NewName, "--", request.NewName, plan.Sha],
            "tag" => ["tag", "--", request.NewName, plan.Sha],
            "setUpstream" => ["branch", "--set-upstream-to=" + plan.Target, "--", request.Name],
            "unsetUpstream" => ["branch", "--unset-upstream", "--", request.Name],
            "push" => ["push", request.ForcePush ? "--force-with-lease=refs/heads/" + remoteBranch + ":" + plan.TargetSha : "--no-force", "--no-mirror", "--no-follow-tags", .. request.PushAllTags ? new[] { "--tags" } : Array.Empty<string>(), "--recurse-submodules=no", "--", plan.Target, plan.Sha + ":refs/heads/" + remoteBranch],
            // The lease is only a compare-and-swap guard on the explicitly reviewed remote deletion.
            "deleteRemote" => ["push", "--no-mirror", "--no-follow-tags", "--recurse-submodules=no", "--force-with-lease=refs/heads/" + remoteBranch + ":" + plan.Sha, "--", plan.Target, ":refs/heads/" + remoteBranch],
            "pull" => ["pull", .. request.PullStrategy switch { "merge" => new[] { "--no-rebase", "--no-edit" }, "rebase" => new[] { "--rebase" }, _ => new[] { "--ff-only", "--no-rebase" } }, "--no-autostash", "--no-recurse-submodules", "--", plan.Target, "refs/heads/" + remoteBranch],
            "fetch" => ["fetch", "--no-tags", "--no-recurse-submodules", "--", plan.Target, "refs/heads/*:refs/remotes/" + plan.Target + "/*"],
            _ => []
        };
    }
    public static string[] Commit(RepositoryBranchRequest request, CommitActionContext context, string[] mainline)
    {
        return request.Operation switch
        {
            "commitCreate" when request.CheckoutAfterCreate => ["switch", "--no-guess", "--no-overwrite-ignore", "--no-recurse-submodules", "-c", request.NewName, "--", context.Sha],
            "commitCreate" => ["branch", "--no-track", "--", request.NewName, context.Sha],
            "commitTag" => ["tag", .. request.AnnotatedTag || request.Message.Length > 0 ? new[] { "-a", "-m", request.Message.Length > 0 ? request.Message : request.NewName } : Array.Empty<string>(), "--", request.NewName, context.Sha],
            "commitCheckout" => ["switch", "--detach", "--no-overwrite-ignore", "--no-recurse-submodules", context.Sha],
            "commitCherryPick" => ["-c", "core.editor=true", "cherry-pick", .. request.NoCommit ? new[] { "--no-commit" } : Array.Empty<string>(), .. request.AppendOrigin ? new[] { "-x" } : Array.Empty<string>(), .. mainline, context.Sha],
            "commitRevert" => ["revert", "--no-edit", .. request.NoCommit ? new[] { "--no-commit" } : Array.Empty<string>(), .. mainline, context.Sha],
            "commitReset" => ["reset", "--" + request.Destination, context.Sha, "--"],
            "commitRebase" => ["-c", "core.editor=true", "rebase", request.AutoStash ? "--autostash" : "--no-autostash", "--no-update-refs", "--no-rebase-merges", context.Sha],
            "stashApply" => ["stash", "apply", "--index", context.Sha],
            "stashDelete" => ["stash", "drop", context.StashReference!],
            "stashRename" => [],
            _ => throw Invalid()
        };
    }
    public static string[] Local(RepositoryBranchRequest request, RepositoryBranchPlan plan)
    {
        return plan.Operation switch
        {
                "create" when request.CheckoutAfterCreate => ["switch", "--no-guess", "--no-overwrite-ignore", "--no-recurse-submodules", "-c", plan.NewName, "--", plan.Sha],
                "create" => ["branch", "--no-track", "--no-recurse-submodules", "--", plan.NewName, plan.Sha],
                "rename" => ["branch", "-m", "--", plan.Name, plan.NewName],
                "delete" => ["branch", "-d", "--", plan.Name],
                "checkout" => ["switch", "--no-guess", "--no-recurse-submodules", "--no-overwrite-ignore", "--", plan.Name],
                _ => throw new ValidationAppException(LocalizedText.Get("branch.invalid"))
        };
    }
    public static string[] Group(RepositoryBranchRequest request, string[] paths)
    {
        return request.Operation switch
        {
            "addRemote" => ["remote", "add", "--", request.Name, request.Url],
            "addSubmodule" => ["submodule", "add", .. request.SubmoduleBranch.Length > 0 ? new[] { "-b", request.SubmoduleBranch } : Array.Empty<string>(), "--", request.Url, request.Destination],
            "initSubmodules" when !request.FetchNested => ["submodule", "init", "--", .. paths],
            "initSubmodules" => ["submodule", "update", "--init", "--checkout", "--recursive", "--", .. paths],
            "updateSubmodules" => ["submodule", "update", .. request.InitializeSubmodules ? new[] { "--init" } : Array.Empty<string>(), "--checkout", .. request.FetchNested ? new[] { "--recursive" } : Array.Empty<string>(), .. request.SubmoduleRemote ? new[] { "--remote" } : Array.Empty<string>(), "--", .. paths],
            _ => throw Invalid()
        };
    }
    public static string[] Resource(RepositoryBranchRequest request, RepositoryBranchPlan plan)
    {
        return request.Operation switch
        {
            "tagDelete" => ["update-ref", "-d", "refs/tags/" + request.Name, plan.Sha],
            "submoduleMove" => ["mv", "--", request.Name, request.Destination],
            "submoduleDelete" => ["rm", "--", request.Name],
            "submoduleUpdate" => ["-c", "protocol.file.allow=never", "-c", "protocol.ext.allow=never", "submodule", "update", .. request.InitializeSubmodules ? new[] { "--init" } : Array.Empty<string>(), "--checkout", .. request.SubmoduleRemote ? new[] { "--remote" } : Array.Empty<string>(), .. request.FetchNested ? new[] { "--recursive" } : Array.Empty<string>(), "--", request.Name],
            _ => throw Invalid()
        };
    }
    public static List<string> Edit(RepositoryEditRequest action, IReadOnlyList<string> paths, string head)
    {
        List<string> args = action.Operation switch
        {
                "stage" => ["--literal-pathspecs", "add", "--all", "--", .. paths],
                "unstage" when head.Length == 0 => ["--literal-pathspecs", "rm", "--cached", "--force", "--", .. paths],
                "unstage" => ["--literal-pathspecs", "restore", "--staged", "--source=" + head, "--", .. paths],
                "commit" => ["commit", "-m", action.Subject.Trim()],
                _ => throw new ValidationAppException(LocalizedText.Get("edit.invalid"))
        };
        if (action.Operation == "commit")
        {
                if(action.SignedOff)args.Add("--signoff");
                if (!string.IsNullOrWhiteSpace(action.Description)) { args.Add("-m"); args.Add(action.Description); }
                if (action.Amend) args.Add("--amend");
        }
        return args;
    }
    private static ValidationAppException Invalid() => new(LocalizedText.Get("branch.invalid"));
}
