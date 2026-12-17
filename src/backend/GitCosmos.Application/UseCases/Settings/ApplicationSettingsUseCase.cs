using System.Net.Mail;
using System.Text.Json;
using System.Text.RegularExpressions;
using GitCosmos.Application.Common;
using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.Common.Localization;
using GitCosmos.Application.Interfaces.Repositories;
namespace GitCosmos.Application.UseCases.Settings;
public class ApplicationSettingsUseCase(IApplicationSettingsRepository repository)
{
 private static readonly HashSet<string> BooleanSettings=["diffSigns","syntax","changeIndicators","compactRefs","branchSpaces","avatars","updateSubmodulesAfterCheckout","publishAfterCommit","firstParent","columnGuide","spellcheck","signedOff","noFastForward","fetchOnStartup"];
 private static readonly Dictionary<string,(int Min,int Max)> NumberSettings=new(){["diffSize"]=(10,24),["tabWidth"]=(1,16),["subjectLength"]=(20,200),["autoFetchMinutes"]=(0,60)};
 private static readonly HashSet<string> TextSettings=["discoveryFolder","cloneFolder","diffFont","historyOrder","commitTemplate","issuePattern","issueUrl","mainBranch","defaultShell"];
 public async Task<CustomResponse<UserInterfacePreferences?>> GetPreferencesAsync(CancellationToken ct)=>CustomResponse<UserInterfacePreferences?>.Ok(await repository.GetPreferencesAsync(ct));
 public async Task<CustomResponse<bool>> SavePreferencesAsync(UserInterfacePreferences value,CancellationToken ct)
 {
  if(value.Scopes is null||value.Scopes.Count>10000||value.AutoExpandGroups is null||value.AutoExpandGroups.Length>5||value.AutoExpandGroups.Distinct().Count()!=value.AutoExpandGroups.Length||value.AutoExpandGroups.Any(group=>group is not ("branches" or "remotes" or "tags" or "stashes" or "submodules"))||value.NotificationMinutes is not (5 or 15 or 60)||value.NotificationTargets is null||value.NotificationTargets.Length>100||value.NotificationTargets.Any(target=>target is null||target.Id<1||string.IsNullOrWhiteSpace(target.Name)||target.Name.Length>100))throw Invalid();
  foreach(var (scope,settings) in value.Scopes)
  {
   if(!Regex.IsMatch(scope,@"^(global|repository:[1-9]\d*|workspace:[1-9]\d*)$")||settings is null||settings.Count>40)throw Invalid();
   foreach(var (key,item) in settings)
   {
    if(BooleanSettings.Contains(key)){if(item.ValueKind is not (JsonValueKind.True or JsonValueKind.False))throw Invalid();}
    else if(NumberSettings.TryGetValue(key,out var range)){if(item.ValueKind!=JsonValueKind.Number||!item.TryGetInt32(out var number)||number<range.Min||number>range.Max)throw Invalid();}
    else if(TextSettings.Contains(key)){if(item.ValueKind!=JsonValueKind.String||item.GetString()!.Length>10000||item.GetString()!.Contains('\0'))throw Invalid();}
    else throw Invalid();
   }
  }
  await repository.SavePreferencesAsync(value,ct);return CustomResponse<bool>.Ok(true);
 }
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
