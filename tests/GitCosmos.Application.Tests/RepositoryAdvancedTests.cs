using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.Common.Profiles;
using GitCosmos.Application.DTOs.Requests.Repository;
using GitCosmos.Application.Interfaces.Git;
using GitCosmos.Application.Services;
using GitCosmos.Application.Validators.Repository;
using GitCosmos.Domain.Entities;
using GitCosmos.Domain.Interfaces.Repositories;
using GitCosmos.Infrastructure.Git;
using Moq;

namespace GitCosmos.Application.Tests;

public class RepositoryAdvancedTests
{
    [Fact]
    public async Task PullReviewsDirtyFilesAndSignsTheExplicitStashOption()
    {
        using var f=new Fixture {Status="modified"};var request=new RepositoryAdvancedRequest(1,Operation:"pull",Reference:"main");
        var plain=await f.Engine.PrepareAsync(f.Root,request,default);Assert.Empty(f.Writes);
        var automatic=await f.Engine.PrepareAsync(f.Root,request with{AutoStash=true},default);Assert.NotEqual(plain.Token,automatic.Token);Assert.Contains("stash apply --index",automatic.Commands.Single());
        f.Status="";var clean=await f.Engine.PrepareAsync(f.Root,request with{AutoStash=true},default);var result=await f.Engine.ExecuteAsync(f.Root,new(request with{AutoStash=true},clean.Token),default);Assert.True(result.Success);Assert.Single(f.Writes);Assert.Contains("pull",f.Writes[0]);
    }
    private const string Sha="aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
    private sealed class Fixture:IDisposable
    {
        public string Root {get;}=Path.Combine(Path.GetTempPath(),"GitCosmos-advanced-"+Guid.NewGuid().ToString("N"));
        public Mock<IBoundedGitProcessRunner> Reader {get;}=new();
        public Mock<IGitMutationRunner> Writer {get;}=new();
        public Mock<IGitRepositoryInspector> Inspector {get;}=new();
        public RepositoryAdvanced Engine {get;}
        public string Status="",Diff="",RemoteList="origin\nbackup\n",Stats="1\t0\tfile.txt\0";
        public bool Installed=true,ExistingDevelopment=false;
        public List<string[]> Writes {get;}=[];
        public Func<IReadOnlyList<string>,LimitedGitOutput?>? Override;
        public Func<IReadOnlyList<string>,LimitedGitOutput>? Write;
        public Fixture()
        {
            Directory.CreateDirectory(Path.Combine(Root,".git"));
            Inspector.Setup(x=>x.InspectAsync(Root,It.IsAny<CancellationToken>())).ReturnsAsync(new LocalGitRepository("Repo",Root,Root));
            Reader.Setup(x=>x.RunLimitedAsync(Root,It.IsAny<IReadOnlyList<string>>(),It.IsAny<int>(),It.IsAny<CancellationToken>())).ReturnsAsync((string _,IReadOnlyList<string> args,int _,CancellationToken _)=>Read(args));
            Writer.Setup(x=>x.RunAsync(Root,It.IsAny<IReadOnlyList<string>>(),It.IsAny<CancellationToken>())).ReturnsAsync((string _,IReadOnlyList<string> args,CancellationToken _)=>{Writes.Add(args.ToArray());return Write?.Invoke(args)??new(0,"done",false);});
            Engine=new(Reader.Object,Writer.Object,Inspector.Object);
        }
        private LimitedGitOutput Read(IReadOnlyList<string> args)
        {
            if(Override?.Invoke(args) is {} result)return result;
            string output="";var exit=0;
            if(args.Contains("--git-common-dir")||args.Contains("--absolute-git-dir"))output=Path.Combine(Root,".git");
            else if(args.Contains("version")){output="version";exit=Installed?0:1;}
            else if(args[0]=="rev-parse")output=args.Any(arg=>arg.StartsWith("good",StringComparison.Ordinal))?new string('b',40):Sha;
            else if(args[0]=="symbolic-ref")output="refs/heads/main";
            else if(args[0]=="status")output=Status;
            else if(args[0]=="diff")output=Diff;
            else if(args[0]=="remote")output=RemoteList;
            else if(args[0]=="show-ref")exit=ExistingDevelopment?0:1;
            else if(args.Contains("--numstat"))output=Stats;
            else if(args[0]=="reflog")output=string.Join('\n',Enumerable.Range(0,51).Select(i=>Sha+"\tHEAD@{"+i+"}\tcommit: example"));
            else if(args[0]=="fsck")output=string.Join('\n',Enumerable.Range(0,101).Select(_=>"unreachable commit "+Sha));
            else if(args.Contains("locks"))output="{\"locks\":[]}";
            else if(args[0]=="bisect"){output="git bisect start\n";exit=File.Exists(Path.Combine(Root,".git","BISECT_START"))?0:1;}
            return new(exit,output,false);
        }
        public void Bisect()=>File.WriteAllText(Path.Combine(Root,".git","BISECT_START"),"main");
        public void Dispose()=>Directory.Delete(Root,true);
    }
    [Theory]
    [InlineData("flowInit")][InlineData("lfsTrack")][InlineData("lfsFetch")][InlineData("lfsPull")]
    [InlineData("lfsPrune")][InlineData("lfsUninstall")][InlineData("patch")][InlineData("bisectStart")]
    [InlineData("bisectGood")][InlineData("bisectBad")][InlineData("bisectSkip")][InlineData("bisectReset")]
    [InlineData("fetch")][InlineData("pull")][InlineData("checkout")]
    public async Task ReviewsEveryMutationAndExecutesOnlyItsCapturedCommands(string operation)
    {
        using var f=new Fixture();
        if(operation.StartsWith("bisect",StringComparison.Ordinal)&&operation!="bisectStart")f.Bisect();
        var request=new RepositoryAdvancedRequest(1,Operation:operation,Reference:"main",Good:"good",Pattern:"*.psd",Patch:"patch",Confirm:true);
        var plan=await f.Engine.PrepareAsync(f.Root,request,default);
        Assert.Equal(64,plan.Token.Length);Assert.NotEmpty(plan.Commands);Assert.Empty(f.Writes);
        var result=await f.Engine.ExecuteAsync(f.Root,new(request,plan.Token),default);
        Assert.True(result.Success);Assert.Equal(plan.Commands.Length,result.Steps.Count);Assert.Equal(plan.Commands,result.Steps.Select(step=>step.Command));
        if(operation=="patch"){Assert.Equal(new[]{"file.txt"},plan.Paths);Assert.Contains("<uploaded.patch>",plan.Commands[0]);Assert.False(File.Exists(f.Writes[0][^1]));}
    }
    [Theory]
    [InlineData("ffOnly","--ff-only")][InlineData("merge","--no-rebase")][InlineData("rebase","--rebase")]
    public async Task ReviewsPullStrategiesWithoutImplicitAutostash(string strategy,string flag)
    {
        using var f=new Fixture();var request=new RepositoryAdvancedRequest(1,Operation:"pull",Reference:"main",PullStrategy:strategy);
        var plan=await f.Engine.PrepareAsync(f.Root,request,default);await f.Engine.ExecuteAsync(f.Root,new(request,plan.Token),default);
        Assert.Contains(flag,f.Writes.Single());Assert.Contains("--no-autostash",f.Writes.Single());
    }
    [Theory]
    [InlineData("auto",false,false)][InlineData("all",true,true)][InlineData("none",true,false)]
    public async Task FetchOptionsAreExplicitAndSeparatePerRemote(string tags,bool all,bool prune)
    {
        using var f=new Fixture();var request=new RepositoryAdvancedRequest(1,Operation:"fetch",AllRemotes:all,Prune:prune,Tags:tags);
        var plan=await f.Engine.PrepareAsync(f.Root,request,default);await f.Engine.ExecuteAsync(f.Root,new(request,plan.Token),default);
        Assert.Equal(all?2:1,f.Writes.Count);Assert.All(f.Writes,args=>{Assert.Contains(prune?"--prune":"--no-prune",args);Assert.Contains(tags=="all"?"--tags":tags=="none"?"--no-tags":"--no-recurse-submodules",args);Assert.DoesNotContain("--force",args);});
    }
    [Fact]
    public async Task ReportsCompletedCheckoutWhenSubmoduleUpdateFailsWithoutRetryOrRollback()
    {
        using var f=new Fixture();f.Write=args=>args.Contains("submodule")?new(1,"",false){Error="fatal: token=private failure"}:new(0,"switched",false);
        var request=new RepositoryAdvancedRequest(1,Operation:"checkout",Reference:"main",UpdateSubmodules:true);
        var plan=await f.Engine.PrepareAsync(f.Root,request,default);var result=await f.Engine.ExecuteAsync(f.Root,new(request,plan.Token),default);
        Assert.False(result.Success);Assert.True(result.Steps[0].Success);Assert.False(result.Steps[1].Success);Assert.DoesNotContain("private",result.Steps[1].Output);Assert.Equal(2,f.Writes.Count);
    }
    [Fact]
    public async Task InvalidatesReviewAfterExternalStateOrRequestChanges()
    {
        using var f=new Fixture();var request=new RepositoryAdvancedRequest(1,Operation:"fetch");var plan=await f.Engine.PrepareAsync(f.Root,request,default);
        f.Diff="external change";await Assert.ThrowsAsync<ConflictAppException>(()=>f.Engine.ExecuteAsync(f.Root,new(request,plan.Token),default));Assert.Empty(f.Writes);
        f.Diff="";await Assert.ThrowsAsync<ConflictAppException>(()=>f.Engine.ExecuteAsync(f.Root,new(request with{Tags="all"},plan.Token),default));Assert.Empty(f.Writes);
    }
    [Theory]
    [InlineData("flowInit")][InlineData("lfsTrack")][InlineData("lfsLocks")]
    public async Task MissingExtensionDoesNotMutate(string operation)
    {
        using var f=new Fixture();f.Installed=false;var request=new RepositoryAdvancedRequest(1,Operation:operation);
        if(operation=="lfsLocks")await Assert.ThrowsAsync<ValidationAppException>(()=>f.Engine.ReadAsync(f.Root,request,default));
        else await Assert.ThrowsAsync<ValidationAppException>(()=>f.Engine.PrepareAsync(f.Root,request,default));Assert.Empty(f.Writes);
        var info=await f.Engine.ReadAsync(f.Root,new(1),default);Assert.False(info.FlowAvailable);Assert.False(info.LfsAvailable);
    }
    [Theory]
    [InlineData("reflog",0,true)][InlineData("unreachable",0,true)][InlineData("unreachable",2,false)][InlineData("lfsLocks",0,false)][InlineData("status",0,false)]
    public async Task KeepsRecoveryEventsReadOnlyAndBoundsPages(string operation,int page,bool more)
    {
        using var f=new Fixture();f.Bisect();var info=await f.Engine.ReadAsync(f.Root,new(1,Operation:operation,Page:page),default);
        Assert.True(info.FlowAvailable);Assert.True(info.LfsAvailable);Assert.Equal(Sha,info.Head);Assert.NotEmpty(info.Bisect);Assert.Equal(more,info.HasMore);Assert.Empty(f.Writes);
        if(operation=="reflog")Assert.Equal(50,info.Events.Split('\n').Length);
    }
    [Theory]
    [InlineData("../escape")][InlineData(".git/config")][InlineData(".git./config")][InlineData("file\nbreak")][InlineData("C:/outside")][InlineData("a/../file")][InlineData("a\\file")][InlineData("/outside")][InlineData("")]
    public async Task PatchPathsCannotEscapeRepositoryOrModifyGitMetadata(string path)
    {
        using var f=new Fixture();f.Stats="1\t0\t"+path+"\0";
        await Assert.ThrowsAsync<ValidationAppException>(()=>f.Engine.PrepareAsync(f.Root,new(1,Operation:"patch",Patch:"patch"),default));Assert.Empty(f.Writes);
    }
    [Fact]
    public async Task ReviewsPatchSelectionIndexModeAndRejectsMissingSelectionsOrInvalidStats()
    {
        using var f=new Fixture();var request=new RepositoryAdvancedRequest(1,Operation:"patch",Patch:"patch",Paths:["file.txt"],Staged:true);
        var plan=await f.Engine.PrepareAsync(f.Root,request,default);Assert.Contains("--index",plan.Commands[0]);Assert.Contains("--include=file.txt",plan.Commands[0]);
        await Assert.ThrowsAsync<ValidationAppException>(()=>f.Engine.PrepareAsync(f.Root,request with{Paths=["missing"]},default));
        foreach(var stats in new[]{"","bad"}){f.Stats=stats;await Assert.ThrowsAsync<ValidationAppException>(()=>f.Engine.PrepareAsync(f.Root,request,default));}
        await Assert.ThrowsAsync<ValidationAppException>(()=>f.Engine.PrepareAsync(f.Root,request with{Patch=""},default));
    }
    [Fact]
    public async Task PatchPlanListsOnlyTheFilesSelectedForApplication()
    {
        using var f=new Fixture();f.Stats="1\t0\tfile.txt\0"+"1\t0\texcluded.txt\0";var request=new RepositoryAdvancedRequest(1,Operation:"patch",Patch:"patch",Paths:["file.txt"]);
        var plan=await f.Engine.PrepareAsync(f.Root,request,default);Assert.Equal(new[]{"file.txt"},plan.Paths);Assert.Contains("--include=file.txt",plan.Commands.Single());
    }
    [Fact]
    public async Task FlowDoesNotRecreateExistingDevelopmentBranchAndMaintenanceRequiresConfirmation()
    {
        using var f=new Fixture();f.ExistingDevelopment=true;
        var plan=await f.Engine.PrepareAsync(f.Root,new(1,Operation:"flowInit"),default);Assert.DoesNotContain(plan.Commands,command=>command.StartsWith("git branch",StringComparison.Ordinal));
        foreach(var operation in new[]{"lfsPrune","lfsUninstall"})await Assert.ThrowsAsync<ValidationAppException>(()=>f.Engine.PrepareAsync(f.Root,new(1,Operation:operation),default));
        await Assert.ThrowsAsync<ValidationAppException>(()=>f.Engine.PrepareAsync(f.Root,new(1,Operation:"flowInit",Development:"main"),default));
        await Assert.ThrowsAsync<ValidationAppException>(()=>f.Engine.PrepareAsync(f.Root,new(1,Operation:"lfsTrack"),default));
    }
    [Fact]
    public async Task RefusesPendingOperationsAndBisectWithoutCleanTree()
    {
        using var f=new Fixture();var request=new RepositoryAdvancedRequest(1,Operation:"bisectStart",Good:"good",Reference:"bad");
        f.Status="modified";await Assert.ThrowsAsync<ConflictAppException>(()=>f.Engine.PrepareAsync(f.Root,request,default));
        foreach(var operation in new[]{"checkout","bisectGood"})await Assert.ThrowsAsync<ConflictAppException>(()=>f.Engine.PrepareAsync(f.Root,request with{Operation=operation},default));
        f.Status="";await Assert.ThrowsAsync<ConflictAppException>(()=>f.Engine.PrepareAsync(f.Root,request with{Operation="bisectReset"},default));
        f.Bisect();await Assert.ThrowsAsync<ConflictAppException>(()=>f.Engine.PrepareAsync(f.Root,request,default));await Assert.ThrowsAsync<ConflictAppException>(()=>f.Engine.PrepareAsync(f.Root,request with{Operation="fetch"},default));
        File.WriteAllText(Path.Combine(f.Root,".git","MERGE_HEAD"),Sha);await Assert.ThrowsAsync<ConflictAppException>(()=>f.Engine.PrepareAsync(f.Root,request,default));
    }
    [Fact]
    public async Task PropagatesReadErrorsLimitsAndCancellationWithoutWrites()
    {
        using var f=new Fixture();foreach(var result in new[]{new LimitedGitOutput(1,"failed",false),new(0,"",true)})
        {f.Override=args=>args[0]=="status"?result:null;await Assert.ThrowsAnyAsync<AppException>(()=>f.Engine.PrepareAsync(f.Root,new(1,Operation:"fetch"),default));}
        f.Override=null;using var cts=new CancellationTokenSource();cts.Cancel();await Assert.ThrowsAnyAsync<OperationCanceledException>(()=>f.Engine.PrepareAsync(f.Root,new(1,Operation:"fetch"),cts.Token));Assert.Empty(f.Writes);
    }
    [Fact]
    public async Task RejectsRootReplacementAndInvalidOperationOrRevision()
    {
        using var f=new Fixture();await Assert.ThrowsAsync<ValidationAppException>(()=>f.Engine.PrepareAsync(f.Root,new(1,Operation:"status"),default));
        await Assert.ThrowsAsync<ValidationAppException>(()=>f.Engine.PrepareAsync(f.Root,new(1,Operation:"checkout"),default));
        await Assert.ThrowsAsync<ValidationAppException>(()=>f.Engine.PrepareAsync(f.Root,new(1,Operation:"bisectStart",Good:"main",Reference:"main"),default));
        f.Inspector.Setup(x=>x.InspectAsync(f.Root,It.IsAny<CancellationToken>())).ReturnsAsync(new LocalGitRepository("Repo",f.Root+"different",f.Root));
        await Assert.ThrowsAsync<ValidationAppException>(()=>f.Engine.ReadAsync(f.Root,new(1),default));
    }
    [Fact]
    public async Task ValidatesScopeAndTokensBeforeCallingGit()
    {
        var catalog=new Mock<IRepositoryCatalogRepository>();var workspaces=new Mock<IWorkspaceRepository>();var links=new Mock<IRepositoryLinkRepository>();var git=new Mock<IRepositoryAdvanced>();
        var service=new RepositoryAdvancedService(catalog.Object,workspaces.Object,links.Object,git.Object);var request=new RepositoryAdvancedRequest(1);
        await Assert.ThrowsAsync<NotFoundAppException>(()=>service.ReadAsync(request,default));await Assert.ThrowsAsync<NotFoundAppException>(()=>service.PrepareAsync(request with{WorkspaceId=2},default));
        workspaces.Setup(x=>x.ExistsAsync(2,It.IsAny<CancellationToken>())).ReturnsAsync(true);links.Setup(x=>x.GetAllAsync(2,It.IsAny<CancellationToken>())).ReturnsAsync([]);
        await Assert.ThrowsAsync<NotFoundAppException>(()=>service.ReadAsync(request with{WorkspaceId=2},default));
        var repo=new GitRepository{Id=1,Name="Repo",LocalPath="stored"};catalog.Setup(x=>x.FindAsync(1,It.IsAny<CancellationToken>())).ReturnsAsync(repo);links.Setup(x=>x.GetAllAsync(2,It.IsAny<CancellationToken>())).ReturnsAsync([repo]);
        git.Setup(x=>x.ReadAsync("stored",It.IsAny<RepositoryAdvancedRequest>(),It.IsAny<CancellationToken>())).ReturnsAsync(new AdvancedInfo(true,true,Sha,"","",false));
        git.Setup(x=>x.PrepareAsync("stored",request,It.IsAny<CancellationToken>())).ReturnsAsync(new AdvancedPlan(new string('a',64),[],[]));
        Assert.NotNull((await service.ReadAsync(request with{WorkspaceId=2},default)).Result);Assert.NotNull((await service.PrepareAsync(request,default)).Result);
        foreach(var token in new[]{null!,"bad",new string('z',64)})await Assert.ThrowsAsync<ValidationAppException>(()=>service.ExecuteAsync(new(request,token),default));
        await Assert.ThrowsAsync<ValidationAppException>(()=>service.ExecuteAsync(new(null!,new string('a',64)),default));
        var execute=new ExecuteRepositoryAdvancedRequest(request,new string('a',64));git.Setup(x=>x.ExecuteAsync("stored",execute,It.IsAny<CancellationToken>())).ReturnsAsync(new AdvancedResult([],true));Assert.True((await service.ExecuteAsync(execute,default)).Result!.Success);
    }
    [Fact]
    public void ValidatorRejectsMalformedOptionsInsteadOfPassingFlagsToGit()
    {
        var valid=new RepositoryAdvancedRequest(1);var validator=new RepositoryAdvancedRequestValidator();Assert.True(validator.Validate(valid).IsValid);
        foreach(var request in new[]{valid with{RepositoryId=0},valid with{WorkspaceId=-1},valid with{Operation="shell"},valid with{Reference=null!},valid with{Reference="--exec=evil"},valid with{Reference="line\nbreak"},valid with{Reference=new string('a',256)},valid with{Patch=null!},valid with{Patch="\0"},valid with{Patch=new string('x',1_000_001)},valid with{Paths=[null!]},valid with{Paths=[""]},valid with{Paths=["line\nbreak"]},valid with{Paths=[new string('x',32768)]},valid with{Paths=Enumerable.Repeat("a",2001).ToArray()},valid with{Tags="force"},valid with{PullStrategy="force"},valid with{Page=-1},valid with{Page=1001}})Assert.False(validator.Validate(request).IsValid);
    }
    [Theory]
    [InlineData(false)][InlineData(true)]
    public async Task ControllerKeepsEnvelopesAndCancellation(bool success)
    {
        var service=new Mock<GitCosmos.Application.Interfaces.Services.IRepositoryAdvancedService>();var request=new RepositoryAdvancedRequest(1);var execute=new ExecuteRepositoryAdvancedRequest(request,new string('a',64));using var cts=new CancellationTokenSource();
        var info=new GitCosmos.Application.Common.CustomResponse<AdvancedInfo>{Success=success};var plan=new GitCosmos.Application.Common.CustomResponse<AdvancedPlan>{Success=success};var result=new GitCosmos.Application.Common.CustomResponse<AdvancedResult>{Success=success};
        service.Setup(x=>x.ReadAsync(request,cts.Token)).ReturnsAsync(info);service.Setup(x=>x.PrepareAsync(request,cts.Token)).ReturnsAsync(plan);service.Setup(x=>x.ExecuteAsync(execute,cts.Token)).ReturnsAsync(result);
        var controller=new GitCosmos.API.Controllers.RepositoryAdvancedController(service.Object);var read=Assert.IsAssignableFrom<Microsoft.AspNetCore.Mvc.ObjectResult>(await controller.Read(request,cts.Token));var prepare=Assert.IsAssignableFrom<Microsoft.AspNetCore.Mvc.ObjectResult>(await controller.Prepare(request,cts.Token));var execution=Assert.IsAssignableFrom<Microsoft.AspNetCore.Mvc.ObjectResult>(await controller.Execute(execute,cts.Token));
        Assert.Same(info,read.Value);Assert.Same(plan,prepare.Value);Assert.Same(result,execution.Value);Assert.Equal(success?200:400,execution.StatusCode);
    }
    [Fact]
    public async Task ReportsAuthenticationFailureAlongsidePartialStepsWithoutExposingCredentials()
    {
        using var f=new Fixture();f.Write=_=>new(1,"",false){Error="fatal: Authentication failed for https://user:private@example.invalid/repo"};var request=new RepositoryAdvancedRequest(1,Operation:"fetch");var plan=await f.Engine.PrepareAsync(f.Root,request,default);var result=await f.Engine.ExecuteAsync(f.Root,new(request,plan.Token),default);
        Assert.False(result.Success);Assert.True(result.AuthenticationRequired);Assert.DoesNotContain("private",result.Warning);Assert.Single(f.Writes);
    }
    [Fact]
    public async Task HandlesUnbornAndDetachedSnapshotsAndRejectsBrokenGitMetadata()
    {
        using var f=new Fixture();var request=new RepositoryAdvancedRequest(1,Operation:"lfsTrack",Pattern:"*.bin");
        f.Override=args=>args[0]=="rev-parse"&&args.Contains("HEAD")||args[0]=="symbolic-ref"?new(1,"",false):null;
        Assert.NotNull(await f.Engine.PrepareAsync(f.Root,request,default));var info=await f.Engine.ReadAsync(f.Root,new(1),default);Assert.Equal("",info.Head);
        foreach(var flag in new[]{"HEAD","symbolic-ref"}){f.Override=args=>args.Contains(flag)?new(2,"broken",false):null;await Assert.ThrowsAsync<OperationFailedAppException>(()=>f.Engine.PrepareAsync(f.Root,request,default));}
        f.Override=args=>args.Contains("good^{commit}")?new(0,"invalid-sha",false):null;await Assert.ThrowsAsync<ValidationAppException>(()=>f.Engine.PrepareAsync(f.Root,new(1,Operation:"bisectStart",Reference:"main",Good:"good"),default));
        f.Override=null;await Assert.ThrowsAsync<ValidationAppException>(()=>f.Engine.PrepareAsync(f.Root,new(1,Operation:"bisectStart",Reference:"",Good:"good"),default));
        f.RemoteList="";await Assert.ThrowsAsync<ValidationAppException>(()=>f.Engine.PrepareAsync(f.Root,new(1,Operation:"fetch",AllRemotes:true),default));f.RemoteList="--bad\n";await Assert.ThrowsAsync<ValidationAppException>(()=>f.Engine.PrepareAsync(f.Root,new(1,Operation:"fetch",AllRemotes:true),default));
        f.Override=args=>args[0]=="show-ref"?new(2,"broken",false):null;await Assert.ThrowsAsync<OperationFailedAppException>(()=>f.Engine.PrepareAsync(f.Root,new(1,Operation:"flowInit"),default));
    }
    [Fact]
    public async Task SerializesStepsAndStopsWhenCancellationIsRequestedBetweenThem()
    {
        using var f=new Fixture();using var cts=new CancellationTokenSource();var request=new RepositoryAdvancedRequest(1,Operation:"fetch",AllRemotes:true);var plan=await f.Engine.PrepareAsync(f.Root,request,default);
        f.Write=_=>{cts.Cancel();return new(0,"first remote done",false);};var result=await f.Engine.ExecuteAsync(f.Root,new(request,plan.Token),cts.Token);Assert.False(result.Success);Assert.Single(result.Steps);Assert.True(result.Steps[0].Success);Assert.Single(f.Writes);
    }
    [Fact]
    public async Task SubmoduleHelperPreservesSuccessfulCheckoutAndReportsTheFailingPhase()
    {
        var writer=new Mock<IGitMutationRunner>();writer.Setup(x=>x.RunAsync("root",CheckoutSubmodules.Arguments,It.IsAny<CancellationToken>())).ReturnsAsync(new LimitedGitOutput(0,"",false));await CheckoutSubmodules.UpdateAsync(writer.Object,"root",default);
        writer.Setup(x=>x.RunAsync("root",CheckoutSubmodules.Arguments,It.IsAny<CancellationToken>())).ReturnsAsync(new LimitedGitOutput(1,"submodule failed",false));var error=await Assert.ThrowsAsync<OperationFailedAppException>(()=>CheckoutSubmodules.UpdateAsync(writer.Object,"root",default));Assert.Contains("submodule failed",error.Message);Assert.Equal("git_operation_failed",error.ErrorCode);
    }
    [Fact]
    public async Task SilentSuccessfulStepsNeverDisplayAnErrorMessageAndChangedPatchFilesInvalidateReview()
    {
        using var f=new Fixture();f.Write=_=>new(0,"",false);var request=new RepositoryAdvancedRequest(1,Operation:"fetch");var plan=await f.Engine.PrepareAsync(f.Root,request,default);var result=await f.Engine.ExecuteAsync(f.Root,new(request,plan.Token),default);Assert.Equal("",result.Steps.Single().Output);
        File.WriteAllText(Path.Combine(f.Root,"file.txt"),"before");f.Override=args=>args.Contains("hash-object")?new(0,File.ReadAllText(Path.Combine(f.Root,"file.txt")),false):null;request=new(1,Operation:"patch",Patch:"patch");plan=await f.Engine.PrepareAsync(f.Root,request,default);File.WriteAllText(Path.Combine(f.Root,"file.txt"),"after");await Assert.ThrowsAsync<ConflictAppException>(()=>f.Engine.ExecuteAsync(f.Root,new(request,plan.Token),default));Assert.Single(f.Writes);
    }
}
