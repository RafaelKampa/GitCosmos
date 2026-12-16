using GitCosmos.Application.Common;
using GitCosmos.Application.Interfaces.Services;
using GitCosmos.Application.UseCases.System;
namespace GitCosmos.Application.Services;
public class ApplicationSessionService(IApplicationSessionHost host):IApplicationSessionService
{
    private readonly ApplicationSessionUseCase useCase=new(host);
    public Task<CustomResponse<ApplicationSessionInfo>> GetAsync(CancellationToken ct)=>useCase.GetAsync(ct);
    public Task<CustomResponse<bool>> ShutdownAsync(ShutdownApplicationRequest request,CancellationToken ct)=>useCase.ShutdownAsync(request,ct);
    public Task CompleteShutdownAsync()=>useCase.CompleteShutdownAsync();
}
