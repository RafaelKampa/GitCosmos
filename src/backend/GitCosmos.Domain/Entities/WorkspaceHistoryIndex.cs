namespace GitCosmos.Domain.Entities;

public class WorkspaceHistoryPreferences
{
    public int Id { get; set; } = 1;
    public int Minutes { get; set; } = 5;
    public int SimilarityPercent { get; set; } = 80;
}

public class WorkspaceHistoryCheckpoint
{
    public int WorkspaceId { get; set; }
    public int RepositoryId { get; set; }
    public string Tips { get; set; } = "[]";
    public string LastCommitSha { get; set; } = "";
    public string Membership { get; set; } = "";
}

public class WorkspaceHistoryCommit
{
    public int WorkspaceId { get; set; }
    public int RepositoryId { get; set; }
    public string Sha { get; set; } = "";
    public long Timestamp { get; set; }
    public string Metadata { get; set; } = "";
    public Guid? BatchCommitId { get; set; }
    public bool Inferred { get; set; }
}

// Independent from operation-history retention and workspace membership.
public class BatchCommitMember
{
    public int RepositoryId { get; set; }
    public string Sha { get; set; } = "";
    public Guid BatchCommitId { get; set; }
}
