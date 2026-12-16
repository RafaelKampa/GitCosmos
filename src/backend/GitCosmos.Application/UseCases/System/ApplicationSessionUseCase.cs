using System.Security.Cryptography;
using System.Text;
using GitCosmos.Application.Common;
using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.Common.Localization;
using GitCosmos.Application.Interfaces.Services;
namespace GitCosmos.Application.UseCases.System;
public class ApplicationSessionUseCase(IApplicationSessionHost host)
{
    public Task<CustomResponse<ApplicationSessionInfo>> GetAsync(CancellationToken ct){ct.ThrowIfCancellationRequested();return Task.FromResult(CustomResponse<ApplicationSessionInfo>.Ok(host.Read()));}
    public Task<CustomResponse<bool>> ShutdownAsync(ShutdownApplicationRequest request,CancellationToken ct)
    {
        ct.ThrowIfCancellationRequested();var current=host.Read();
        if(!current.CanShutdown||request.InstanceId!=current.InstanceId||request.Token is not {Length:64}||!CryptographicOperations.FixedTimeEquals(Encoding.UTF8.GetBytes(current.Token),Encoding.UTF8.GetBytes(request.Token)))throw new AccessDeniedAppException(LocalizedText.Get("session.invalid"));
        host.RequestShutdown();return Task.FromResult(CustomResponse<bool>.Ok(true));
    }
    public Task CompleteShutdownAsync()=>host.CompleteShutdownAsync();
}
