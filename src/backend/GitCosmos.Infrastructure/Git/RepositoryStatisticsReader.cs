using System.Globalization;
using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.Common.Localization;
using GitCosmos.Application.Interfaces.Git;
using GitCosmos.Application.Validators.Statistics;
namespace GitCosmos.Infrastructure.Git;
public class RepositoryStatisticsReader(IBoundedGitProcessRunner runner,IGitRepositoryInspector inspector):IRepositoryStatisticsReader
{
 private static readonly SemaphoreSlim Slots=new(2,2);
 public const int MaximumItems=100000;
 private async Task<T> GuardAsync<T>(string root,Func<Task<T>> read,CancellationToken ct)
 {
  await Slots.WaitAsync(ct);
  try{var inspected=await inspector.InspectAsync(root,ct);if(!inspected.LocalPath.Equals(Path.TrimEndingDirectorySeparator(Path.GetFullPath(root)),StringComparison.OrdinalIgnoreCase))throw Invalid();return await read();}
  finally{Slots.Release();}
 }
 private async Task<string> RunAsync(string root,IReadOnlyList<string> args,int limit,CancellationToken ct)
 {
  var result=await runner.RunLimitedAsync(root,args,limit,ct);if(result.Truncated)throw Limit();if(result.ExitCode!=0)throw GitFailure.From(result);return result.Output;
 }
 private async Task<string> ResolveAsync(string root,string reference,CancellationToken ct)
 {
  if(!StatisticsRequestValidator.ValidReference(reference))throw Invalid();
  var result=await runner.RunLimitedAsync(root,["rev-parse","--verify","--quiet","--end-of-options",reference+"^{commit}"],256,ct);
  if(result.Truncated)throw Limit();if(result.ExitCode!=0){if(result.ExitCode==1){if(reference=="HEAD")return "";throw new ValidationAppException(LocalizedText.Get("statistics.reference_not_found"));}throw GitFailure.From(result);}
  var sha=result.Output.Trim();if(!GitHistoryParser.IsSha(sha))throw Invalid();return sha;
 }
 public Task<StatisticsHistory> ReadAsync(string root,string reference,DateOnly from,DateOnly to,CancellationToken ct)=>GuardAsync(root,async()=>
 {
  var sha=await ResolveAsync(root,reference,ct);if(sha.Length==0)return new StatisticsHistory("",[]);
  // --since-as-filter traverses commits with out-of-order timestamps without pruning their ancestors.
  var output=await RunAsync(root,["log","--no-show-signature","--no-notes","--encoding=UTF-8","--format=%H%x00%an%x00%ae%x00%cI","-z","--max-count=100001","--since-as-filter="+from.ToString("yyyy-MM-dd",CultureInfo.InvariantCulture)+"T00:00:00Z","--until="+to.ToString("yyyy-MM-dd",CultureInfo.InvariantCulture)+"T23:59:59Z",sha,"--"],16_000_000,ct);
  return new StatisticsHistory(sha,ParseCommits(output));
 },ct);
 public static IReadOnlyList<StatisticsCommit> ParseCommits(string output)
 {
  if(output.Length==0)return [];
  var fields=output.Split('\0');if(fields[^1]!=""||(fields.Length-1)%4!=0)throw Invalid();if((fields.Length-1)/4>MaximumItems)throw Limit();
  var commits=new List<StatisticsCommit>();for(var index=0;index<fields.Length-1;index+=4){if(!GitHistoryParser.IsSha(fields[index])||!DateTimeOffset.TryParse(fields[index+3],CultureInfo.InvariantCulture,DateTimeStyles.None,out var date))throw Invalid();commits.Add(new(fields[index],fields[index+1],fields[index+2],date));}return commits;
 }
 public Task<StatisticsTree> TreeAsync(string root,string reference,string path,CancellationToken ct)=>GuardAsync(root,async()=>
 {
  if(!StatisticsTreeRequestValidator.ValidPath(path))throw Invalid();
  var sha=await ResolveAsync(root,reference,ct);if(sha.Length==0)return new StatisticsTree("",path,[],0,0);
  var prefix=path.Length==0?"":path.TrimEnd('/')+"/";
  var args=new List<string>{"--literal-pathspecs","ls-tree","-r","-l","-z","--full-tree",sha,"--"};if(prefix.Length>0)args.Add(prefix);
  var output=await RunAsync(root,args,16_000_000,ct);return ParseTree(sha,path,output);
 },ct);
 public static StatisticsTree ParseTree(string sha,string path,string output)
 {
  var prefix=path.Length==0?"":path.TrimEnd('/')+"/";var groups=new Dictionary<string,StatisticsTreeItem>(StringComparer.Ordinal);var records=output.Split('\0',StringSplitOptions.RemoveEmptyEntries);if(records.Length>MaximumItems)throw Limit();
  foreach(var record in records)
  {
   var tab=record.IndexOf('\t');if(tab<0)throw Invalid();var fields=record[..tab].Split(' ',StringSplitOptions.RemoveEmptyEntries);if(fields.Length!=4||!GitHistoryParser.IsSha(fields[2])||fields[0] is not ("100644" or "100755" or "120000" or "160000"))throw Invalid();
   var file=record[(tab+1)..];if(!file.StartsWith(prefix,StringComparison.Ordinal)||file.Length<=prefix.Length)throw Invalid();
   long bytes=0;if(fields[0]!="160000"&&(!long.TryParse(fields[3],NumberStyles.None,CultureInfo.InvariantCulture,out bytes)||bytes<0))throw Invalid();
   var tail=file[prefix.Length..];var slash=tail.IndexOf('/');var directory=slash>=0;var child=directory?prefix+tail[..slash]:file;var kind=directory?"directory":fields[0]=="160000"?"submodule":fields[0]=="120000"?"symlink":"file";
   var previous=groups.GetValueOrDefault(child);var total=(decimal)(previous?.Bytes??0)+bytes;if(total>long.MaxValue)throw Limit();groups[child]=new(child,kind,(long)total,(previous?.Files??0)+1);
  }
  var sum=groups.Values.Sum(item=>(decimal)item.Bytes);if(sum>long.MaxValue)throw Limit();
  return new(sha,path,groups.Values.OrderByDescending(item=>item.Bytes).ThenBy(item=>item.Path,StringComparer.Ordinal).ToArray(),(long)sum,records.Length);
 }
 private static ValidationAppException Invalid()=>new(LocalizedText.Get("statistics.invalid"));
 private static OperationFailedAppException Limit()=>new(LocalizedText.Get("statistics.limit"));
}
