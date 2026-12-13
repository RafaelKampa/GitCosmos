using System.Net.Mail;
using GitCosmos.Application.Common;
using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.Common.Localization;
using GitCosmos.Application.Interfaces.Repositories;
namespace GitCosmos.Application.UseCases.Settings;
public class ApplicationSettingsUseCase(IApplicationSettingsRepository repository)
{
 public async Task<CustomResponse<ApplicationSettingsResponse>> GetAsync(CancellationToken ct)=>CustomResponse<ApplicationSettingsResponse>.Ok(new(await repository.ReadIdentityAsync(ct),await repository.GetAsync(ct)));
 public async Task<CustomResponse<bool>> SaveToolsAsync(DesktopToolSettings value,CancellationToken ct)
 {
  foreach(var tool in new[]{value.Diff,value.Merge,value.Shell}.OfType<ConfiguredTool>())
   if(string.IsNullOrWhiteSpace(tool.Path)||!Path.IsPathFullyQualified(tool.Path)||!tool.Path.EndsWith(".exe",StringComparison.OrdinalIgnoreCase)||!File.Exists(tool.Path)||tool.Arguments is null||tool.Arguments.Length>20||tool.Arguments.Any(arg=>arg is null||arg.Length>2000||arg.Contains('\0')||arg.Contains('\n')||arg.Contains('\r')))throw Invalid();
  await repository.SaveAsync(value,ct);return CustomResponse<bool>.Ok(true);
 }
 public async Task<CustomResponse<bool>> SaveIdentityAsync(GlobalIdentitySettings value,CancellationToken ct)
 {
  if(string.IsNullOrWhiteSpace(value.Name)||value.Name.Length>200||value.Name.Any(char.IsControl)||!MailAddress.TryCreate(value.Email,out var mail)||mail.Address!=value.Email||value.Email.Length>254)throw Invalid();
  await repository.WriteIdentityAsync(new(value.Name.Trim(),value.Email.Trim()),ct);return CustomResponse<bool>.Ok(true);
 }
 private static ValidationAppException Invalid()=>new(LocalizedText.Get("settings.invalid"));
}
