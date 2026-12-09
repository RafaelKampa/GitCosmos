namespace GitCosmos.Domain.Entities;

// Credentials live in the operating-system vault, never in this entity.
public class GitAccount : BaseEntity
{
    public string Name { get; set; } = "";
    public string Provider { get; set; } = "github";
    public string ServerUrl { get; set; } = "https://github.com";
    public string Username { get; set; } = "";
    public string SecretKey { get; set; } = Guid.NewGuid().ToString("N");
    public string Revision { get; set; } = Guid.NewGuid().ToString("N");
}
