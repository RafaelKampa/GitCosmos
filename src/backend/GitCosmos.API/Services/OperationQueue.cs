using System.Security.Cryptography;
using System.Collections.Concurrent;
using System.Text.Json;
using System.Threading.Channels;
using GitCosmos.API.Hubs;
using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.Common.Localization;
using GitCosmos.Application.Common.Profiles;
using GitCosmos.Application.DTOs.Requests.Profile;
using GitCosmos.Application.DTOs.Requests.Repository;
using GitCosmos.Application.DTOs.Responses.Repository;
using GitCosmos.Application.Interfaces.Repositories;
using GitCosmos.Application.Interfaces.Services;
using GitCosmos.Domain.Interfaces.Repositories;
using Microsoft.AspNetCore.SignalR;
using GitCosmos.Application.Validators;
using GitCosmos.Application.Validators.Repository;
namespace GitCosmos.API.Services;

// Credentials are resolved inside a fresh scope for each item; only reviewed requests live in memory.
public sealed class OperationQueue(IServiceScopeFactory scopes, IHubContext<OperationsHub> hub, ILogger<OperationQueue> logger, TimeProvider clock) : BackgroundService, IOperationQueue
{
    private readonly Channel<Guid> pending = Channel.CreateUnbounded<Guid>();
    private readonly Dictionary<Guid, Job> jobs = [];
    private readonly SemaphoreSlim gate = new(1);
    private readonly SemaphoreSlim processes = new(100);
    private readonly ConcurrentDictionary<(Guid Id, int Position), (DateTimeOffset CreatedAt, string Message)> diagnostics = new();
    private CancellationToken stopping;
    private const int MaximumActive = 16;
    private sealed class Job(QueueOperationRequest request, string hash, OperationSnapshot snapshot, string language)
    {
        public QueueOperationRequest Request { get; } = request;
        public string Hash { get; } = hash;
        public OperationSnapshot Snapshot { get; set; } = snapshot;
        public string Language { get; } = language;
        public CancellationTokenSource Cancel { get; } = new();
        public bool Stop { get; set; }
        public bool Running { get; set; }
    }
    private static Exception Invalid() => new ValidationAppException(LocalizedText.Get("operation.invalid"));
    private static Exception Missing() => new NotFoundAppException(LocalizedText.Get("operation.missing"));
    private static (int RepositoryId, int WorkspaceId, string Operation) Scope(QueueOperationItem item) =>
        item.Execution is { } branch ? (branch.Request.RepositoryId, branch.Request.WorkspaceId, branch.Request.Operation) :
        item.Commit is { } commit ? (commit.Request.RepositoryId, commit.Request.WorkspaceId, "commit") :
        (item.Stash!.RepositoryId, item.Stash.WorkspaceId, "stash");
    private static void ValidateItem(QueueOperationItem? item)
    {
        if (item is null || item.ProfileId < 0 ||
            (item.Execution is null ? 0 : 1) + (item.Commit is null ? 0 : 1) + (item.Stash is null ? 0 : 1) != 1) throw Invalid();
        string? token;
        if (item.Execution is { } branch)
        {
            if (branch.Request is not { } r || r.Operation is not ("fetch" or "pull" or "push" or "checkout" or "merge" or "rebase" or "tag" or "commitTag" or "stashApply" or "create") ||
                r.ForcePush || r.PushAllTags || r.AccountId != "") throw Invalid();
            new RepositoryBranchRequestValidator().ValidateAndThrowApp(r); token = branch.Token;
        }
        else if (item.Commit is { } commit)
        {
            if (commit.Request is not { Operation: "commit", Amend: false, Push: false } r) throw Invalid();
            new RepositoryEditRequestValidator().ValidateAndThrowApp(r); token = commit.Token;
        }
        else
        {
            var stash = item.Stash!;
            if (stash.Action != "stash") throw Invalid();
            new LocalFilesRequestValidator().ValidateAndThrowApp(stash); token = stash.Token;
        }
        if (token is not { Length: 64 } || !token.All(Uri.IsHexDigit)) throw Invalid();
    }
    private void CaptureDiagnostic(Guid id, int position, AppException error)
    {
        // Only GitFailure's bounded/redacted diagnostic is eligible. Never persist it or arbitrary exceptions.
        if (error.ErrorCode != "git_operation_failed") return;
        diagnostics[(id, position)] = (clock.GetUtcNow(), error.Message[..Math.Min(error.Message.Length, 12_000)]);
        foreach (var entry in diagnostics.OrderByDescending(item => item.Value.CreatedAt).Skip(128)) diagnostics.TryRemove(entry.Key, out _);
    }
    private OperationSnapshot WithDiagnostics(OperationSnapshot snapshot)
    {
        foreach (var entry in diagnostics.Where(item => item.Value.CreatedAt < clock.GetUtcNow().AddMinutes(-30))) diagnostics.TryRemove(entry.Key, out _);
        return snapshot with { Items = snapshot.Items.Select(item => diagnostics.TryGetValue((snapshot.Id, item.Position), out var diagnostic) ? item with { Diagnostic = diagnostic.Message } : item).ToArray() };
    }
    private async Task<T> WithHistory<T>(Func<IOperationHistoryRepository, Task<T>> action)
    { await using var scope = scopes.CreateAsyncScope(); return await action(scope.ServiceProvider.GetRequiredService<IOperationHistoryRepository>()); }
    private async Task Save(Job job)
    {
        // Called under gate: revisions reach storage in order, before any mutation begins.
        await WithHistory(async history => { await history.SaveAsync(job.Snapshot, job.Hash, CancellationToken.None); return true; });
        try { await hub.Clients.All.SendAsync("OperationChanged", job.Snapshot.Id, job.Snapshot.Revision, CancellationToken.None); }
        catch (Exception error) { logger.LogWarning("Operation event delivery failed: {Type}", error.GetType().Name); }
    }
    public async Task<OperationSnapshot> EnqueueAsync(QueueOperationRequest request, CancellationToken ct)
    {
        if (request.Id == Guid.Empty || request.Items is not { Length: > 0 and <= 100 } || request.Parallelism is < 1 or > 100) throw Invalid();
        foreach (var item in request.Items) ValidateItem(item);
        if (request.Items.Select(item => Scope(item).RepositoryId).Distinct().Count() != request.Items.Length) throw Invalid();
        var frozen = JsonSerializer.Deserialize<QueueOperationRequest>(JsonSerializer.Serialize(request))!;
        var hash = Convert.ToHexString(SHA256.HashData(JsonSerializer.SerializeToUtf8Bytes(frozen)));
        await gate.WaitAsync(ct);
        try
        {
            var existing = await WithHistory(history => history.FindAsync(request.Id, ct));
            if (existing is not null)
            { if (existing.Value.Hash != hash) throw Invalid(); return WithDiagnostics(existing.Value.Snapshot); }
            if (jobs.Count >= MaximumActive) throw new ConflictAppException(LocalizedText.Get("operation.full"));
            await using var scope = scopes.CreateAsyncScope();
            var catalog = scope.ServiceProvider.GetRequiredService<IRepositoryCatalogRepository>();
            var profiles = scope.ServiceProvider.GetRequiredService<IGitProfileService>();
            var items = new List<OperationItemSnapshot>();
            foreach (var item in frozen.Items)
            {
                var r = Scope(item);
                var profile = await profiles.ResolveAsync(new GitProfileScopeRequest(r.RepositoryId, r.WorkspaceId), item.ProfileId, ct);
                var repo = await catalog.FindAsync(r.RepositoryId, ct) ?? throw Missing();
                items.Add(new(items.Count + 1, r.RepositoryId, r.WorkspaceId, repo.Name, r.Operation, "queued", profile.Name, ""));
            }
            var job = new Job(frozen, hash, new(request.Id, 1, "queued", DateTimeOffset.UtcNow, null, request.Parallelism, items.ToArray()), RequestLanguage.Current);
            await Save(job); jobs.Add(request.Id, job); pending.Writer.TryWrite(request.Id); return job.Snapshot;
        }
        finally { gate.Release(); }
    }
    public async Task<OperationSnapshot> GetAsync(Guid id, CancellationToken ct) =>
        WithDiagnostics((await WithHistory(history => history.FindAsync(id, ct)))?.Snapshot ?? throw Missing());
    public async Task<IReadOnlyList<OperationSnapshot>> ListAsync(int page, CancellationToken ct)
    { if (page is < 1 or > 10000) throw Invalid(); return (await WithHistory(history => history.ListAsync((page - 1) * 20, 20, ct))).Select(WithDiagnostics).ToArray(); }
    public async Task<OperationSnapshot> ControlAsync(OperationControlRequest request, CancellationToken ct)
    {
        await gate.WaitAsync(ct);
        try
        {
            if (!jobs.TryGetValue(request.Id, out var job)) return await GetAsync(request.Id, ct);
            if (request.Action == "continue" && job.Snapshot.State == "paused" && !job.Snapshot.Items.Any(item => item.State == "uncertain"))
            {
                job.Stop = false; job.Snapshot = job.Snapshot with { State = "queued", Revision = job.Snapshot.Revision + 1 };
                await Save(job); pending.Writer.TryWrite(request.Id);
            }
            else if (request.Action is "stop" or "cancel")
            {
                job.Stop = true;
                if (request.Action == "cancel") job.Cancel.Cancel();
                job.Snapshot = job.Snapshot with { Revision = job.Snapshot.Revision + 1, State = "stopping" };
                await Save(job);
                if (!job.Running) await Finish(job);
            }
            else throw Invalid();
            return WithDiagnostics(job.Snapshot);
        }
        finally { gate.Release(); }
    }
    public override async Task StartAsync(CancellationToken ct)
    {
        await WithHistory(async history => { await history.RecoverAsync(ct); await history.PruneAsync(ct); return true; });
        await base.StartAsync(ct);
    }
    protected override async Task ExecuteAsync(CancellationToken ct)
    {
        stopping = ct;
        var running = new List<Task>();
        try
        {
            await foreach (var id in pending.Reader.ReadAllAsync(ct))
            { running.RemoveAll(task => task.IsCompleted); running.Add(Run(id)); }
        }
        catch (OperationCanceledException) when (ct.IsCancellationRequested) { }
        await Task.WhenAll(running);
    }
    private async Task Run(Guid id)
    {
        Job? job;
        await gate.WaitAsync();
        try { jobs.TryGetValue(id, out job); if (job is null || job.Stop || job.Snapshot.State != "queued") return;
            job.Running = true; job.Snapshot = job.Snapshot with { Revision = job.Snapshot.Revision + 1, State = "running" }; await Save(job); }
        finally { gate.Release(); }
        try { await Task.WhenAll(Enumerable.Range(0, Math.Min(job.Request.Parallelism,job.Request.Items.Length)).Select(_ => Consume(job))); }
        catch (Exception error) { logger.LogError("Operation worker interrupted: {Type}", error.GetType().Name); job.Stop = true; }
        await gate.WaitAsync(); try { await Finish(job); } finally { gate.Release(); }
    }
    private async Task Consume(Job job)
    {
        using var linked = CancellationTokenSource.CreateLinkedTokenSource(stopping, job.Cancel.Token);
        while (!linked.IsCancellationRequested)
        {
            try { await processes.WaitAsync(linked.Token); } catch (OperationCanceledException) { break; }
            var index = -1;
            try
            {
                await gate.WaitAsync();
                try
                {
                    if (job.Stop) return;
                    index = Array.FindIndex(job.Snapshot.Items, item => item.State == "queued");
                    if (index < 0) return;
                    await Update(job, index, job.Snapshot.Items[index] with { State = "running", StartedAt = DateTimeOffset.UtcNow });
                }
                finally { gate.Release(); }
                var item = job.Request.Items[index]; var state = "success"; var code = ""; string? resultSha = null;
                try
                {
                    await using var scope = scopes.CreateAsyncScope(); RequestLanguage.Current = job.Language;
                    var profiles = scope.ServiceProvider.GetRequiredService<IGitProfileService>();
                    var r = Scope(item);
                    var profile = await profiles.ResolveAsync(new(r.RepositoryId, r.WorkspaceId), item.ProfileId, linked.Token);
                    using var context = GitProfileExecution.Enter(profile);
                    if (item.Commit is { } commit)
                    {
                        var result = await scope.ServiceProvider.GetRequiredService<IRepositoryEditService>().ExecuteAsync(commit, linked.Token);
                        if (!result.Success || result.Result is not { Committed: true }) { state = "failed"; code = "failed"; }
                        else if (result.Result.Head is { Length: 40 or 64 } head && head.All(Uri.IsHexDigit)) resultSha = head;
                        else { state = "uncertain"; code = "unknown"; }
                    }
                    else if (item.Stash is { } stash)
                    {
                        var result = await scope.ServiceProvider.GetRequiredService<ILocalFilesService>().ExecuteAsync(stash, linked.Token);
                        if (!result.Success || !result.Result) { state = "failed"; code = "failed"; }
                    }
                    else
                    {
                        var result = await scope.ServiceProvider.GetRequiredService<IRepositoryBranchService>().ExecuteAsync(item.Execution!, linked.Token);
                        if (!result.Success || result.Result is null) { state = "failed"; code = "failed"; }
                    }
                }
                catch (OperationCanceledException) { state = "uncertain"; code = "cancelled"; }
                catch (AppException error) { CaptureDiagnostic(job.Snapshot.Id, index + 1, error); state = error.ErrorCode.Contains("partial", StringComparison.Ordinal) ? "uncertain" : "failed"; code = error.ErrorCode.Contains("authentication", StringComparison.Ordinal) ? "authentication" : "review"; }
                catch (Exception) { state = "uncertain"; code = "unknown"; }
                await gate.WaitAsync();
                try { if (state != "success") job.Stop = true;
                    await Update(job, index, job.Snapshot.Items[index] with { State = state, Code = code, ResultSha = resultSha, FinishedAt = DateTimeOffset.UtcNow }); }
                finally { gate.Release(); }
            }
            finally { processes.Release(); }
        }
    }
    private async Task Update(Job job, int index, OperationItemSnapshot item)
    {
        var items = job.Snapshot.Items.ToArray(); items[index] = item;
        job.Snapshot = job.Snapshot with { Revision = job.Snapshot.Revision + 1, Items = items }; await Save(job);
    }
    private async Task Finish(Job job)
    {
        job.Running = false;
        var now = DateTimeOffset.UtcNow;
        var items = job.Snapshot.Items.Select(item => item.State == "running" ? item with { State = "uncertain", Code = "interrupted", FinishedAt = now } :
            job.Cancel.IsCancellationRequested || stopping.IsCancellationRequested ? item.State == "queued" ? item with { State = "cancelled", Code = "cancelled", FinishedAt = now } : item : item).ToArray();
        var paused = items.Any(item => item.State == "queued") && !items.Any(item => item.State == "uncertain");
        if (items.Any(item => item.State == "uncertain")) items = items.Select(item => item.State == "queued" ? item with { State = "cancelled", FinishedAt = now } : item).ToArray();
        job.Snapshot = job.Snapshot with { Revision = job.Snapshot.Revision + 1, Items = items,
            State = paused ? "paused" : items.Any(item => item.State == "uncertain") ? "interrupted" : items.Any(item => item.State == "failed") ? "failed" : items.Any(item => item.State == "cancelled") ? "cancelled" : "done", FinishedAt = paused ? null : now };
        await Save(job);
        if (!paused) { jobs.Remove(job.Snapshot.Id); job.Cancel.Dispose();
            await WithHistory(async history => { await history.PruneAsync(CancellationToken.None); return true; }); }
    }
}
