using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.Common.Localization;
using GitCosmos.Application.DTOs.Requests.Repository;
using GitCosmos.Application.Interfaces.Git;
using GitCosmos.Application.Validators.Repository;
using GitCosmos.Infrastructure.Git;
using Moq;

namespace GitCosmos.Application.Tests;

public class RepositoryPullTests
{
    private const string Saved = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
    private const string Other = "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";
    private sealed class Fixture
    {
        public Mock<IBoundedGitProcessRunner> Reader { get; } = new();
        public Mock<IGitMutationRunner> Writer { get; } = new();
        public string Status = "? new.txt\0", Stash = Other;
        public bool Save = true;
        public List<string[]> Writes { get; } = [];
        public Func<IReadOnlyList<string>, LimitedGitOutput?>? ReadFailure, WriteFailure;
        public Func<Task<LimitedGitOutput>> Integrate = () => Task.FromResult(new LimitedGitOutput(0, "Updated", false));
        public Fixture()
        {
            Reader.Setup(x => x.RunLimitedAsync("repo", It.IsAny<IReadOnlyList<string>>(), It.IsAny<int>(), It.IsAny<CancellationToken>()))
                .ReturnsAsync((string _, IReadOnlyList<string> args, int _, CancellationToken _) => ReadFailure?.Invoke(args) ??
                    (args[0] == "status" ? new(0, Status, false) : new(Stash.Length == 0 ? 1 : 0, Stash, false)));
            Writer.Setup(x => x.RunAsync("repo", It.IsAny<IReadOnlyList<string>>(), It.IsAny<CancellationToken>()))
                .ReturnsAsync((string _, IReadOnlyList<string> args, CancellationToken _) =>
                {
                    Writes.Add(args.ToArray());
                    if (WriteFailure?.Invoke(args) is { } failure) return failure;
                    if (args[1] == "push" && Save) Stash = Saved;
                    return new(0, "", false);
                });
        }
        public Task<LimitedGitOutput> Run(bool stash = true, CancellationToken ct = default) => RepositoryPull.RunAsync(Reader.Object, Writer.Object, "repo", stash, Integrate, ct);
    }

    [Theory][InlineData("ffOnly", "merge", "--ff-only")][InlineData("merge", "merge", "--ff")][InlineData("rebase", "-c", "--no-rebase-merges")]
    public void IntegrationStrategiesNeverEnableImplicitStashOrForce(string strategy, string command, string flag)
    {
        var args = RepositoryPull.Integrate(strategy, Saved);
        Assert.Equal(command, args[0]); Assert.Contains(flag, args); Assert.Contains("--no-autostash", args); Assert.Equal(Saved, args[^1]); Assert.DoesNotContain("--force", args);
    }
    [Theory][InlineData(false, true)][InlineData(true, false)]
    public async Task DoesNotTouchStashesWithoutOptInOrWhenTheTreeIsClean(bool enabled, bool dirty)
    {
        var f = new Fixture { Status = dirty ? "? new.txt\0" : "" };var calls = 0;
        f.Integrate = () => { calls++; return Task.FromResult(new LimitedGitOutput(0, "Updated", false)); };
        Assert.Equal(0, (await f.Run(enabled)).ExitCode);Assert.Equal(1, calls);Assert.Empty(f.Writes);
    }
    [Theory][InlineData("")][InlineData(Other)]
    public async Task SavesTrackedAndUntrackedChangesAndRestoresTheIndexUsingTheCapturedSha(string previous)
    {
        var f = new Fixture { Stash = previous };
        f.Integrate = () => { Assert.Equal(Saved, f.Stash); Assert.Single(f.Writes); return Task.FromResult(new LimitedGitOutput(0, "Updated", false)); };
        Assert.Equal(0, (await f.Run()).ExitCode);
        Assert.Contains("--include-untracked", f.Writes[0]);Assert.Equal(new[] { "stash", "apply", "--index", Saved }, f.Writes[1]);Assert.Equal(new[] { "stash", "drop", "stash@{0}" }, f.Writes[2]);
    }
    [Theory][InlineData("integration")][InlineData("restore")][InlineData("drop")][InlineData("external")]
    public async Task PreservesTheStashAndReportsFailureWithoutRetryOrRecovery(string stage)
    {
        var f = new Fixture();var calls = 0;
        f.Integrate = () => { calls++;if(stage == "external")f.Stash=Other;return Task.FromResult(new LimitedGitOutput(stage=="integration"?1:0,"Git diagnostic",false)); };
        f.WriteFailure = args => args[1] == (stage == "restore" ? "apply" : stage == "drop" ? "drop" : "none") ? new(1, "restore/drop diagnostic", false) : null;
        var result=await f.Run();Assert.NotEqual(0,result.ExitCode);Assert.Contains(Saved,result.Error);Assert.Equal(1,calls);
        if(stage=="integration")Assert.Single(f.Writes);
        if(stage is "restore" or "external")Assert.DoesNotContain(f.Writes,args=>args[1]=="drop");
    }
    [Theory][InlineData("would be overwritten by merge")][InlineData("cannot pull with rebase: You have unstaged changes.")][InlineData("cannot rebase: dirty index")][InlineData("Already up to date")]
    public async Task ExplainsIncompatibleChangesWhilePreservingTheGitDiagnostic(string output)
    {
        var f=new Fixture { Integrate=()=>Task.FromResult(new LimitedGitOutput(1,output,false)) };var result=await f.Run(false);
        Assert.Equal(output,result.Output);Assert.Empty(f.Writes);
        Assert.Equal(output=="Already up to date"?"":Environment.NewLine+LocalizedText.Get("pull.local_changes"),result.Error);
    }
    [Theory][InlineData("status")][InlineData("truncatedStatus")][InlineData("stashRead")][InlineData("truncatedStash")][InlineData("badSha")]
    public async Task RefusesUnverifiableStatusAndStashMetadataBeforeAnyWrite(string failure)
    {
        var f=new Fixture();f.ReadFailure=args => args[0]=="status"
            ? failure=="status"?new(1,"status failed",false):failure=="truncatedStatus"?new(0,"",true):null
            : failure=="stashRead"?new(128,"stash failed",false):failure=="truncatedStash"?new(0,"",true):new(0,"not-a-sha",false);
        await Assert.ThrowsAsync<OperationFailedAppException>(()=>f.Run());Assert.Empty(f.Writes);
    }
    [Theory][InlineData(false)][InlineData(true)]
    public async Task NeverPullsWhenStashingFailedOrDidNotCreateANewStash(bool failed)
    {
        var f=new Fixture { Save=false };var integrated=false;
        f.Integrate=()=>{integrated=true;return Task.FromResult(new LimitedGitOutput(0,"",false));};
        if(failed)f.WriteFailure=_=>new(1,"stash failed",false);
        Assert.NotEqual(0,(await f.Run()).ExitCode);Assert.False(integrated);Assert.Single(f.Writes);
        if(!failed){f.Stash="";Assert.NotEqual(0,(await f.Run()).ExitCode);}
    }
    [Fact]
    public async Task CancellationAfterStashPreservesItWithoutApplyingOrDroppingIt()
    {
        var f=new Fixture();f.Integrate=()=>throw new OperationCanceledException();
        await Assert.ThrowsAsync<OperationCanceledException>(()=>f.Run());Assert.Equal(Saved,f.Stash);Assert.Single(f.Writes);
    }
    [Theory][InlineData("ffOnly")][InlineData("merge")][InlineData("rebase")]
    public void PullOptionsAreValidatedAndCannotBeAppliedToUnrelatedOperations(string strategy)
    {
        var validator=new RepositoryBranchRequestValidator();var request=new RepositoryBranchRequest(1,0,"pull","origin/main",IsRemote:true,AutoStash:true,PullStrategy:strategy);
        Assert.True(validator.Validate(request).IsValid);Assert.False(validator.Validate(request with {PullStrategy="invalid"}).IsValid);
        Assert.False(validator.Validate(request with {Operation="fetch",PullStrategy="merge"}).IsValid);
        var advanced=new RepositoryAdvancedRequestValidator();Assert.True(advanced.Validate(new RepositoryAdvancedRequest(1,Operation:"pull",AutoStash:true,PullStrategy:strategy)).IsValid);Assert.False(advanced.Validate(new RepositoryAdvancedRequest(1,Operation:"fetch",AutoStash:true)).IsValid);
    }
    [Theory][InlineData(false,false)][InlineData(false,true)][InlineData(true,false)][InlineData(true,true)]
    public async Task RealGitPreservesLocalFilesAndKeepsTheStashWhenReapplicationConflicts(bool autoStash,bool overlap)
    {
        await using var fixture=await GitTestDirectory.CreateConfiguredAsync();var root=fixture.RepositoryPath;
        foreach(var file in new[]{"remote.txt","local.txt","staged.txt"})await File.WriteAllTextAsync(Path.Combine(root,file),"base\n");
        await fixture.RunAsync(root,"add","--all");await fixture.RunAsync(root,"commit","-qm","base");
        var original=(await fixture.RunAsync(root,"rev-parse","HEAD")).Trim();
        await fixture.RunAsync(root,"switch","-qc","incoming");await File.WriteAllTextAsync(Path.Combine(root,"remote.txt"),"incoming\n");await fixture.RunAsync(root,"commit","-qam","incoming");
        var target=(await fixture.RunAsync(root,"rev-parse","HEAD")).Trim();await fixture.RunAsync(root,"switch","main");
        await File.WriteAllTextAsync(Path.Combine(root,overlap?"remote.txt":"local.txt"),"local change\n");await File.WriteAllTextAsync(Path.Combine(root,"staged.txt"),"staged change\n");await fixture.RunAsync(root,"add","staged.txt");await File.WriteAllTextAsync(Path.Combine(root,"new.txt"),"untracked\n");
        var runner=new GitProcessRunner("git",TimeSpan.FromSeconds(10));var writer=new GitMutationRunner();
        var result=await RepositoryPull.RunAsync(runner,writer,root,autoStash,()=>writer.RunAsync(root,RepositoryPull.Integrate("ffOnly",target)),default);
        Assert.Equal(overlap,result.ExitCode!=0);Assert.Equal(overlap&&!autoStash?original:target,(await fixture.RunAsync(root,"rev-parse","HEAD")).Trim());
        var stashList=await fixture.RunAsync(root,"stash","list","--format=%H");
        if(overlap&&autoStash){Assert.NotEmpty(stashList);Assert.Contains(stashList.Trim(),result.Error);}
        else{Assert.Empty(stashList);Assert.Equal("local change\n",await File.ReadAllTextAsync(Path.Combine(root,overlap?"remote.txt":"local.txt")));Assert.Equal("untracked\n",await File.ReadAllTextAsync(Path.Combine(root,"new.txt")));Assert.Contains("staged.txt",await fixture.RunAsync(root,"diff","--cached","--name-only"));}
    }
}
