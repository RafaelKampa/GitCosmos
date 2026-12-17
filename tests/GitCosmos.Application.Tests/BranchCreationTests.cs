using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.DTOs.Requests.Repository;
using GitCosmos.Application.Interfaces.Git;
using GitCosmos.Application.Validators.Repository;
using GitCosmos.Infrastructure.Git;
using Moq;
namespace GitCosmos.Application.Tests;

public class BranchCreationTests
{
    private const string Saved="aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",Before="bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";
    private sealed class Fixture
    {
        public readonly Mock<IBoundedGitProcessRunner> Reader=new();
        public readonly Mock<IGitMutationRunner> Writer=new();
        public readonly List<string[]> Calls=[];
        public string Status="? new.txt\0",Stash=Before,Failure="";
        public Fixture()
        {
            Reader.Setup(r=>r.RunLimitedAsync("repo",It.IsAny<IReadOnlyList<string>>(),It.IsAny<int>(),It.IsAny<CancellationToken>()))
                .ReturnsAsync((string _,IReadOnlyList<string> args,int _,CancellationToken _)=>args[0]=="status"
                    ? new LimitedGitOutput(Failure=="status"?1:0,Status,false)
                    : new LimitedGitOutput(Stash.Length==0?1:0,Stash,false));
            Writer.Setup(w=>w.RunAsync("repo",It.IsAny<IReadOnlyList<string>>(),It.IsAny<CancellationToken>()))
                .ReturnsAsync((string _,IReadOnlyList<string> args,CancellationToken _)=>
                {
                    Calls.Add(args.ToArray());
                    var stage=args[0]=="stash"?args[1]:args[0];
                    if(stage==Failure)return new LimitedGitOutput(1,"Git diagnostic",false);
                    if(stage=="push"&&Failure!="saveMissing")Stash=Saved;
                    if(stage=="apply"&&Failure=="external")Stash=Before;
                    if(stage=="switch"&&Failure=="cancel")throw new OperationCanceledException();
                    return new LimitedGitOutput(0,"",false);
                });
        }
        public Task<string> Run(string policy="stash",bool dirty=true,bool checkout=true,bool submodules=false)
        {
            Status=dirty?"? new.txt\0":"";
            return BranchCreation.ExecuteAsync(Reader.Object,Writer.Object,"repo",
                new(1,0,"create","main","new",CheckoutAfterCreate:checkout,LocalChangesAction:policy,UpdateSubmodulesAfterCheckout:submodules),
                new("token","create","main","new",Before){HasLocalChanges=dirty},default);
        }
    }
    [Theory]
    [InlineData("stash",true,true,"branch,stash,switch,stash,stash")]
    [InlineData("discard",true,true,"branch,reset,clean,switch")]
    [InlineData("noCheckout",true,true,"branch")]
    [InlineData("noCheckout",false,true,"branch,switch")]
    [InlineData("stash",false,true,"branch,switch")]
    [InlineData("discard",false,true,"branch,switch")]
    [InlineData("stash",true,false,"branch")]
    public async Task AppliesOnlyTheReviewedPolicyAfterCreatingTheBranch(string policy,bool dirty,bool checkout,string commands)
    {
        var f=new Fixture();Assert.Equal("new",await f.Run(policy,dirty,checkout));
        Assert.Equal(commands,string.Join(',',f.Calls.Select(args=>args[0])));
        Assert.Equal(new[]{"branch","--no-track","--no-recurse-submodules","--","new",Before},f.Calls[0]);
        if(policy=="stash"&&dirty&&checkout)
        {
            Assert.Contains(f.Calls,args=>args.SequenceEqual(new[]{"stash","apply","--index",Saved}));
            Assert.Contains(f.Calls,args=>args.SequenceEqual(new[]{"stash","drop","stash@{0}"}));
        }
        if(!checkout||policy=="noCheckout"&&dirty)Assert.DoesNotContain(f.Calls,args=>args[0] is "reset" or "clean" or "stash");
    }
    [Theory]
    [InlineData("branch")][InlineData("push")][InlineData("switch")][InlineData("apply")][InlineData("drop")][InlineData("status")][InlineData("saveMissing")][InlineData("external")]
    public async Task FailuresPreserveGitDiagnosticsAndNeverRollbackOrDropAnUnrestoredStash(string failure)
    {
        var f=new Fixture{Failure=failure};var error=await Assert.ThrowsAsync<OperationFailedAppException>(()=>f.Run());
        Assert.Equal(failure=="branch"?"git_operation_failed":"branch_create_partial",error.ErrorCode);
        if(failure is "switch" or "apply" or "external")Assert.Contains(Saved,error.Message);
        if(failure is not ("drop"))Assert.DoesNotContain(f.Calls,args=>args[0]=="stash"&&args[1]=="drop");
        Assert.DoesNotContain(f.Calls,args=>args.Contains("-D")||args.Contains("--force"));
    }
    [Theory][InlineData("reset")][InlineData("clean")]
    public async Task ADiscardFailureStopsBeforeCheckout(string stage)
    {
        var f=new Fixture{Failure=stage};var error=await Assert.ThrowsAsync<OperationFailedAppException>(()=>f.Run("discard"));
        Assert.Equal("branch_create_partial",error.ErrorCode);Assert.DoesNotContain(f.Calls,args=>args[0]=="switch");
    }
    [Fact]
    public async Task CancellationKeepsTheCreatedBranchAndSavedStashWithoutASecondAttempt()
    {
        var f=new Fixture{Failure="cancel"};await Assert.ThrowsAnyAsync<OperationCanceledException>(()=>f.Run());
        Assert.Equal(Saved,f.Stash);Assert.Equal(1,f.Calls.Count(args=>args[0]=="branch"));Assert.DoesNotContain(f.Calls,args=>args[0]=="stash"&&args[1] is "apply" or "drop");
        f=new Fixture();await f.Run(submodules:true);Assert.Contains(f.Calls,args=>args.SequenceEqual(CheckoutSubmodules.Arguments));
    }
    [Theory][InlineData("create")][InlineData("commitCreate")]
    public void ValidatesPoliciesOnlyForBranchCreation(string operation)
    {
        var validator=new RepositoryBranchRequestValidator();
        foreach(var action in new[]{"stash","discard","noCheckout"})
        {
            var request=new RepositoryBranchRequest(1,0,operation,operation=="create"?"main":Before,"new",CheckoutAfterCreate:true,LocalChangesAction:action);
            Assert.True(validator.Validate(request).IsValid);BranchCreation.Validate(request,true);
            Assert.False(validator.Validate(request with {Operation="tag"}).IsValid);
        }
        Assert.Throws<ValidationAppException>(()=>BranchCreation.Validate(new(1,0,operation,"main","new",LocalChangesAction:"keep"),true));
        Assert.Throws<ConflictAppException>(()=>BranchCreation.Validate(new(1,0,operation,"main","new",CheckoutAfterCreate:true),true));
        BranchCreation.Validate(new(1,0,operation,"main","new"),true);
        BranchCreation.Validate(new(1,0,operation,"main","new",CheckoutAfterCreate:true),false);
    }
    [Fact]
    public async Task DiscardReviewIncludesTrackedAndUntrackedContentsAndRejectsUnreadableGitState()
    {
        var root=Path.Combine(Path.GetTempPath(),"GitCosmos-discard-"+Guid.NewGuid());Directory.CreateDirectory(root);
        try
        {
            var reader=new Mock<IBoundedGitProcessRunner>();
            reader.Setup(r=>r.RunLimitedAsync(root,It.IsAny<IReadOnlyList<string>>(),It.IsAny<int>(),It.IsAny<CancellationToken>()))
                .ReturnsAsync((string _,IReadOnlyList<string> args,int _,CancellationToken _)=>new LimitedGitOutput(0,args[0]=="diff"?"patch":"new.txt\0",false));
            var request=new RepositoryBranchRequest(1,0,"create","main","new",CheckoutAfterCreate:true,LocalChangesAction:"discard");
            await File.WriteAllTextAsync(Path.Combine(root,"new.txt"),"before");
            var hash=await BranchCreation.DiscardStateAsync(reader.Object,root,request,default);
            await File.WriteAllTextAsync(Path.Combine(root,"new.txt"),"after");
            Assert.NotEqual(hash,await BranchCreation.DiscardStateAsync(reader.Object,root,request,default));
            Assert.Equal("",await BranchCreation.DiscardStateAsync(reader.Object,root,request with{CheckoutAfterCreate=false},default));
            Assert.Equal("",await BranchCreation.DiscardStateAsync(reader.Object,root,request with{LocalChangesAction="stash"},default));
            foreach(var command in new[]{"diff","ls-files"})
            foreach(var truncated in new[]{false,true})
            {
                reader.Setup(r=>r.RunLimitedAsync(root,It.Is<IReadOnlyList<string>>(args=>args[0]==command),It.IsAny<int>(),It.IsAny<CancellationToken>())).ReturnsAsync(new LimitedGitOutput(truncated?0:1,"failed",truncated));
                await Assert.ThrowsAsync<OperationFailedAppException>(()=>BranchCreation.DiscardStateAsync(reader.Object,root,request,default));
                reader.Setup(r=>r.RunLimitedAsync(root,It.Is<IReadOnlyList<string>>(args=>args[0]==command),It.IsAny<int>(),It.IsAny<CancellationToken>())).ReturnsAsync(new LimitedGitOutput(0,"",false));
            }
        }
        finally{Directory.Delete(root,true);}
    }
    [Theory][InlineData("stash",false)][InlineData("stash",true)][InlineData("noCheckout",false)][InlineData("discard",false)]
    public async Task RealGitCreatesAtTheReferenceAndPreservesOrDiscardsOnlyAsRequested(string action,bool conflict)
    {
        await using var f=await GitTestDirectory.CreateConfiguredAsync();var root=f.RepositoryPath;
        await File.WriteAllTextAsync(Path.Combine(root,"file.txt"),"base\n");await f.RunAsync(root,"add",".");await f.RunAsync(root,"commit","-qm","base");
        await f.RunAsync(root,"switch","-qc","reference");await File.WriteAllTextAsync(Path.Combine(root,"file.txt"),"reference\n");await f.RunAsync(root,"commit","-qam","reference");
        var reference=(await f.RunAsync(root,"rev-parse","HEAD")).Trim();await f.RunAsync(root,"switch","main");
        if(conflict)await File.WriteAllTextAsync(Path.Combine(root,"file.txt"),"local\n");
        await File.WriteAllTextAsync(Path.Combine(root,"new.txt"),"new\n");
        var request=new RepositoryBranchRequest(1,0,"create","reference","new-branch",CheckoutAfterCreate:true,LocalChangesAction:action);
        var plan=new RepositoryBranchPlan("token","create","reference","new-branch",reference){HasLocalChanges=true};
        var call=BranchCreation.ExecuteAsync(new GitProcessRunner("git",TimeSpan.FromSeconds(10)),new GitMutationRunner(),root,request,plan,default);
        if(conflict){var error=await Assert.ThrowsAsync<OperationFailedAppException>(()=>call);Assert.Contains("branch_create_partial",error.ErrorCode);Assert.NotEmpty(await f.RunAsync(root,"stash","list"));}
        else{await call;Assert.Equal(action!="discard",File.Exists(Path.Combine(root,"new.txt")));Assert.Empty(await f.RunAsync(root,"stash","list"));}
        Assert.Equal(reference,(await f.RunAsync(root,"rev-parse","new-branch")).Trim());
        Assert.Equal(action=="noCheckout"?"main":"new-branch",(await f.RunAsync(root,"branch","--show-current")).Trim());
    }
}
