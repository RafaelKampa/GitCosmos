using System.Text.Json;
using GitCosmos.Application.Common.Profiles;
using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.Common.Localization;
using GitCosmos.Application.DTOs.Requests.Profile;
using GitCosmos.Application.Interfaces.Services;
using Microsoft.AspNetCore.Mvc.Filters;
namespace GitCosmos.API.Filters;

public class GitProfileOperationFilter(IGitProfileService profiles) : IAsyncActionFilter
{
    private static readonly HashSet<string> Controllers = ["RepositoryAdvanced", "RepositoryBranch", "RepositoryEdit", "RepositoryLines", "LocalFiles", "RepositoryStash", "RepositoryConflict", "RepositoryClone", "RepositoryCatalog", "CommitExplorer", "RepositoryInitialization"];
    public async Task OnActionExecutionAsync(ActionExecutingContext context, ActionExecutionDelegate next)
    {
        if (!Controllers.Contains(context.RouteData.Values["controller"]?.ToString() ?? "")) { await next(); return; }
        var args = context.ActionArguments.Where(x => x.Value is not CancellationToken).ToDictionary(x => x.Key, x => x.Value);
        var json = JsonSerializer.SerializeToElement(args, new JsonSerializerOptions(JsonSerializerDefaults.Web));
        var scopes = new HashSet<(int Repository, int Workspace)>(); var accounts = new HashSet<string>();
        void Read(JsonElement node)
        {
            if (node.ValueKind == JsonValueKind.Object)
            {
                if (node.TryGetProperty("repositoryId", out var r) || node.TryGetProperty("workspaceId", out _))
                {
                    var repo = r.ValueKind == JsonValueKind.Number && r.TryGetInt32(out var rv) ? rv : 0;
                    var ws = node.TryGetProperty("workspaceId", out var w) && w.ValueKind == JsonValueKind.Number && w.TryGetInt32(out var wv) ? wv : 0; scopes.Add((repo, ws));
                }
                if (node.TryGetProperty("accountId", out var a) && a.ValueKind == JsonValueKind.String && a.GetString() is { Length: > 0 } value) accounts.Add(value);
                if (node.TryGetProperty("profileId", out var explicitProfile) && explicitProfile.ValueKind != JsonValueKind.Null)
                {
                    if (explicitProfile.ValueKind != JsonValueKind.Number || !explicitProfile.TryGetInt32(out var profileId) || profileId <= 0) throw Invalid();
                    accounts.Add(profileId.ToString(System.Globalization.CultureInfo.InvariantCulture));
                }
                foreach (var item in node.EnumerateObject()) Read(item.Value);
            }
            else if (node.ValueKind == JsonValueKind.Array) foreach (var item in node.EnumerateArray()) Read(item);
        }
        Read(json); if (scopes.Count > 1 || accounts.Count > 1) throw Invalid(); var target = scopes.SingleOrDefault();
        var choice = context.HttpContext.Request.Headers["X-GitCosmos-Profile"].ToString(); if (choice.Length == 0) choice = accounts.SingleOrDefault() ?? "";
        if (accounts.Count > 0 && !accounts.Contains(choice)) throw Invalid();
        if (!GitProfileExecution.ValidAlternative(choice)) throw Invalid();
        int? alternative = choice.Length == 0 ? null : choice == "machine" ? 0 : int.Parse(choice, System.Globalization.CultureInfo.InvariantCulture);
        context.HttpContext.Response.Headers["X-GitCosmos-Repository"] = target.Repository.ToString(); context.HttpContext.Response.Headers["X-GitCosmos-Workspace"] = target.Workspace.ToString();
        GitExecutionProfile profile;
        try { profile = await profiles.ResolveAsync(new(target.Repository, target.Workspace), alternative, context.HttpContext.RequestAborted); }
        catch (OperationFailedAppException failure) when (failure.ErrorCode == "git_authentication")
        {
            if (failure.Data["ProfileName"] is string name) context.HttpContext.Response.Headers["X-GitCosmos-Profile-Name"] = Uri.EscapeDataString(name);
            if (failure.Data["ProfileId"] is int id) context.HttpContext.Response.Headers["X-GitCosmos-Effective-Profile"] = id.ToString(System.Globalization.CultureInfo.InvariantCulture);
            throw;
        }
        context.HttpContext.Response.Headers["X-GitCosmos-Effective-Profile"] = profile.Id?.ToString() ?? "machine";
        context.HttpContext.Response.Headers["X-GitCosmos-Profile-Name"] = Uri.EscapeDataString(profile.Name);
        context.HttpContext.Response.Headers["X-GitCosmos-Repository"] = target.Repository.ToString(); context.HttpContext.Response.Headers["X-GitCosmos-Workspace"] = target.Workspace.ToString();
        using var scope = GitProfileExecution.Enter(profile); await next();
    }
    private static ValidationAppException Invalid() => new(LocalizedText.Get("profile.invalid"));
}
