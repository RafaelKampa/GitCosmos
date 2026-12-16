using System.Text.Json.Nodes;
using GitCosmos.Application.Interfaces.Repositories;
using GitCosmos.Domain.Entities;
using GitCosmos.Infrastructure.Data;
using GitCosmos.Infrastructure.Git;
using Microsoft.EntityFrameworkCore;
namespace GitCosmos.Infrastructure.Repositories;
public class GitInstallationRepository(GitCosmosDbContext db,GitExecutableSelection selection):IGitInstallationRepository
{
    public async Task<GitInstallationSettings> GetAsync(CancellationToken ct)
    {
        var row=await db.DesktopPreferences.AsNoTracking().SingleOrDefaultAsync(item=>item.Id==1,ct);
        var selected=row is null?"":JsonNode.Parse(row.Json)?["GitInstallationPath"]?.GetValue<string>()??"";
        var candidates=selection.Candidates().ToArray();
        var paths=candidates.Prepend(selected).Append(selection.CurrentPath??"").Where(path=>path.Length>0).Distinct(StringComparer.OrdinalIgnoreCase).ToArray();
        var installations=await ProbeAll(paths,ct);
        var proposed=selected.Length>0?installations.First(item=>item.Path==selected):installations.FirstOrDefault(item=>item.Available&&candidates.Contains(item.Path,StringComparer.OrdinalIgnoreCase))??new("","",false);
        var executable=proposed.Available?proposed.Path:"";
        selection.Initialize(executable);
        var active=installations.FirstOrDefault(item=>item.Path==selection.CurrentPath)??new(selection.CurrentPath??"","",false);
        return new(selected,active,installations,!string.Equals(executable,selection.CurrentPath,StringComparison.OrdinalIgnoreCase));
    }
    public async Task<GitInstallation> ValidateAsync(string path,CancellationToken ct)
    {
        if(path.Length>0)return await selection.ProbeAsync(path,ct);
        return (await ProbeAll(selection.Candidates().ToArray(),ct)).FirstOrDefault(item=>item.Available)??new("","",false);
    }
    private async Task<List<GitInstallation>> ProbeAll(string[] paths,CancellationToken ct){var results=new List<GitInstallation>();foreach(var group in paths.Chunk(2))results.AddRange(await Task.WhenAll(group.Select(path=>selection.ProbeAsync(path,ct))));return results;}
    public async Task SaveAsync(string path,CancellationToken ct)
    {
        var row=await db.DesktopPreferences.FindAsync([1],ct);if(row is null){row=new();db.Add(row);}
        var document=JsonNode.Parse(row.Json)??new JsonObject();document["GitInstallationPath"]=path;row.Json=document.ToJsonString();await db.SaveChangesAsync(ct);
        await GetAsync(ct);
    }
}
