namespace GitCosmos.Application.Interfaces.Repositories;
public record ConfiguredTool(string Path,string[] Arguments);
public record DesktopToolSettings(ConfiguredTool? Diff=null,ConfiguredTool? Merge=null,ConfiguredTool? Shell=null);
public record GlobalIdentitySettings(string Name,string Email);
public record ApplicationSettingsResponse(GlobalIdentitySettings Identity,DesktopToolSettings Tools);
public record UserInterfacePreferences
{
 public Dictionary<string,Dictionary<string,System.Text.Json.JsonElement>> Scopes {get;init;}=[];
 public bool TranslateGitTerms {get;init;}
 public bool ShowTabs {get;init;}=true;
 public bool ShowRestore {get;init;}
 public string[] AutoExpandGroups {get;init;}=["branches"];
 public int NotificationMinutes {get;init;}=15;
 public AccountNotificationTarget[] NotificationTargets {get;init;}=[];
}
public record AccountNotificationTarget(int Id,string Name);
public interface IApplicationSettingsRepository
{
 Task<DesktopToolSettings> GetAsync(CancellationToken ct);
 Task SaveAsync(DesktopToolSettings settings,CancellationToken ct);
 Task<GlobalIdentitySettings> ReadIdentityAsync(CancellationToken ct);
 Task WriteIdentityAsync(GlobalIdentitySettings identity,CancellationToken ct);
 Task<UserInterfacePreferences?> GetPreferencesAsync(CancellationToken ct);
 Task SavePreferencesAsync(UserInterfacePreferences preferences,CancellationToken ct);
}
public interface IConfiguredTools { ConfiguredTool? Get(string kind); }
