using GitCosmos.Application.Common;
namespace GitCosmos.Application.Interfaces.Services;
public record ApplicationSessionInfo(string InstanceId,string Token,bool CanShutdown);
public record ShutdownApplicationRequest(string InstanceId,string Token);
public interface IApplicationSessionHost
{
    ApplicationSessionInfo Read();
    void RequestShutdown();
    Task CompleteShutdownAsync();
}
public interface IApplicationSessionService
{
    Task<CustomResponse<ApplicationSessionInfo>> GetAsync(CancellationToken ct);
    Task<CustomResponse<bool>> ShutdownAsync(ShutdownApplicationRequest request,CancellationToken ct);
    Task CompleteShutdownAsync();
}
