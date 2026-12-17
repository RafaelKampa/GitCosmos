using System.Text.RegularExpressions;
using GitCosmos.Application.DTOs.Requests.Repository;
using GitCosmos.Application.Interfaces.Git;

namespace GitCosmos.Infrastructure.Git;

public static class RepositoryCommandPreview
{
    public static string Format(IEnumerable<string> arguments) => Redact("git " + string.Join(' ', arguments.Select(value => Regex.IsMatch(value, @"^[a-zA-Z0-9_./:@=+*\-]+$") ? value : "'" + value.Replace("'", "''") + "'")));
    public static string Redact(string value) => Regex.Replace(Regex.Replace(value, @"(?i)((?:https?|ssh|git)://)[^\s/@]+(?::[^\s/@]*)?@", "$1[redacted]@"), @"(?i)((?:password|passwd|token|secret|access_token)\s*[:=]\s*)(?:""[^""]*""|'[^']*'|[^\s&]+)", "$1[redacted]");
    public static string BackupReference(RepositoryBranchPlan plan) => "gitcosmos/backup-" + plan.Token.ToLowerInvariant();
    public static string[] Build(RepositoryBranchRequest request, RepositoryBranchPlan plan, string[]? modulePaths = null)
    {
        var result = new List<string>();
        void Add(IEnumerable<string> args) { var values = args.ToArray(); if (values.Length > 0) result.Add(Format(values)); }
        var operation = request.Operation;
        if (operation is "pullRequest" or "tagDetails" or "submoduleDetails" or "remoteDetails" or "remoteTest" or "stashRename") return [];
        if (operation is "interactiveRebase" or "commitInteractiveRebase" or "commitReword" or "commitEdit" or "commitSquash" or "commitFixup" or "commitDrop")
        {
            if (request.BackupBranch) Add(["branch", "--no-track", "--", BackupReference(plan), plan.Head]);
            Add(["rebase", "--interactive", "--no-autosquash", "--no-autostash", request.UpdateRefs ? "--update-refs" : "--no-update-refs", "--no-rebase-merges", operation == "interactiveRebase" ? plan.Sha : plan.Target]);
        }
        else if (RepositoryGroupOperations.Handles(operation))
        {
            Add(["-c", "protocol.file.allow=never", "-c", "protocol.ext.allow=never", "-c", "submodule.recurse=false", .. RepositoryCommandArguments.Group(request, modulePaths ?? [])]);
            if (operation == "addSubmodule" && request.FetchNested) Add(["-c", "protocol.file.allow=never", "-c", "protocol.ext.allow=never", "submodule", "update", "--init", "--checkout", "--recursive", "--", request.Destination]);
        }
        else if (RepositoryResourceOperations.Handles(operation))
        {
            if (operation == "tagPush") Add(["push", "--no-force", "--no-mirror", "--no-follow-tags", "--recurse-submodules=no", "--", request.Remote, "refs/tags/" + request.Name + ":refs/tags/" + request.Name]);
            else Add(RepositoryCommandArguments.Resource(request, plan));
        }
        else if (RepositoryRemoteOperations.Handles(operation))
        {
            if (operation == "remoteDelete") Add(["remote", "remove", "--", request.Name]);
            else { if (request.Name != request.NewName) Add(["remote", "rename", "--", request.Name, request.NewName]); Add(["remote", "set-url", "--", request.NewName, request.Url]); }
        }
        else if(operation is "create" or "commitCreate")
        {
            Add(BranchCreation.CreateArguments(request,plan));
            if(BranchCreation.Checkout(request,plan))
            {
                if(plan.HasLocalChanges && request.LocalChangesAction=="stash")Add(["stash","push","--include-untracked","-m","GitCosmos branch_create <operation-id>"]);
                if(plan.HasLocalChanges && request.LocalChangesAction=="discard"){Add(["reset","--hard","--no-recurse-submodules"]);Add(["clean","-fd"]);}
                Add(BranchCreation.SwitchArguments(request));
                if(plan.HasLocalChanges && request.LocalChangesAction=="stash"){Add(["stash","apply","--index","<saved-stash-sha>"]);Add(["stash","drop","<saved-stash-reference>"]);}
            }
        }
        else if (CommitOperations.Handles(operation))
        {
            Add(RepositoryCommandArguments.Commit(request, new(plan.Sha, plan.Head, plan.CurrentBranch, false, [], plan.StashReference), plan.ParentCount > 1 && operation is "commitCherryPick" or "commitRevert" ? ["-m", request.Destination] : []));
            if (operation == "stashApply" && request.DropStashAfterApply) Add(["stash", "drop", plan.StashReference!]);
        }
        else
        {
            var checkout = operation is "checkout" or "checkoutRemote";
            if (checkout && request.LocalChangesAction == "stash") Add(["stash", "push", "--include-untracked", "-m", "GitCosmos branch checkout"]);
            if (checkout && request.LocalChangesAction == "discard") { Add(["reset", "--hard"]); Add(["clean", "-fd"]); }
            if (operation is "continue" or "abort") Add(["-c", "core.editor=true", plan.OperationState, operation == "continue" ? "--continue" : "--abort"]);
            else
            {
                var remoteBranch = request.IsRemote && operation is "push" or "pull" or "deleteRemote" ? request.Name[(plan.Target.Length + 1)..] : request.RemoteBranch;
                if (operation == "pull") {
                    Add(["fetch", "--no-tags", "--no-recurse-submodules", "--", plan.Target, "refs/heads/" + remoteBranch]);
                    if (request.AutoStash) Add(["stash", "push", "--include-untracked", "-m", "GitCosmos pull <operation-id>"]);
                    Add(RepositoryPull.Integrate(request.PullStrategy, "FETCH_HEAD"));
                    if (request.AutoStash) { Add(["stash", "apply", "--index", "<saved-stash-sha>"]); Add(["stash", "drop", "<saved-stash-reference>"]); }
                }
                else Add(BranchOperationEngine.Handles(request) ? RepositoryCommandArguments.Branch(request, plan, remoteBranch) : RepositoryCommandArguments.Local(request, plan));
            }
            if (checkout && request.LocalChangesAction == "stash") Add(["stash", "pop", "--index"]);
        }
        if(request.UpdateSubmodulesAfterCheckout && ((operation is "checkout" or "checkoutRemote" or "commitCheckout") || (operation is "create" or "commitCreate") && BranchCreation.Checkout(request,plan)))Add(CheckoutSubmodules.Arguments);
        if (request.PublishTag) Add(["push", "--no-force", "--no-mirror", "--no-follow-tags", "--recurse-submodules=no", "--", request.Remote, "refs/tags/" + request.NewName + ":refs/tags/" + request.NewName]);
        return result.ToArray();
    }
}
