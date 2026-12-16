using System.Text.Json;
using System.Text.Json.Nodes;
using Microsoft.EntityFrameworkCore;
using GitCosmos.Application.Interfaces.Repositories;
using GitCosmos.Application.Interfaces.Git;
using GitCosmos.Infrastructure.Data;
using GitCosmos.Domain.Entities;
namespace GitCosmos.Infrastructure.Repositories;
public class ApplicationSettingsRepository(GitCosmosDbContext db,IGitGlobalIdentity identity,IBoundedGitProcessRunner runner):IApplicationSettingsRepository,IConfiguredTools
{
 public async Task<DesktopToolSettings> GetAsync(CancellationToken ct){var row=await db.Set<DesktopPreferences>().FindAsync([1],ct);return row is null?new():JsonSerializer.Deserialize<DesktopToolSettings>(row.Json)??new();}
 public async Task SaveAsync(DesktopToolSettings value,CancellationToken ct){var row=await db.Set<DesktopPreferences>().FindAsync([1],ct);if(row is null){row=new();db.Add(row);}var previous=JsonNode.Parse(row.Json);var document=JsonSerializer.SerializeToNode(value)!;document["GitInstallationPath"]=previous?["GitInstallationPath"]?.DeepClone();document["UserPreferences"]=previous?["UserPreferences"]?.DeepClone();row.Json=document.ToJsonString();await db.SaveChangesAsync(ct);}
 public async Task<UserInterfacePreferences?> GetPreferencesAsync(CancellationToken ct){var row=await db.Set<DesktopPreferences>().AsNoTracking().SingleOrDefaultAsync(x=>x.Id==1,ct);return row is null?null:JsonNode.Parse(row.Json)?["UserPreferences"]?.Deserialize<UserInterfacePreferences>();}
 public async Task SavePreferencesAsync(UserInterfacePreferences preferences,CancellationToken ct){var row=await db.Set<DesktopPreferences>().FindAsync([1],ct);if(row is null){row=new();db.Add(row);}var document=JsonNode.Parse(row.Json)??new JsonObject();document["UserPreferences"]=JsonSerializer.SerializeToNode(preferences);row.Json=document.ToJsonString();await db.SaveChangesAsync(ct);}
 public async Task<GlobalIdentitySettings> ReadIdentityAsync(CancellationToken ct){var value=await identity.ReadAsync(ct);return new(value.Name,value.Email);}
 public async Task WriteIdentityAsync(GlobalIdentitySettings value,CancellationToken ct){foreach(var item in new[]{("user.name",value.Name),("user.email",value.Email)}){var result=await runner.RunLimitedAsync(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile),["config","--global","--replace-all",item.Item1,item.Item2],2000,ct);if(result.ExitCode!=0||result.Truncated)throw Git.GitFailure.From(result);}}
 public ConfiguredTool? Get(string kind){var row=db.Set<DesktopPreferences>().AsNoTracking().SingleOrDefault(x=>x.Id==1);var value=row is null?new DesktopToolSettings():JsonSerializer.Deserialize<DesktopToolSettings>(row.Json)??new();return kind switch{"diff"=>value.Diff,"merge"=>value.Merge,"shell"=>value.Shell,_=>null};}
}
