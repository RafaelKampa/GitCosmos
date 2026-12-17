using FluentValidation;
using GitCosmos.Application.Common.Localization;
using GitCosmos.Application.DTOs.Requests.Repository;

namespace GitCosmos.Application.Validators.Repository;

public class RepositoryBranchQueryValidator : AbstractValidator<RepositoryBranchQuery>
{
    public RepositoryBranchQueryValidator()
    {
        RuleFor(x => x.RepositoryId).GreaterThan(0).WithMessage(_ => LocalizedText.Get("repository.invalid_id"));
        RuleFor(x => x.WorkspaceId).GreaterThanOrEqualTo(0).WithMessage(_ => LocalizedText.Get("workspace.invalid_id"));
    }
}
public class RepositoryBranchRequestValidator : AbstractValidator<RepositoryBranchRequest>
{
    public RepositoryBranchRequestValidator()
    {
        RuleFor(x => x).SetValidator(new BranchScopeValidator());
        RuleFor(x => x.Operation).Must(value => value is "create" or "rename" or "delete" or "checkout" or "worktree" or "fastForward" or "push" or "pullRequest" or "merge" or "rebase" or "interactiveRebase" or "tag" or "setUpstream" or "unsetUpstream" or "fetch" or "checkoutRemote" or "deleteRemote" or "pull" or "continue" or "abort" or "addRemote" or "addSubmodule" or "updateSubmodules" or "initSubmodules" or "commitCreate" or "commitTag" or "commitCheckout" or "commitCherryPick" or "commitRevert" or "commitReset" or "commitRebase" or "commitInteractiveRebase" or "commitReword" or "commitEdit" or "commitSquash" or "commitFixup" or "commitDrop" or "stashApply" or "stashRename" or "stashDelete" or "tagDetails" or "tagPush" or "tagDelete" or "submoduleDetails" or "submoduleUpdate" or "submoduleMove" or "submoduleDelete" or "remoteDetails" or "remoteEdit" or "remoteTest" or "remoteDelete").WithMessage(_ => LocalizedText.Get("branch.invalid"));
        RuleFor(x => x).Must(x => (!x.CheckoutAfterCreate || x.Operation is "create" or "commitCreate") && (!x.DeleteRemoteCounterpart || x.Operation == "delete") && (!x.AutoStash || x.Operation is "rebase" or "commitRebase" or "pull") && (!x.UpdateRefs && !x.BackupBranch || x.Operation is "interactiveRebase" or "commitInteractiveRebase") && (!x.DropStashAfterApply || x.Operation == "stashApply") && (string.IsNullOrEmpty(x.LocalChangesAction) || ((x.Operation is "checkout" or "checkoutRemote") && (x.LocalChangesAction is "keep" or "stash" or "discard") || (x.Operation is "create" or "commitCreate") && (x.LocalChangesAction is "noCheckout" or "stash" or "discard")))).WithMessage(_ => LocalizedText.Get("branch.invalid"));
        RuleFor(x => x).Must(x => x.PullStrategy == "ffOnly" || x.Operation == "pull" && x.PullStrategy is "merge" or "rebase").WithMessage(_ => LocalizedText.Get("branch.invalid"));
        RuleFor(x => x.ExpectedCurrentBranch).Must(value => value is null || value.Length <= 255 && !value.Any(char.IsControl)).WithMessage(_ => LocalizedText.Get("branch.invalid"));
        RuleFor(x => x.SubmoduleBranch).Must(value => value is not null && value.Length <= 255 && !value.StartsWith('-') && !value.Any(char.IsControl)).WithMessage(_ => LocalizedText.Get("branch.invalid"));
        RuleFor(x => x).Must(x => (string.IsNullOrEmpty(x.SubmoduleBranch) || x.Operation == "addSubmodule") && (!x.SubmoduleRemote || x.Operation is "updateSubmodules" or "submoduleUpdate")).WithMessage(_ => LocalizedText.Get("branch.invalid"));
        RuleFor(x => x.AccountId).Must(GitCosmos.Application.Common.Profiles.GitProfileExecution.ValidAlternative).WithMessage(_ => LocalizedText.Get("branch.invalid"));
        RuleFor(x => x.Url).Must(value => value is not null && value.Length <= 3000 && !value.Any(char.IsControl)).WithMessage(_ => LocalizedText.Get("branch.invalid"));
        RuleFor(x => x).Must(x => (!x.NoCommit || x.Operation is "commitCherryPick" or "commitRevert") && (!x.AppendOrigin || x.Operation == "commitCherryPick") && (!x.AnnotatedTag && !x.PublishTag || x.Operation is "tag" or "commitTag") && (!x.FetchNested || x.Operation is "addSubmodule" or "updateSubmodules" or "initSubmodules" or "submoduleUpdate")).WithMessage(_ => LocalizedText.Get("branch.invalid"));
        RuleFor(x => x).Must(value => (!value.PushAllTags && !value.ForcePush || value.Operation == "push") && (value.MergeOption == "default" || value.Operation == "merge" && value.MergeOption is "noFastForward" or "fastForwardOnly" or "squash")).WithMessage(_ => LocalizedText.Get("branch.invalid"));
        RuleFor(x => x.Name).Must(ValidName).WithMessage(_ => LocalizedText.Get("branch.invalid"));
        RuleFor(x => x.NewName).Must(ValidName).When(x => x.Operation is "create" or "rename" or "remoteEdit").WithMessage(_ => LocalizedText.Get("branch.invalid"));
        RuleFor(x => x.NewName).Equal("").When(x => x.Operation is "delete" or "checkout").WithMessage(_ => LocalizedText.Get("branch.invalid"));
        RuleFor(x => x.NewName).Must(ValidName).When(x => x.Operation is "tag" or "checkoutRemote" || x.Operation == "worktree" && (x.IsRemote || x.NewName.Length > 0)).WithMessage(_ => LocalizedText.Get("branch.invalid"));
        RuleFor(x => x.Remote).Must(value => value is not null && value.Length <= 255 && !value.StartsWith('-') && !value.Any(char.IsControl)).WithMessage(_ => LocalizedText.Get("branch.invalid"));
        RuleFor(x => x.RemoteBranch).Must(value => value is not null && value.Length <= 255 && !value.Any(char.IsControl)).WithMessage(_ => LocalizedText.Get("branch.invalid"));
        RuleFor(x => x.Upstream).Must(value => value is not null && value.Length <= 511 && !value.Any(char.IsControl)).WithMessage(_ => LocalizedText.Get("branch.invalid"));
        RuleFor(x => x.BaseBranch).Must(value => value is not null && value.Length <= 255 && !value.Any(char.IsControl)).WithMessage(_ => LocalizedText.Get("branch.invalid"));
        RuleFor(x => x.Destination).Must(value => value is not null && value.Length <= 3000 && !value.Any(char.IsControl)).WithMessage(_ => LocalizedText.Get("branch.invalid"));
        RuleFor(x => x.Message).Must(value => value is not null && value.Length <= 10000 && !value.Contains('\0')).WithMessage(_ => LocalizedText.Get("branch.invalid"));
        RuleFor(x => x.Confirmation).Must(value => value is not null && value.Length <= 511 && !value.Any(char.IsControl)).WithMessage(_ => LocalizedText.Get("branch.invalid"));
        RuleFor(x => x.Steps).Must(value => value is null || value.Length <= 200 && value.All(step => step is not null && step.Sha is not null && step.Sha.Length is 40 or 64 && step.Sha.All(Uri.IsHexDigit) && (step.Action is "pick" or "drop" or "squash" or "fixup" or "edit" or "reword") && (step.Message is null || step.Message.Length <= 10000 && !step.Message.Contains('\0')) && (step.Action != "reword" || !string.IsNullOrWhiteSpace(step.Message)))).WithMessage(_ => LocalizedText.Get("branch.invalid"));
    }
    private static bool ValidName(string? name) => !string.IsNullOrWhiteSpace(name) && name.Length <= 255 && !name.StartsWith('-') && name != "HEAD" && !name.Any(char.IsControl);
    private sealed class BranchScopeValidator : AbstractValidator<RepositoryBranchRequest>
    {
        public BranchScopeValidator()
        {
            RuleFor(x => x.RepositoryId).GreaterThan(0).WithMessage(_ => LocalizedText.Get("repository.invalid_id"));
            RuleFor(x => x.WorkspaceId).GreaterThanOrEqualTo(0).WithMessage(_ => LocalizedText.Get("workspace.invalid_id"));
        }
    }
}
