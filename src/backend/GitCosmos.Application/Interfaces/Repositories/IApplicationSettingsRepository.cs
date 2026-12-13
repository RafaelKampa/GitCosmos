namespace GitCosmos.Application.Interfaces.Repositories;
public record ConfiguredTool(string Path,string[] Arguments);
public record DesktopToolSettings(ConfiguredTool? Diff=null,ConfiguredTool? Merge=null,ConfiguredTool? Shell=null);
public record GlobalIdentitySettings(string Name,string Email);
public record ApplicationSettingsResponse(GlobalIdentitySettings Identity,DesktopToolSettings Tools);
public interface IApplicationSettingsRepository
{
 Task<DesktopToolSettings> GetAsync(CancellationToken ct);
 Task SaveAsync(DesktopToolSettings settings,CancellationToken ct);
 Task<GlobalIdentitySettings> ReadIdentityAsync(CancellationToken ct);
 Task WriteIdentityAsync(GlobalIdentitySettings identity,CancellationToken ct);
}
public interface IConfiguredTools { ConfiguredTool? Get(string kind); }
