using GitCosmos.Application.Common;
using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.Common.Localization;
using GitCosmos.Application.DTOs.Requests.Statistics;
using GitCosmos.Application.DTOs.Responses.Statistics;
using GitCosmos.Application.Interfaces.Git;
using GitCosmos.Application.Validators;
using GitCosmos.Application.Validators.Statistics;
using GitCosmos.Domain.Entities;
using GitCosmos.Domain.Interfaces.Repositories;
namespace GitCosmos.Application.UseCases.Statistics;
public class RepositoryStatisticsUseCase(IRepositoryCatalogRepository catalog,IWorkspaceRepository workspaces,IRepositoryLinkRepository links,IRepositoryStatisticsReader reader)
{
 private async Task<IReadOnlyList<GitRepository>> FindAsync(int repositoryId,int workspaceId,CancellationToken ct)
 {
  if(workspaceId==0)return [await catalog.FindAsync(repositoryId,ct)??throw new NotFoundAppException(LocalizedText.Get("repository.link_not_found"))];
  if(!await workspaces.ExistsAsync(workspaceId,ct))throw new NotFoundAppException(LocalizedText.Get("workspace.not_found"));
  var repositories=await links.GetAllAsync(workspaceId,ct);
  if(repositoryId==0)return repositories.ToArray();
  return [repositories.SingleOrDefault(repo=>repo.Id==repositoryId)??throw new NotFoundAppException(LocalizedText.Get("repository.link_not_found"))];
 }
 public async Task<CustomResponse<StatisticsResponse>> GetAsync(StatisticsRequest request,CancellationToken ct)
 {
  new StatisticsRequestValidator().ValidateAndThrowApp(request);
  var repositories=await FindAsync(request.RepositoryId,request.WorkspaceId,ct);
  var unique=new Dictionary<string,StatisticsCommit>(StringComparer.OrdinalIgnoreCase);var rows=new List<StatisticsRepository>();var occurrences=0;
  foreach(var repo in repositories.OrderBy(repo=>repo.Id))
  {
   ct.ThrowIfCancellationRequested();
   try
   {
    var result=await reader.ReadAsync(repo.LocalPath,request.Reference,request.From,request.To,ct);
    var selected=result.Commits.Where(commit=>DateOnly.FromDateTime(commit.CommittedAt.UtcDateTime)>=request.From&&DateOnly.FromDateTime(commit.CommittedAt.UtcDateTime)<=request.To&&(request.Author.Length==0||AuthorKey(commit).Equals(request.Author,StringComparison.OrdinalIgnoreCase))).DistinctBy(commit=>commit.Sha,StringComparer.OrdinalIgnoreCase).ToArray();
    if(unique.Count+selected.Count(commit=>!unique.ContainsKey(commit.Sha))>200000)throw new OperationFailedAppException(LocalizedText.Get("statistics.limit"));
    foreach(var commit in selected)unique.TryAdd(commit.Sha,commit);
    occurrences+=selected.Length;rows.Add(new(repo.Id,repo.Name,result.ReferenceSha,selected.Length,null));
   }
   catch(AppException failure){rows.Add(new(repo.Id,repo.Name,"",0,failure.Message));}
  }
  var months=new List<StatisticsMonth>();var counts=unique.Values.GroupBy(commit=>commit.CommittedAt.UtcDateTime.ToString("yyyy-MM",global::System.Globalization.CultureInfo.InvariantCulture)).ToDictionary(group=>group.Key,group=>group.Count());
  for(var month=new DateOnly(request.From.Year,request.From.Month,1);month<=request.To;month=month.AddMonths(1)){var key=month.ToString("yyyy-MM",global::System.Globalization.CultureInfo.InvariantCulture);months.Add(new(key,counts.GetValueOrDefault(key)));}
  var authors=unique.Values.GroupBy(AuthorKey,StringComparer.OrdinalIgnoreCase).Select(group=>new StatisticsContributor(group.Key,group.First().Author,group.First().Email,group.Count(),Math.Round(100d*group.Count()/unique.Count,2))).OrderByDescending(author=>author.Commits).ThenBy(author=>author.Key,StringComparer.Ordinal).ToArray();
  return CustomResponse<StatisticsResponse>.Ok(new(unique.Count,occurrences-unique.Count,months,authors,rows));
 }
 public async Task<CustomResponse<StatisticsTree>> TreeAsync(StatisticsTreeRequest request,CancellationToken ct)
 {
  new StatisticsTreeRequestValidator().ValidateAndThrowApp(request);var repo=(await FindAsync(request.RepositoryId,request.WorkspaceId,ct)).Single();
  return CustomResponse<StatisticsTree>.Ok(await reader.TreeAsync(repo.LocalPath,request.Reference,request.Path.TrimEnd('/'),ct));
 }
 private static string AuthorKey(StatisticsCommit commit)=>string.IsNullOrWhiteSpace(commit.Email)?"name:"+commit.Author.Trim().ToLowerInvariant():commit.Email.Trim().ToLowerInvariant();
}
