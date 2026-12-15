using GitCosmos.API.Controllers;
using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.DTOs.Requests.Statistics;
using GitCosmos.Application.Interfaces.Git;
using GitCosmos.Application.Services;
using GitCosmos.Application.Validators.Statistics;
using GitCosmos.Domain.Entities;
using GitCosmos.Domain.Interfaces.Repositories;
using GitCosmos.Infrastructure.Git;
using Microsoft.AspNetCore.Mvc;
using Moq;
namespace GitCosmos.Application.Tests;
public class RepositoryStatisticsTests
{
 private const string Sha="aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",Other="bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";
 private static readonly DateOnly From=new(2026,1,1),To=new(2026,3,31);
 private static StatisticsCommit Commit(string sha=Sha,string name="User",string email="user@example.com",string date="2026-01-01T00:00:00Z")=>new(sha,name,email,DateTimeOffset.Parse(date));
 private static (RepositoryStatisticsService Service,Mock<IRepositoryStatisticsReader> Reader,Mock<IRepositoryCatalogRepository> Catalog,Mock<IWorkspaceRepository> Workspaces,Mock<IRepositoryLinkRepository> Links) Setup()
 {
  var reader=new Mock<IRepositoryStatisticsReader>();var catalog=new Mock<IRepositoryCatalogRepository>();var workspaces=new Mock<IWorkspaceRepository>();var links=new Mock<IRepositoryLinkRepository>();
  catalog.Setup(x=>x.FindAsync(1,It.IsAny<CancellationToken>())).ReturnsAsync(new GitRepository{Id=1,Name="One",LocalPath="one"});workspaces.Setup(x=>x.ExistsAsync(5,It.IsAny<CancellationToken>())).ReturnsAsync(true);links.Setup(x=>x.GetAllAsync(5,It.IsAny<CancellationToken>())).ReturnsAsync([new(){Id=1,Name="One",LocalPath="one"},new(){Id=2,Name="Two",LocalPath="two"}]);
  reader.Setup(x=>x.ReadAsync(It.IsAny<string>(),It.IsAny<string>(),It.IsAny<DateOnly>(),It.IsAny<DateOnly>(),It.IsAny<CancellationToken>())).ReturnsAsync(new StatisticsHistory(Sha,[Commit()]));
  reader.Setup(x=>x.TreeAsync(It.IsAny<string>(),It.IsAny<string>(),It.IsAny<string>(),It.IsAny<CancellationToken>())).ReturnsAsync(new StatisticsTree(Sha,"",[],0,0));
  return(new(catalog.Object,workspaces.Object,links.Object,reader.Object),reader,catalog,workspaces,links);
 }
 [Fact]
 public async Task WorkspaceDeduplicatesSharedShasButPreservesRepositoryCountsAndZeroMonths()
 {
  var setup=Setup();setup.Reader.Setup(x=>x.ReadAsync("two","HEAD",From,To,default)).ReturnsAsync(new StatisticsHistory(Other,[Commit(),Commit(Other,"Another","other@example.com","2026-03-31T23:59:59Z"),Commit(Other)]));
  var result=(await setup.Service.GetAsync(new(0,5,From,To),default)).Result!;
  Assert.Equal(2,result.TotalCommits);Assert.Equal(1,result.SharedCommits);Assert.Equal([1,0,1],result.Months.Select(month=>month.Commits));Assert.Equal([1,2],result.Repositories.Select(repo=>repo.Commits));Assert.All(result.Contributors,author=>Assert.Equal(50,author.Participation));
 }
 [Theory][InlineData("user@example.com",1)][InlineData("USER@EXAMPLE.COM",1)][InlineData("missing@example.com",0)][InlineData("name:user",1)]
 public async Task AuthorAndUtcDateFiltersAreExact(string author,int expected)
 {
  var setup=Setup();setup.Reader.Setup(x=>x.ReadAsync("one","HEAD",From,To,default)).ReturnsAsync(new StatisticsHistory(Sha,[Commit(email:author.StartsWith("name:")?"":" USER@EXAMPLE.COM "),Commit(Other,date:"2025-12-31T23:59:59Z"),Commit(new string('c',40),date:"2026-04-01T00:00:00Z")]));
  Assert.Equal(expected,(await setup.Service.GetAsync(new(1,0,From,To,Author:author),default)).Result!.TotalCommits);
 }
 [Fact]
 public async Task EmptyRepositoriesAndFailuresAreExplicitAndCancellationPropagates()
 {
  var setup=Setup();setup.Reader.Setup(x=>x.ReadAsync("one","HEAD",From,To,default)).ReturnsAsync(new StatisticsHistory("",[]));setup.Reader.Setup(x=>x.ReadAsync("two","HEAD",From,To,default)).ThrowsAsync(new OperationFailedAppException("Git failed"));
  var result=(await setup.Service.GetAsync(new(0,5,From,To),default)).Result!;Assert.Equal(0,result.TotalCommits);Assert.Empty(result.Contributors);Assert.All(result.Months,month=>Assert.Equal(0,month.Commits));Assert.Equal("Git failed",result.Repositories[1].Error);
  setup.Links.Setup(x=>x.GetAllAsync(5,default)).ReturnsAsync([]);Assert.Empty((await setup.Service.GetAsync(new(0,5,From,To),default)).Result!.Repositories);
  using var cancelled=new CancellationTokenSource();cancelled.Cancel();await Assert.ThrowsAnyAsync<OperationCanceledException>(()=>setup.Service.GetAsync(new(1,0,From,To),cancelled.Token));
  setup.Reader.Setup(x=>x.ReadAsync("one","HEAD",From,To,default)).ThrowsAsync(new OperationCanceledException());await Assert.ThrowsAnyAsync<OperationCanceledException>(()=>setup.Service.GetAsync(new(1,0,From,To),default));
 }
 [Fact]
 public async Task ScopeMembershipAndMissingResourcesAreValidatedBeforeReading()
 {
  var setup=Setup();await Assert.ThrowsAsync<NotFoundAppException>(()=>setup.Service.GetAsync(new(9,0,From,To),default));await Assert.ThrowsAsync<NotFoundAppException>(()=>setup.Service.GetAsync(new(1,99,From,To),default));await Assert.ThrowsAsync<NotFoundAppException>(()=>setup.Service.TreeAsync(new(9,5),default));
  Assert.Equal(1,(await setup.Service.GetAsync(new(1,5,From,To),default)).Result!.TotalCommits);await setup.Service.TreeAsync(new(1,5,"main","folder/"),default);setup.Reader.Verify(x=>x.TreeAsync("one","main","folder",default),Times.Once);
  var controller=new RepositoryStatisticsController(setup.Service);Assert.IsType<OkObjectResult>(await controller.Get(new(1,0,From,To),default));Assert.IsType<OkObjectResult>(await controller.Tree(new(1,0),default));
 }
 [Fact]
 public async Task WorkspaceAggregationStopsBeforeAnOversizedRepositoryIsAdded()
 {
  var setup=Setup();var commits=Enumerable.Range(1,200001).Select(index=>Commit(index.ToString("x40"))).ToArray();setup.Reader.Setup(x=>x.ReadAsync("two","HEAD",From,To,default)).ReturnsAsync(new StatisticsHistory(Other,commits));
  var result=(await setup.Service.GetAsync(new(0,5,From,To),default)).Result!;Assert.Equal(1,result.TotalCommits);Assert.NotNull(result.Repositories[1].Error);Assert.Equal(0,result.Repositories[1].Commits);
 }
 [Theory][InlineData(0,0)][InlineData(-1,5)][InlineData(1,-1)]
 public async Task RejectsInvalidScopes(int repo,int workspace)=>await Assert.ThrowsAsync<ValidationAppException>(()=>Setup().Service.GetAsync(new(repo,workspace,From,To),default));
 [Fact]
 public async Task ValidatesDateRangesReferencesAuthorsAndTreePaths()
 {
  var service=Setup().Service;foreach(var query in new[]{new StatisticsRequest(1,0,To,From),new(1,0,new(1960,1,1),To),new(1,0,new(2000,1,1),To),new(1,0,From,new(9999,12,31)),new(1,0,From,To,Reference:null!),new(1,0,From,To,Reference:""),new(1,0,From,To,Reference:"-x"),new(1,0,From,To,Reference:new string('x',256)),new(1,0,From,To,Reference:"bad\n"),new(1,0,From,To,Author:null!),new(1,0,From,To,Author:new string('x',255)),new(1,0,From,To,Author:"bad\n")})await Assert.ThrowsAsync<ValidationAppException>(()=>service.GetAsync(query,default));
  foreach(var path in new[]{"../x","a/./b","/root","C:/root","a\\b","bad\0",new string('x',4097),null!})await Assert.ThrowsAsync<ValidationAppException>(()=>service.TreeAsync(new(1,0,Path:path),default));
  Assert.True(StatisticsRequestValidator.ValidReference("refs/heads/main"));Assert.True(StatisticsTreeRequestValidator.ValidPath("src/space name"));await Assert.ThrowsAsync<ValidationAppException>(()=>service.TreeAsync(new(0,-1),default));
 }
 private static (RepositoryStatisticsReader Reader,Mock<IBoundedGitProcessRunner> Runner,Mock<IGitRepositoryInspector> Inspector,string Root) Git()
 {
  var root=Path.GetFullPath(Path.Combine(Path.GetTempPath(),"gitcosmos-statistics-mock"));var runner=new Mock<IBoundedGitProcessRunner>();var inspector=new Mock<IGitRepositoryInspector>();inspector.Setup(x=>x.InspectAsync(root,It.IsAny<CancellationToken>())).ReturnsAsync(new LocalGitRepository("Repo",root,"KEY"));runner.Setup(x=>x.RunLimitedAsync(root,It.IsAny<IReadOnlyList<string>>(),It.IsAny<int>(),It.IsAny<CancellationToken>())).ReturnsAsync((string _,IReadOnlyList<string> args,int _,CancellationToken _)=>new LimitedGitOutput(0,args[0]=="rev-parse"?Sha+"\n":args[0]=="log"?$"{Sha}\0Name\0email@example.com\02026-01-01T00:00:00Z\0":$"100644 blob {Sha} 12\tsrc/file.txt\0",false));return(new(runner.Object,inspector.Object),runner,inspector,root);
 }
 [Fact]
 public async Task ReaderUsesImmutableRevisionsBoundedMetadataAndLiteralFolderArguments()
 {
  var git=Git();var history=await git.Reader.ReadAsync(git.Root,"main",From,To,default);Assert.Single(history.Commits);Assert.Equal(Sha,history.ReferenceSha);git.Runner.Verify(x=>x.RunLimitedAsync(git.Root,It.Is<IReadOnlyList<string>>(args=>args[0]=="log"&&args.Contains(Sha)&&args.Contains("--max-count=100001")&&args.Contains("--since-as-filter=2026-01-01T00:00:00Z")),16000000,default),Times.Once);
  var tree=await git.Reader.TreeAsync(git.Root,"main","src",default);Assert.Equal(12,tree.Bytes);Assert.Single(tree.Items);git.Runner.Verify(x=>x.RunLimitedAsync(git.Root,It.Is<IReadOnlyList<string>>(args=>args[0]=="--literal-pathspecs"&&args.Last()=="src/"),16000000,default),Times.Once);
  Assert.Equal("directory",Assert.Single((await git.Reader.TreeAsync(git.Root,"main","",default)).Items).Kind);
 }
 [Theory][InlineData(1,false,"HEAD",true)][InlineData(1,false,"missing",false)][InlineData(2,false,"HEAD",false)][InlineData(0,true,"HEAD",false)]
 public async Task ResolvingUnbornAndInvalidRevisionsIsExplicit(int exit,bool truncated,string reference,bool empty)
 {
  var git=Git();git.Runner.Setup(x=>x.RunLimitedAsync(git.Root,It.Is<IReadOnlyList<string>>(args=>args[0]=="rev-parse"),256,default)).ReturnsAsync(new LimitedGitOutput(exit,"bad",truncated));
  if(empty){Assert.Empty((await git.Reader.ReadAsync(git.Root,reference,From,To,default)).Commits);Assert.Empty((await git.Reader.TreeAsync(git.Root,reference,"",default)).Items);}else await Assert.ThrowsAnyAsync<AppException>(()=>git.Reader.ReadAsync(git.Root,reference,From,To,default));
 }
 [Theory][InlineData("pt-BR")][InlineData("en")][InlineData("es")]
 public async Task MissingReferenceExplainsTheReadFailureWithoutSuggestingRepositoryMutation(string language)
 {
  var previous=GitCosmos.Application.Common.Localization.RequestLanguage.Current;
  try{
   GitCosmos.Application.Common.Localization.RequestLanguage.Current=language;var git=Git();git.Runner.Setup(x=>x.RunLimitedAsync(git.Root,It.Is<IReadOnlyList<string>>(args=>args[0]=="rev-parse"),256,default)).ReturnsAsync(new LimitedGitOutput(1,"",false));
   var failure=await Assert.ThrowsAsync<ValidationAppException>(()=>git.Reader.ReadAsync(git.Root,"missing",From,To,default));Assert.Equal(GitCosmos.Application.Common.Localization.LocalizedText.Get("statistics.reference_not_found"),failure.Message);
   var treeFailure=await Assert.ThrowsAsync<ValidationAppException>(()=>git.Reader.TreeAsync(git.Root,"missing","",default));Assert.Equal(failure.Message,treeFailure.Message);
   git.Runner.Verify(x=>x.RunLimitedAsync(git.Root,It.Is<IReadOnlyList<string>>(args=>args[0]=="log"||args[0]=="--literal-pathspecs"),It.IsAny<int>(),default),Times.Never);
  }finally{GitCosmos.Application.Common.Localization.RequestLanguage.Current=previous;}
 }
 [Theory][InlineData(1,false)][InlineData(0,true)]
 public async Task ReaderReportsGitFailuresAndTruncation(int exit,bool truncated)
 {
  var git=Git();git.Runner.Setup(x=>x.RunLimitedAsync(git.Root,It.Is<IReadOnlyList<string>>(args=>args[0]=="log"),16000000,default)).ReturnsAsync(new LimitedGitOutput(exit,"failure",truncated));await Assert.ThrowsAnyAsync<AppException>(()=>git.Reader.ReadAsync(git.Root,"HEAD",From,To,default));
 }
 [Fact]
 public async Task ReaderHonorsCancellationAndReleasesItsReadSlotAfterFailure()
 {
  var git=Git();using var cancel=new CancellationTokenSource();cancel.Cancel();await Assert.ThrowsAnyAsync<OperationCanceledException>(()=>git.Reader.ReadAsync(git.Root,"HEAD",From,To,cancel.Token));git.Inspector.Verify(x=>x.InspectAsync(It.IsAny<string>(),cancel.Token),Times.Never);
  git.Runner.Setup(x=>x.RunLimitedAsync(git.Root,It.Is<IReadOnlyList<string>>(args=>args[0]=="log"),16000000,default)).ThrowsAsync(new OperationCanceledException());await Assert.ThrowsAnyAsync<OperationCanceledException>(()=>git.Reader.ReadAsync(git.Root,"HEAD",From,To,default));
  Assert.NotEmpty((await git.Reader.TreeAsync(git.Root,"HEAD","",default)).Items);
 }
 [Fact]
 public async Task ReaderRejectsChangedRootsAndMalformedReferencesWithoutReadingObjects()
 {
  var git=Git();await Assert.ThrowsAsync<ValidationAppException>(()=>git.Reader.ReadAsync(git.Root,"--all",From,To,default));await Assert.ThrowsAsync<ValidationAppException>(()=>git.Reader.TreeAsync(git.Root,"HEAD","..",default));git.Inspector.Setup(x=>x.InspectAsync(git.Root,default)).ReturnsAsync(new LocalGitRepository("Other",git.Root+"-other","OTHER"));await Assert.ThrowsAsync<ValidationAppException>(()=>git.Reader.ReadAsync(git.Root,"HEAD",From,To,default));
  git=Git();git.Runner.Setup(x=>x.RunLimitedAsync(git.Root,It.Is<IReadOnlyList<string>>(args=>args[0]=="rev-parse"),256,default)).ReturnsAsync(new LimitedGitOutput(0,"not-a-sha",false));await Assert.ThrowsAsync<ValidationAppException>(()=>git.Reader.TreeAsync(git.Root,"HEAD","",default));
 }
 [Fact]
 public void ParsersHandleUnicodeZeroByteFilesSymlinksSubmodulesAndBoundedResults()
 {
  Assert.Empty(RepositoryStatisticsReader.ParseCommits(""));Assert.Empty(RepositoryStatisticsReader.ParseTree(Sha,"","").Items);
  var tree=RepositoryStatisticsReader.ParseTree(Sha,"",$"100644 blob {Sha} 0\tempty\0"+$"100755 blob {Sha} 10\tsrc/á.txt\0"+$"120000 blob {Sha} 3\tsrc/link\0"+$"160000 commit {Other} -\tmodule\0");Assert.Equal(13,tree.Bytes);Assert.Equal(4,tree.Files);Assert.Equal(2,tree.Items.Single(item=>item.Path=="src").Files);Assert.Equal("submodule",tree.Items.Single(item=>item.Path=="module").Kind);
  Assert.Equal("symlink",RepositoryStatisticsReader.ParseTree(Sha,"src",$"120000 blob {Sha} 3\tsrc/link\0").Items[0].Kind);
  Assert.Throws<OperationFailedAppException>(()=>RepositoryStatisticsReader.ParseCommits(string.Concat(Enumerable.Repeat($"{Sha}\0A\0e\02026-01-01T00:00:00Z\0",100001))));
  Assert.Throws<OperationFailedAppException>(()=>RepositoryStatisticsReader.ParseTree(Sha,"",string.Concat(Enumerable.Repeat($"100644 blob {Sha} 1\tx\0",100001))));
 }
 [Theory][InlineData("bad")][InlineData("bad\0")][InlineData("bad\0a\0b\0now\0")]
 public void RejectsMalformedCommitMetadata(string value)=>Assert.Throws<ValidationAppException>(()=>RepositoryStatisticsReader.ParseCommits(value));
 [Fact]
 public void CommitParserRejectsMalformedTimestampsForOtherwiseValidRecords()=>Assert.Throws<ValidationAppException>(()=>RepositoryStatisticsReader.ParseCommits($"{Sha}\0A\0email\0not-a-date\0"));
 [Fact]
 public void TreeParserRejectsMalformedMetadataAndOverflow()
 {
  foreach(var record in new[]{"bad",$"100644 {Sha}\tx\0",$"100644 blob bad 1\tx\0",$"000000 blob {Sha} 1\tx\0",$"100644 blob {Sha} -1\tx\0",$"100644 blob {Sha} size\tx\0",$"100644 blob {Sha} 1\t\0"})Assert.Throws<ValidationAppException>(()=>RepositoryStatisticsReader.ParseTree(Sha,"",record));
  Assert.Throws<ValidationAppException>(()=>RepositoryStatisticsReader.ParseTree(Sha,"folder",$"100644 blob {Sha} 1\tother/file\0"));
  Assert.Throws<OperationFailedAppException>(()=>RepositoryStatisticsReader.ParseTree(Sha,"",$"100644 blob {Sha} {long.MaxValue}\tdir/a\0"+$"100644 blob {Sha} 1\tdir/b\0"));
  Assert.Throws<OperationFailedAppException>(()=>RepositoryStatisticsReader.ParseTree(Sha,"",$"100644 blob {Sha} {long.MaxValue}\ta\0"+$"100644 blob {Sha} 1\tb\0"));
 }
 [Fact]
 public async Task RealGitCountsImmutableCommitsAndBlobBytesWithoutChangingTheIndex()
 {
  await using var fixture=await GitTestDirectory.CreateAsync();var root=fixture.RepositoryPath;var runner=new GitProcessRunner("git",TimeSpan.FromSeconds(10));var reader=new RepositoryStatisticsReader(runner,new GitRepositoryInspector(runner));var date=DateOnly.FromDateTime(DateTime.UtcNow);
  Assert.Empty((await reader.ReadAsync(root,"HEAD",date.AddDays(-1),date.AddDays(1),default)).Commits);
  Directory.CreateDirectory(Path.Combine(root,"src"));await File.WriteAllBytesAsync(Path.Combine(root,"src","binary.dat"),[0,1,2,3]);await File.WriteAllTextAsync(Path.Combine(root,"empty.txt"),"");await fixture.RunAsync(root,"add","--all");await fixture.RunAsync(root,"-c","user.name=Stats Tests","-c","user.email=stats@example.invalid","commit","-qm","Statistics fixture");
  var index=await File.ReadAllBytesAsync(Path.Combine(root,".git","index"));var history=await reader.ReadAsync(root,"HEAD",date.AddDays(-1),date.AddDays(1),default);Assert.Single(history.Commits);var tree=await reader.TreeAsync(root,history.ReferenceSha,"",default);Assert.Equal(4,tree.Bytes);Assert.Equal(2,tree.Files);Assert.Equal(4,tree.Items.Single(item=>item.Path=="src").Bytes);var folder=await reader.TreeAsync(root,history.ReferenceSha,"src",default);Assert.Equal("src/binary.dat",Assert.Single(folder.Items).Path);Assert.Equal(index,await File.ReadAllBytesAsync(Path.Combine(root,".git","index")));
 }
}
