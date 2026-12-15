namespace GitCosmos.Application.DTOs.Requests.Repository;

public record RepositoryAdvancedRequest(int RepositoryId, int WorkspaceId = 0, string Operation = "status",
    string Reference = "", string Good = "", string Production = "main", string Development = "develop",
    string FeaturePrefix = "feature/", string ReleasePrefix = "release/", string HotfixPrefix = "hotfix/",
    string Pattern = "", string Patch = "", string[]? Paths = null, bool Staged = false,
    string Remote = "origin", bool AllRemotes = false, bool Prune = false, string Tags = "auto",
    string PullStrategy = "ffOnly", bool UpdateSubmodules = false, bool Confirm = false, int Page = 0, bool AutoStash = false);
public record ExecuteRepositoryAdvancedRequest(RepositoryAdvancedRequest Request, string Token);
