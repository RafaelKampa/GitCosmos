using System.Collections.Concurrent;
using System.Text.Json;
using GitCosmos.API.Hubs;
using GitCosmos.API.Services;
using GitCosmos.Application.Common;
using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.Common.Localization;
using GitCosmos.Application.Common.Profiles;
using GitCosmos.Application.DTOs.Requests.Profile;
using GitCosmos.Application.DTOs.Requests.Repository;
using GitCosmos.Application.DTOs.Responses.Repository;
using GitCosmos.Application.Interfaces.Repositories;
using GitCosmos.Application.Interfaces.Services;
using GitCosmos.Application.Interfaces.Git;
using GitCosmos.Domain.Entities;
using GitCosmos.Domain.Interfaces.Repositories;
using Microsoft.AspNetCore.SignalR;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;
using Moq;
namespace GitCosmos.Application.Tests;

public class OperationQueueTests
{
    private sealed class Clock : TimeProvider
    {
        public DateTimeOffset Now { get; set; } = DateTimeOffset.UtcNow;
        public override DateTimeOffset GetUtcNow() => Now;
    }
    private sealed class History : IOperationHistoryRepository
    {
        public ConcurrentDictionary<Guid, (OperationSnapshot Snapshot, string Hash)> Rows { get; } = new();
        public Task SaveAsync(OperationSnapshot snapshot, string hash, CancellationToken ct) { Rows[snapshot.Id] = (snapshot, hash); return Task.CompletedTask; }
        public Task<(OperationSnapshot Snapshot, string Hash)?> FindAsync(Guid id, CancellationToken ct) => Task.FromResult(Rows.TryGetValue(id, out var row) ? ((OperationSnapshot, string)?)row : null);
        public Task<IReadOnlyList<OperationSnapshot>> ListAsync(int skip, int take, CancellationToken ct) => Task.FromResult<IReadOnlyList<OperationSnapshot>>(Rows.Values.Select(row => row.Snapshot).OrderByDescending(row => row.CreatedAt).Skip(skip).Take(take).ToArray());
        public Task RecoverAsync(CancellationToken ct) => Task.CompletedTask;
        public Task PruneAsync(CancellationToken ct) => Task.CompletedTask;
    }
    private sealed class Fixture : IAsyncDisposable
    {
        public History History { get; } = new();
        public Mock<IRepositoryBranchService> Branch { get; } = new();
        public Mock<IRepositoryEditService> Edit { get; } = new();
        public Mock<ILocalFilesService> Files { get; } = new();
        public Mock<IGitProfileService> Profiles { get; } = new();
        public Mock<IRepositoryCatalogRepository> Catalog { get; } = new();
        public Mock<IClientProxy> Proxy { get; } = new();
        public Clock Clock { get; } = new();
        public OperationQueue Queue { get; }
        private readonly ServiceProvider provider;
        public Fixture()
        {
            Catalog.Setup(x => x.FindAsync(It.IsAny<int>(), It.IsAny<CancellationToken>())).ReturnsAsync((int id, CancellationToken _) => new GitRepository { Id = id, Name = "Repo " + id, LocalPath = "private-path" });
            Profiles.Setup(x => x.ResolveAsync(It.IsAny<GitProfileScopeRequest>(), It.IsAny<int?>(), It.IsAny<CancellationToken>())).ReturnsAsync(new GitExecutionProfile(2, "Work", "Author", "author@example.com", "https", "example.com", "user", "", "fingerprint"));
            Branch.Setup(x => x.ExecuteAsync(It.IsAny<ExecuteRepositoryBranchRequest>(), It.IsAny<CancellationToken>())).ReturnsAsync(CustomResponse<string>.Ok("not retained"));
            Edit.Setup(x => x.ExecuteAsync(It.IsAny<ExecuteRepositoryEditRequest>(), It.IsAny<CancellationToken>())).ReturnsAsync(CustomResponse<RepositoryEditResult>.Ok(new("commit", new string('b',40), true, false, false, null)));
            Files.Setup(x => x.ExecuteAsync(It.IsAny<LocalFilesRequest>(), It.IsAny<CancellationToken>())).ReturnsAsync(CustomResponse<bool>.Ok(true));
            var clients = new Mock<IHubClients>(); clients.SetupGet(x => x.All).Returns(Proxy.Object);
            Proxy.Setup(x => x.SendCoreAsync(It.IsAny<string>(), It.IsAny<object?[]>(), It.IsAny<CancellationToken>())).Returns(Task.CompletedTask);
            var hub = new Mock<IHubContext<OperationsHub>>(); hub.SetupGet(x => x.Clients).Returns(clients.Object);
            provider = new ServiceCollection().AddSingleton<IOperationHistoryRepository>(History).AddSingleton(Branch.Object).AddSingleton(Edit.Object).AddSingleton(Files.Object).AddSingleton(Profiles.Object).AddSingleton(Catalog.Object).BuildServiceProvider();
            Queue = new(provider.GetRequiredService<IServiceScopeFactory>(), hub.Object, NullLogger<OperationQueue>.Instance, Clock);
        }
        public Task Start() => Queue.StartAsync(default);
        public async ValueTask DisposeAsync() { await Queue.StopAsync(new CancellationTokenSource(TimeSpan.FromSeconds(10)).Token); Queue.Dispose(); await provider.DisposeAsync(); }
        public async Task<OperationSnapshot> Wait(Guid id, Func<OperationSnapshot, bool> predicate)
        {
            using var limit = new CancellationTokenSource(TimeSpan.FromSeconds(10));
            while (true) { var snapshot = await Queue.GetAsync(id, limit.Token); if (predicate(snapshot)) return snapshot; await Task.Delay(1, limit.Token); }
        }
    }
    private static QueueOperationRequest Request(int count = 3, int parallelism = 1) => new(Guid.NewGuid(), Enumerable.Range(1, count)
        .Select(id => new QueueOperationItem(new(new(id, 4, "fetch", "origin", Remote: "origin"), new string('a', 64)))).ToArray(), parallelism);

    private static QueueOperationItem CommitItem(int id = 1) => new(Commit: new(new(id,4,"commit",[],"Subject","Body"),new string('a',64)));
    private static QueueOperationItem StashItem(int id = 2) => new(Stash: new(id,["file.txt"],"working","stash",4,new string('a',64),StashMessage:"Named stash"));

    [Fact]
    public async Task ExecutesCommitAndStashThroughExistingServicesAndRetainsOnlyTheCommitSha()
    {
        await using var f=new Fixture();await f.Start();var request=new QueueOperationRequest(Guid.NewGuid(),[CommitItem(),StashItem()]);
        var calls=new List<string>();
        f.Edit.Setup(x=>x.ExecuteAsync(It.IsAny<ExecuteRepositoryEditRequest>(),It.IsAny<CancellationToken>())).ReturnsAsync((ExecuteRepositoryEditRequest value,CancellationToken _)=>{
            calls.Add("commit");Assert.Equal("fingerprint",GitProfileExecution.Fingerprint);Assert.Empty(value.Request.Paths);Assert.False(value.Request.Push);return CustomResponse<RepositoryEditResult>.Ok(new("commit",new string('c',40),true,false,false,null));});
        f.Files.Setup(x=>x.ExecuteAsync(It.IsAny<LocalFilesRequest>(),It.IsAny<CancellationToken>())).ReturnsAsync((LocalFilesRequest value,CancellationToken _)=>{calls.Add("stash");Assert.Equal(4,value.WorkspaceId);Assert.Equal("Named stash",value.StashMessage);return CustomResponse<bool>.Ok(true);});
        await f.Queue.EnqueueAsync(request,default);var final=await f.Wait(request.Id,value=>value.FinishedAt!=null);
        Assert.Equal(["commit","stash"],calls);Assert.Equal("done",final.State);Assert.Equal(new string('c',40),final.Items[0].ResultSha);Assert.Null(final.Items[1].ResultSha);
        Assert.DoesNotContain("Subject",JsonSerializer.Serialize(final));Assert.DoesNotContain("file.txt",JsonSerializer.Serialize(final));
        await f.Queue.EnqueueAsync(request,default);Assert.Equal(2,calls.Count);f.Branch.Verify(x=>x.ExecuteAsync(It.IsAny<ExecuteRepositoryBranchRequest>(),It.IsAny<CancellationToken>()),Times.Never);
    }
    [Theory]
    [InlineData("merge")][InlineData("rebase")][InlineData("tag")][InlineData("commitTag")][InlineData("stashApply")][InlineData("create")]
    public async Task AcceptsReviewedWorkspaceBranchOperationsWithoutChangingTheirOptions(string operation)
    {
        await using var f=new Fixture();await f.Start();var branch=new RepositoryBranchRequest(1,4,operation,operation is "commitTag" or "stashApply"?new string('a',40):"feature",NewName:operation=="create"?"feature/new":operation is "tag" or "commitTag"?"v1":"",AnnotatedTag:operation is "tag" or "commitTag",DropStashAfterApply:operation=="stashApply",CheckoutAfterCreate:operation=="create",LocalChangesAction:operation=="create"?"stash":"",ExpectedCurrentBranch:"main");
        var item=new QueueOperationItem(new(branch,new string('a',64)),0);var request=new QueueOperationRequest(Guid.NewGuid(),[item]);await f.Queue.EnqueueAsync(request,default);
        var final=await f.Wait(request.Id,value=>value.FinishedAt!=null);Assert.Equal("success",final.Items[0].State);
        f.Branch.Verify(x=>x.ExecuteAsync(It.Is<ExecuteRepositoryBranchRequest>(value=>value.Request==branch),It.IsAny<CancellationToken>()),Times.Once);
        f.Profiles.Verify(x=>x.ResolveAsync(It.Is<GitProfileScopeRequest>(scope=>scope.RepositoryId==1&&scope.WorkspaceId==4),0,It.IsAny<CancellationToken>()),Times.Exactly(2));
    }
    [Theory]
    [InlineData("null")][InlineData("failed")][InlineData("notCommitted")][InlineData("invalidSha")]
    public async Task DoesNotClaimACommitSucceededWithoutAConfirmedResult(string failure)
    {
        await using var f=new Fixture();await f.Start();var response=failure=="failed"?CustomResponse<RepositoryEditResult>.Fail("private"):
            failure=="null"?CustomResponse<RepositoryEditResult>.Ok(null):CustomResponse<RepositoryEditResult>.Ok(new("commit",failure=="invalidSha"?"private":new string('a',40),failure!="notCommitted",false,false,null));
        f.Edit.Setup(x=>x.ExecuteAsync(It.IsAny<ExecuteRepositoryEditRequest>(),It.IsAny<CancellationToken>())).ReturnsAsync(response);
        var request=new QueueOperationRequest(Guid.NewGuid(),[CommitItem()]);await f.Queue.EnqueueAsync(request,default);var final=await f.Wait(request.Id,value=>value.FinishedAt!=null);
        Assert.Equal(failure=="invalidSha"?"uncertain":"failed",final.Items[0].State);Assert.Null(final.Items[0].ResultSha);Assert.DoesNotContain("private",JsonSerializer.Serialize(final));
    }
    [Theory][InlineData(true)][InlineData(false)]
    public async Task DoesNotClaimAStashSucceededWhenItsDomainServiceRejectsIt(bool success)
    {
        await using var f=new Fixture();await f.Start();f.Files.Setup(x=>x.ExecuteAsync(It.IsAny<LocalFilesRequest>(),It.IsAny<CancellationToken>())).ReturnsAsync(success?CustomResponse<bool>.Ok(false):CustomResponse<bool>.Fail("private"));
        var request=new QueueOperationRequest(Guid.NewGuid(),[StashItem()]);await f.Queue.EnqueueAsync(request,default);var final=await f.Wait(request.Id,value=>value.FinishedAt!=null);Assert.Equal("failed",final.State);
    }
    [Fact]
    public async Task ValidatesNewPayloadsBeforePersistingOrExecutingAnyRepository()
    {
        await using var f=new Fixture();await f.Start();var commit=CommitItem();var stash=StashItem();
        QueueOperationItem[] invalid=[new(),null!,commit with{Stash=stash.Stash},commit with{Execution=Request(1).Items[0].Execution},
            commit with{Commit=commit.Commit! with{Token="bad"}},commit with{Commit=commit.Commit! with{Request=commit.Commit.Request with{Amend=true}}},
            commit with{Commit=commit.Commit! with{Request=commit.Commit.Request with{Push=true}}},commit with{Commit=commit.Commit! with{Request=commit.Commit.Request with{Operation="stage"}}},
            commit with{Commit=commit.Commit! with{Request=null!}},stash with{Stash=stash.Stash! with{Action="discard"}},stash with{Stash=stash.Stash! with{Token=""}},stash with{Stash=stash.Stash! with{Paths=[]}}];
        foreach(var item in invalid)await Assert.ThrowsAsync<ValidationAppException>(()=>f.Queue.EnqueueAsync(new(Guid.NewGuid(),[item]),default));
        await Assert.ThrowsAsync<ValidationAppException>(()=>f.Queue.EnqueueAsync(new(Guid.NewGuid(),[commit,StashItem(1)]),default));
        Assert.Empty(f.History.Rows);f.Edit.Verify(x=>x.ExecuteAsync(It.IsAny<ExecuteRepositoryEditRequest>(),It.IsAny<CancellationToken>()),Times.Never);
    }

    [Fact]
    public async Task ExecutesReviewedRequestsInOrderWithScopedProfilesAndIdempotentSubmission()
    {
        await using var f = new Fixture(); await f.Start(); RequestLanguage.Current = "en";
        var calls = new List<int>();
        f.Branch.Setup(x => x.ExecuteAsync(It.IsAny<ExecuteRepositoryBranchRequest>(), It.IsAny<CancellationToken>())).ReturnsAsync((ExecuteRepositoryBranchRequest value, CancellationToken _) =>
        { calls.Add(value.Request.RepositoryId); Assert.Equal("en", RequestLanguage.Current); Assert.Equal("fingerprint", GitProfileExecution.Fingerprint); return CustomResponse<string>.Ok("private raw Git output"); });
        var request = Request(); await f.Queue.EnqueueAsync(request, default);
        var completed = await f.Wait(request.Id, value => value.FinishedAt != null);
        Assert.Equal("done", completed.State); Assert.Equal([1, 2, 3], calls); Assert.All(completed.Items, item => Assert.Equal("success", item.State));
        var duplicate = await f.Queue.EnqueueAsync(request, default); Assert.Equal(completed.Revision, duplicate.Revision); Assert.Equal(3, calls.Count);
        await Assert.ThrowsAsync<ValidationAppException>(() => f.Queue.EnqueueAsync(request with { Parallelism = 2 }, default));
        Assert.DoesNotContain("private", JsonSerializer.Serialize(completed)); Assert.DoesNotContain(new string('a', 64), JsonSerializer.Serialize(completed));
        f.Profiles.Verify(x => x.ResolveAsync(It.Is<GitProfileScopeRequest>(scope => scope.WorkspaceId == 4), null, It.IsAny<CancellationToken>()), Times.Exactly(6));
        Assert.Single(await f.Queue.ListAsync(1, default));
    }
    [Fact]
    public async Task StopsAfterCurrentAndExplicitContinueNeverRepeatsSuccesses()
    {
        await using var f = new Fixture(); await f.Start(); var release = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var calls = new List<int>();
        f.Branch.Setup(x => x.ExecuteAsync(It.IsAny<ExecuteRepositoryBranchRequest>(), It.IsAny<CancellationToken>())).Returns(async (ExecuteRepositoryBranchRequest value, CancellationToken ct) =>
        { calls.Add(value.Request.RepositoryId); if (calls.Count == 1) await release.Task.WaitAsync(ct); return CustomResponse<string>.Ok("ok"); });
        var request = Request(); await f.Queue.EnqueueAsync(request, default); await f.Wait(request.Id, value => value.Items[0].State == "running");
        await f.Queue.ControlAsync(new(request.Id, "stop"), default); release.SetResult();
        var paused = await f.Wait(request.Id, value => value.State == "paused"); Assert.Equal(["success", "queued", "queued"], paused.Items.Select(item => item.State));
        await f.Queue.ControlAsync(new(request.Id, "continue"), default); await f.Wait(request.Id, value => value.FinishedAt != null); Assert.Equal([1, 2, 3], calls);
    }
    [Theory]
    [InlineData("application", "failed", "review")]
    [InlineData("authentication", "failed", "authentication")]
    [InlineData("partial", "uncertain", "review")]
    [InlineData("unknown", "uncertain", "unknown")]
    [InlineData("cancel", "uncertain", "cancelled")]
    [InlineData("response", "failed", "failed")]
    public async Task FailurePausesPendingWorkAndNeverStoresNativeDiagnostics(string kind, string state, string code)
    {
        await using var f = new Fixture(); await f.Start();
        f.Branch.Setup(x => x.ExecuteAsync(It.IsAny<ExecuteRepositoryBranchRequest>(), It.IsAny<CancellationToken>())).Returns((ExecuteRepositoryBranchRequest _, CancellationToken _) => kind switch
        {
            "application" => Task.FromException<CustomResponse<string>>(new ConflictAppException("credential secret")),
            "authentication" => Task.FromException<CustomResponse<string>>(new OperationFailedAppException("secret", errorCode: "git_authentication")),
            "partial" => Task.FromException<CustomResponse<string>>(new OperationFailedAppException("secret", errorCode: "git_partial")),
            "cancel" => Task.FromException<CustomResponse<string>>(new OperationCanceledException()),
            "response" => Task.FromResult(CustomResponse<string>.Fail("secret")),
            _ => Task.FromException<CustomResponse<string>>(new InvalidOperationException("secret"))
        });
        var request = Request(); await f.Queue.EnqueueAsync(request, default);
        var final = await f.Wait(request.Id, value => value.State is "paused" or "interrupted");
        Assert.Equal(state, final.Items[0].State); Assert.Equal(code, final.Items[0].Code); Assert.DoesNotContain("secret", JsonSerializer.Serialize(final));
        f.Branch.Verify(x => x.ExecuteAsync(It.IsAny<ExecuteRepositoryBranchRequest>(), It.IsAny<CancellationToken>()), Times.Once);
        if (final.State == "paused") await f.Queue.ControlAsync(new(request.Id, "cancel"), default);
    }
    [Fact]
    public async Task CancelTerminatesRunningWorkWithoutClaimingRollbackAndCancelsPendingItems()
    {
        await using var f = new Fixture(); await f.Start();
        f.Branch.Setup(x => x.ExecuteAsync(It.IsAny<ExecuteRepositoryBranchRequest>(), It.IsAny<CancellationToken>())).Returns(async (ExecuteRepositoryBranchRequest _, CancellationToken ct) => { await Task.Delay(Timeout.Infinite, ct); return CustomResponse<string>.Ok("never"); });
        var request = Request(); await f.Queue.EnqueueAsync(request, default); await f.Wait(request.Id, value => value.Items[0].State == "running");
        await f.Queue.ControlAsync(new(request.Id, "cancel"), default); var final = await f.Wait(request.Id, value => value.FinishedAt != null);
        Assert.Equal("interrupted", final.State); Assert.Equal(["uncertain", "cancelled", "cancelled"], final.Items.Select(item => item.State));
        Assert.Equal(final.Revision, (await f.Queue.ControlAsync(new(request.Id, "cancel"), default)).Revision);
    }
    [Fact]
    public async Task RespectsEachBatchConcurrencyAcrossDistinctBatches()
    {
        await using var f = new Fixture(); await f.Start(); var release = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously); var reached = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously); var active = 0; var maximum = 0; var counterGate = new object();
        f.Branch.Setup(x => x.ExecuteAsync(It.IsAny<ExecuteRepositoryBranchRequest>(), It.IsAny<CancellationToken>())).Returns(async (ExecuteRepositoryBranchRequest _, CancellationToken ct) =>
        { lock (counterGate) { active++; maximum = Math.Max(maximum, active); if (active == 6) reached.TrySetResult(); } try { await release.Task.WaitAsync(ct); return CustomResponse<string>.Ok("ok"); } finally { lock (counterGate) active--; } });
        var first = Request(3, 3); var second = Request(3, 3); await f.Queue.EnqueueAsync(first, default); await f.Queue.EnqueueAsync(second, default);
        await reached.Task.WaitAsync(TimeSpan.FromSeconds(10)); Assert.Equal(6, maximum); release.SetResult();
        await f.Wait(first.Id, value => value.FinishedAt != null); await f.Wait(second.Id, value => value.FinishedAt != null); Assert.Equal(6, maximum);
    }
    [Theory]
    [InlineData(1)][InlineData(2)][InlineData(10)]
    public async Task SupportsWorkspaceSizedParallelism(int parallelism)
    {
        await using var f=new Fixture();await f.Start();
        var release=new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var reached=new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var active=0;var maximum=0;var counterGate=new object();
        f.Branch.Setup(x=>x.ExecuteAsync(It.IsAny<ExecuteRepositoryBranchRequest>(),It.IsAny<CancellationToken>())).Returns(async(ExecuteRepositoryBranchRequest _,CancellationToken ct)=>{
            lock(counterGate){active++;maximum=Math.Max(maximum,active);if(active==parallelism)reached.TrySetResult();}
            try{await release.Task.WaitAsync(ct);return CustomResponse<string>.Ok("ok");}
            finally{lock(counterGate)active--;}
        });
        var request=Request(10,parallelism);await f.Queue.EnqueueAsync(request,default);
        try{await reached.Task.WaitAsync(TimeSpan.FromSeconds(10));Assert.Equal(parallelism,maximum);}
        finally{release.TrySetResult();}
        var final=await f.Wait(request.Id,value=>value.FinishedAt!=null);
        Assert.Equal(parallelism,maximum);Assert.Equal(parallelism,final.Parallelism);Assert.All(final.Items,item=>Assert.Equal("success",item.State));
    }
    [Fact]
    public async Task ValidatesQueueScopeTokenDuplicateRepositoryAndLimitsWithoutStartingGit()
    {
        await using var f = new Fixture(); await f.Start(); var request = Request();
        var invalid = new[] { request with { Id = Guid.Empty }, request with { Items = [] }, request with { Parallelism = 0 }, request with { Parallelism = 101 }, request with { Items = [request.Items[0], request.Items[0]] }, request with { Items = [request.Items[0] with { ProfileId = -1 }] }, request with { Items = [new(new(new(1, 0, "reset", "main"), new string('a', 64)))] }, request with { Items = [new(new(new(1, 0, "push", "main", ForcePush: true), new string('a', 64)))] }, request with { Items = [new(new(new(1, 0, "fetch", "origin"), "bad"))] } };
        foreach (var value in invalid) await Assert.ThrowsAsync<ValidationAppException>(() => f.Queue.EnqueueAsync(value, default));
        await Assert.ThrowsAsync<ValidationAppException>(() => f.Queue.ListAsync(0, default));
        await Assert.ThrowsAsync<NotFoundAppException>(() => f.Queue.GetAsync(Guid.NewGuid(), default));
        f.Branch.Verify(x => x.ExecuteAsync(It.IsAny<ExecuteRepositoryBranchRequest>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task BoundsResidentJobsAndCanStopOrCancelBeforeStartingAnyGitProcess()
    {
        await using var f = new Fixture(); var requests = Enumerable.Range(0, 16).Select(_ => Request(1)).ToArray();
        foreach (var request in requests) await f.Queue.EnqueueAsync(request, default);
        Assert.Equal("queued", (await f.Queue.EnqueueAsync(requests[0], default)).State);
        await Assert.ThrowsAsync<ConflictAppException>(() => f.Queue.EnqueueAsync(Request(1), default));
        Assert.Equal("paused", (await f.Queue.ControlAsync(new(requests[0].Id, "stop"), default)).State);
        await Assert.ThrowsAsync<ValidationAppException>(() => f.Queue.ControlAsync(new(requests[0].Id, "invalid"), default));
        Assert.Equal("cancelled", (await f.Queue.ControlAsync(new(requests[0].Id, "cancel"), default)).State);
        var replacement = Request(1); await f.Queue.EnqueueAsync(replacement, default);
        foreach (var request in requests.Skip(1).Append(replacement)) await f.Queue.ControlAsync(new(request.Id, "cancel"), default);
        await f.Start(); f.Branch.Verify(x => x.ExecuteAsync(It.IsAny<ExecuteRepositoryBranchRequest>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task MissingCatalogOrProfileFailureNeverPublishesAnAcceptedJob()
    {
        await using var f = new Fixture();
        f.Catalog.Setup(x => x.FindAsync(1, It.IsAny<CancellationToken>())).ReturnsAsync((GitRepository?)null);
        await Assert.ThrowsAsync<NotFoundAppException>(() => f.Queue.EnqueueAsync(Request(1), default));
        Assert.Empty(f.History.Rows);
        f.Profiles.Setup(x => x.ResolveAsync(It.IsAny<GitProfileScopeRequest>(), It.IsAny<int?>(), It.IsAny<CancellationToken>())).ThrowsAsync(new ConflictAppException("profile changed"));
        await Assert.ThrowsAsync<ConflictAppException>(() => f.Queue.EnqueueAsync(Request(1), default)); Assert.Empty(f.History.Rows);
    }

    [Fact]
    public async Task EventFailureDoesNotRepeatGitAndShutdownRecordsUnknownOutcome()
    {
        await using var f = new Fixture();
        f.Proxy.Setup(x => x.SendCoreAsync(It.IsAny<string>(), It.IsAny<object?[]>(), It.IsAny<CancellationToken>())).ThrowsAsync(new IOException("disconnected"));
        await f.Start(); var first = Request(1); await f.Queue.EnqueueAsync(first, default);
        Assert.Equal("done", (await f.Wait(first.Id, value => value.FinishedAt != null)).State);
        f.Branch.Setup(x => x.ExecuteAsync(It.IsAny<ExecuteRepositoryBranchRequest>(), It.IsAny<CancellationToken>())).Returns(async (ExecuteRepositoryBranchRequest _, CancellationToken ct) => { await Task.Delay(Timeout.Infinite, ct); return CustomResponse<string>.Ok("never"); });
        var second = Request(2); await f.Queue.EnqueueAsync(second, default); await f.Wait(second.Id, value => value.Items[0].State == "running");
        await f.Queue.StopAsync(new CancellationTokenSource(TimeSpan.FromSeconds(10)).Token);
        Assert.Equal("interrupted", (await f.Queue.GetAsync(second.Id, default)).State);
        f.Branch.Verify(x => x.ExecuteAsync(It.IsAny<ExecuteRepositoryBranchRequest>(), It.IsAny<CancellationToken>()), Times.Exactly(2));
    }

    [Fact]
    public async Task ReturnsRedactedGitDiagnosticTemporarilyWithoutPersistingItOrReexecutingTheItem()
    {
        await using var f = new Fixture(); await f.Start();
        var error = GitCosmos.Infrastructure.Git.GitFailure.FromCommand(new GitCosmos.Application.Interfaces.Git.GitCommandResult(1, "fatal: could not restore untracked files\npassword=private-secret"));
        f.Branch.Setup(x => x.ExecuteAsync(It.IsAny<ExecuteRepositoryBranchRequest>(), It.IsAny<CancellationToken>())).ThrowsAsync(error);
        var request = Request(1); await f.Queue.EnqueueAsync(request, default); var final = await f.Wait(request.Id, value => value.FinishedAt != null);
        Assert.Contains("could not restore", final.Items[0].Diagnostic); Assert.DoesNotContain("private-secret", final.Items[0].Diagnostic);
        Assert.Null(f.History.Rows[request.Id].Snapshot.Items[0].Diagnostic);
        Assert.Contains("could not restore", (await f.Queue.ListAsync(1, default))[0].Items[0].Diagnostic);
        Assert.Equal(final.Items[0].Diagnostic, (await f.Queue.EnqueueAsync(request, default)).Items[0].Diagnostic);
        f.Branch.Verify(x => x.ExecuteAsync(It.IsAny<ExecuteRepositoryBranchRequest>(), It.IsAny<CancellationToken>()), Times.Once);
        f.Clock.Now = f.Clock.Now.AddMinutes(31);
        Assert.Null((await f.Queue.GetAsync(request.Id, default)).Items[0].Diagnostic);
    }

    [Fact]
    public async Task BoundsTransientDiagnosticsIndependentlyOfDurableExecutionHistory()
    {
        await using var f = new Fixture(); await f.Start(); var ids = new List<Guid>();
        f.Branch.Setup(x => x.ExecuteAsync(It.IsAny<ExecuteRepositoryBranchRequest>(), It.IsAny<CancellationToken>())).ThrowsAsync(new OperationFailedAppException(new string('x', 13_000), "git_operation_failed"));
        using var limit = new CancellationTokenSource(TimeSpan.FromSeconds(10));
        for (var index = 0; index < 129; index++)
        {
            limit.Token.ThrowIfCancellationRequested(); f.Clock.Now = f.Clock.Now.AddSeconds(1);
            var request = Request(1); await f.Queue.EnqueueAsync(request, limit.Token); await f.Wait(request.Id, value => value.FinishedAt != null); ids.Add(request.Id);
        }
        Assert.Null((await f.Queue.GetAsync(ids[0], default)).Items[0].Diagnostic);
        Assert.Equal(12_000, (await f.Queue.GetAsync(ids[^1], default)).Items[0].Diagnostic!.Length);
        Assert.Equal(ids.Order(), f.History.Rows.Keys.Order()); Assert.All(f.History.Rows.Values, row => Assert.Null(row.Snapshot.Items[0].Diagnostic));
    }
}
