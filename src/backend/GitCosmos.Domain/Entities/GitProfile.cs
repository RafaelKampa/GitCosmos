namespace GitCosmos.Domain.Entities;

public class GitProfile : BaseEntity
{
    public int? GitAccountId { get; set; }
    public string Name { get; set; } = "";
    public string NameKey { get; set; } = "";
    public string AuthorName { get; set; } = "";
    public string AuthorEmail { get; set; } = "";
    public string Authentication { get; set; } = "system";
    public string Host { get; set; } = "";
    public string Username { get; set; } = "";
    public string SshKeyPath { get; set; } = "";
    public string Revision { get; set; } = Guid.NewGuid().ToString("N");
}
public class GitProfileBinding : BaseEntity
{
    public int? WorkspaceId { get; set; }
    public int? GitRepositoryId { get; set; }
    public int? GitProfileId { get; set; }
    public string Mode { get; set; } = "profile";
    public string Revision { get; set; } = Guid.NewGuid().ToString("N");
}
