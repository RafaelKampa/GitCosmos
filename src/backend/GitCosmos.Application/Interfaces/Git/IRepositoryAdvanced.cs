using GitCosmos.Application.DTOs.Requests.Repository;
namespace GitCosmos.Application.Interfaces.Git;
public record AdvancedPlan(string Token, string[] Commands, string[] Paths);
public record AdvancedStep(string Command, bool Success, string Output, string ErrorCode = "");
public record AdvancedResult(IReadOnlyList<AdvancedStep> Steps, bool Success)
{
    public bool AuthenticationRequired {get;init;}
    public string? Warning {get;init;}
}
public record AdvancedInfo(bool FlowAvailable, bool LfsAvailable, string Head, string Bisect, string Events, bool HasMore);
public interface IRepositoryAdvanced
{
    Task<AdvancedInfo> ReadAsync(string path, RepositoryAdvancedRequest request, CancellationToken ct);
    Task<AdvancedPlan> PrepareAsync(string path, RepositoryAdvancedRequest request, CancellationToken ct);
    Task<AdvancedResult> ExecuteAsync(string path, ExecuteRepositoryAdvancedRequest request, CancellationToken ct);
}
