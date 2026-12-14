using GitCosmos.Application.Common;
using GitCosmos.Application.Interfaces.Repositories;
using GitCosmos.Application.Interfaces.Services;
using GitCosmos.Application.UseCases.Settings;
namespace GitCosmos.Application.Services;
public class ApplicationSettingsService(IApplicationSettingsRepository repository):IApplicationSettingsService
{
 private readonly ApplicationSettingsUseCase useCase=new(repository);
 public Task<CustomResponse<ApplicationSettingsResponse>> GetAsync(CancellationToken ct)=>useCase.GetAsync(ct);
 public Task<CustomResponse<bool>> SaveToolsAsync(DesktopToolSettings value,CancellationToken ct)=>useCase.SaveToolsAsync(value,ct);
 public Task<CustomResponse<bool>> SaveIdentityAsync(GlobalIdentitySettings value,CancellationToken ct)=>useCase.SaveIdentityAsync(value,ct);
 public Task<CustomResponse<UserInterfacePreferences?>> GetPreferencesAsync(CancellationToken ct)=>useCase.GetPreferencesAsync(ct);
 public Task<CustomResponse<bool>> SavePreferencesAsync(UserInterfacePreferences value,CancellationToken ct)=>useCase.SavePreferencesAsync(value,ct);
}
