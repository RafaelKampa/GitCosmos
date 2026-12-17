using GitCosmos.Application.DTOs.Requests.Repository;

namespace GitCosmos.Application.Interfaces.Git;

public record LocalGitBranch(string Name, string Sha, string? Upstream, bool IsCurrent, bool IsCheckedOut, int Ahead = 0, int Behind = 0);
public record LocalGitBranches(string CurrentBranch, bool IsDetached, bool HasCommits, IReadOnlyList<LocalGitBranch> Branches);
public record RemoteGitBranch(string Name, string Sha, string Remote, string Branch);
public record BranchResources(string CurrentBranch, string OperationState, IReadOnlyList<string> Remotes, IReadOnlyList<RemoteGitBranch> Branches);
public record RebaseCommit(string Sha, string Subject, string Author = "", string AuthoredAt = "");
public record SidebarReference(string Reference, string Sha, long UpdatedAt);
public record SidebarResources(IReadOnlyList<SidebarReference> References, IReadOnlyList<string> Submodules)
{
    public string Head { get; init; } = "";
}
public record CommitActionContext(string Sha, string Head, string CurrentBranch, bool IsAncestor, IReadOnlyList<string> Parents, string? StashReference)
{
    public string? SourceBranch { get; init; }
}
public record RepositoryBranchPlan(string Token, string Operation, string Name, string NewName, string Sha)
{
    public bool HasLocalChanges { get; init; }
    public string? SourceBranch { get; init; }
    public string? StashReference { get; init; }
    public int ParentCount { get; init; }
    public string OperationState { get; init; } = "";
    public string[] Commands { get; init; } = [];
    public string CurrentBranch { get; init; } = "";
    public string Target { get; init; } = "";
    public string Head { get; init; } = "";
    public string TargetSha { get; init; } = "";
    public string StateToken { get; init; } = "";
    public string? Url { get; init; }
    public bool RewritesHistory { get; init; }
    public bool Published { get; init; }
    public bool? CanMerge { get; init; }
    public string Details { get; init; } = "";
    public string PublishTargetHash { get; init; } = "";
    public IReadOnlyList<RebaseCommit> Commits { get; init; } = [];
}
public interface IRepositoryBranches
{
    Task<SidebarResources> ReadSidebarAsync(string localPath, CancellationToken cancellationToken = default);
    Task<CommitActionContext> ReadCommitContextAsync(string localPath, string sha, CancellationToken cancellationToken = default);
    Task<string> ReadPatchAsync(string localPath, CommitActionQuery request, CancellationToken cancellationToken = default);
    Task<IReadOnlyList<GitCommitFile>> ReadComparisonAsync(string localPath, string sha, CancellationToken cancellationToken = default);
    Task<LocalGitBranches> ReadAsync(string localPath, CancellationToken cancellationToken = default);
    Task<BranchResources> ReadResourcesAsync(string localPath, CancellationToken cancellationToken = default);
    Task<RepositoryBranchPlan> PrepareAsync(string localPath, RepositoryBranchRequest request, CancellationToken cancellationToken = default);
    Task<string> ExecuteAsync(string localPath, ExecuteRepositoryBranchRequest request, CancellationToken cancellationToken = default);
}
