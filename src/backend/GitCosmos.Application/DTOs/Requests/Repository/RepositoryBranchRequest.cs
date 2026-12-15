namespace GitCosmos.Application.DTOs.Requests.Repository;

public record RepositoryBranchQuery(int RepositoryId, int WorkspaceId = 0);
public record CommitActionQuery(int RepositoryId, string Sha, int WorkspaceId = 0, bool Local = false, string? Path = null);
public record RebaseStep(string Sha, string Action, string? Message = null);
public record RepositoryBranchRequest(int RepositoryId, int WorkspaceId, string Operation, string Name, string NewName = "",
    bool IsRemote = false, string Remote = "", string RemoteBranch = "", string Destination = "", string Message = "", string Upstream = "", string BaseBranch = "", RebaseStep[]? Steps = null, string Confirmation = "", string Url = "", bool PushAllTags = false, bool ForcePush = false, string MergeOption = "default", bool NoCommit = false, bool AppendOrigin = false, bool FetchNested = false, bool AnnotatedTag = false, bool PublishTag = false, bool CheckoutAfterCreate = false, bool DeleteRemoteCounterpart = false, bool AutoStash = false, bool UpdateRefs = false, bool BackupBranch = false, string AccountId = "", bool DropStashAfterApply = false, string LocalChangesAction = "", string SubmoduleBranch = "", bool InitializeSubmodules = true, bool SubmoduleRemote = false, string? ExpectedCurrentBranch = null, bool UpdateSubmodulesAfterCheckout = false, string PullStrategy = "ffOnly");
public record ExecuteRepositoryBranchRequest(RepositoryBranchRequest Request, string Token);
