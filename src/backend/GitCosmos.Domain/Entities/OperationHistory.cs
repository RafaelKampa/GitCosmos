namespace GitCosmos.Domain.Entities;

public class OperationHistory
{
    public Guid Id { get; set; }
    public string RequestHash { get; set; } = "";
    public long Revision { get; set; }
    public string State { get; set; } = "";
    public DateTimeOffset CreatedAt { get; set; }
    public DateTimeOffset? FinishedAt { get; set; }
    public string Snapshot { get; set; } = "";
}
