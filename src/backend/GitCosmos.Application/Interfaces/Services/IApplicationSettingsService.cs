using GitCosmos.Application.Common;
using GitCosmos.Application.Interfaces.Repositories;
namespace GitCosmos.Application.Interfaces.Services;
public interface IApplicationSettingsService
{
 Task<CustomResponse<ApplicationSettingsResponse>> GetAsync(CancellationToken ct);
 Task<CustomResponse<bool>> SaveToolsAsync(DesktopToolSettings value,CancellationToken ct);
 Task<CustomResponse<bool>> SaveIdentityAsync(GlobalIdentitySettings value,CancellationToken ct);
 Task<CustomResponse<UserInterfacePreferences?>> GetPreferencesAsync(CancellationToken ct);
 Task<CustomResponse<bool>> SavePreferencesAsync(UserInterfacePreferences value,CancellationToken ct);
}
