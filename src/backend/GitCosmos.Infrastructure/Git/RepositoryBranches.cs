using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.Common.Localization;
using GitCosmos.Application.DTOs.Requests.Repository;
using GitCosmos.Application.Interfaces.Git;

namespace GitCosmos.Infrastructure.Git;

public class RepositoryBranches(IBoundedGitProcessRunner reader, IGitMutationRunner writer,
    IGitRepositoryInspector inspector, IRepositoryChangesReader changes) : IRepositoryBranches
{
    private readonly BranchOperationEngine _operations = new(reader, writer);
    private readonly RepositoryGroupOperations _groups = new(reader, writer);
    private readonly CommitOperations _commits = new(reader, writer);
    private readonly RepositoryResourceOperations _resources = new(reader, writer);
    private readonly RepositoryRemoteOperations _remotes = new(reader, writer);
    public Task<CommitActionContext> ReadCommitContextAsync(string localPath, string sha, CancellationToken cancellationToken = default) => LockedAsync(localPath, () => _commits.ContextAsync(localPath, sha, cancellationToken), cancellationToken);
    public Task<string> ReadPatchAsync(string localPath, CommitActionQuery request, CancellationToken cancellationToken = default) => LockedAsync(localPath, () => _commits.PatchAsync(localPath, request, cancellationToken), cancellationToken);
    public Task<IReadOnlyList<GitCommitFile>> ReadComparisonAsync(string localPath, string sha, CancellationToken cancellationToken = default) => LockedAsync(localPath, () => _commits.ComparisonAsync(localPath, sha, cancellationToken), cancellationToken);
    public async Task<SidebarResources> ReadSidebarAsync(string localPath, CancellationToken cancellationToken = default)
    { await ValidateRootAsync(localPath, cancellationToken); return await _groups.ReadSidebarAsync(localPath, cancellationToken); }
    public async Task<BranchResources> ReadResourcesAsync(string localPath, CancellationToken cancellationToken = default)
    {
        await ValidateRootAsync(localPath, cancellationToken);
        return await _operations.ResourcesAsync(localPath, cancellationToken);
    }
    private const string Format = "--format=%(refname)%00%(objectname)%00%(upstream)%00%(worktreepath)%00%(upstream:track)";
    private async Task<string> ReadGitAsync(string path, IReadOnlyList<string> arguments, CancellationToken cancellationToken)
    {
        var output = await reader.RunLimitedAsync(path, arguments, 1_000_000, cancellationToken);
        if (output.ExitCode != 0) throw GitFailure.From(output);
        if (output.Truncated) throw Failed();
        return output.Output;
    }
    private async Task ValidateRootAsync(string path, CancellationToken cancellationToken)
    {
        var root = await inspector.InspectAsync(path, cancellationToken);
        if (!root.LocalPath.Equals(Path.TrimEndingDirectorySeparator(Path.GetFullPath(path)), StringComparison.OrdinalIgnoreCase))
            throw new ValidationAppException(LocalizedText.Get("dashboard.root_changed"));
    }
    public async Task<LocalGitBranches> ReadAsync(string localPath, CancellationToken cancellationToken = default)
    {
        await ValidateRootAsync(localPath, cancellationToken);
        var status = (await changes.ReadAsync(localPath, cancellationToken)).Status;
        var output = await ReadGitAsync(localPath, ["for-each-ref", "--sort=refname", Format, "refs/heads/"], cancellationToken);
        var branches = new List<LocalGitBranch>();
        foreach (var line in output.Split('\n', StringSplitOptions.RemoveEmptyEntries))
        {
            var fields = line.TrimEnd('\r').Split('\0');
            if (fields.Length != 5 || !fields[0].StartsWith("refs/heads/", StringComparison.Ordinal) || !GitHistoryParser.IsSha(fields[1])) throw Failed();
            var name = fields[0][11..];
            branches.Add(new(name, fields[1], fields[2].Length == 0 ? null : fields[2], !status.IsDetached && name == status.Branch, fields[3].Length > 0, TrackCount(fields[4], "ahead"), TrackCount(fields[4], "behind")));
        }
        return new(status.Branch, status.IsDetached, status.HasCommits, branches);
    }
    private static int TrackCount(string tracking, string direction)
    {
        var match = System.Text.RegularExpressions.Regex.Match(tracking, @"\b" + direction + @" (\d+)", System.Text.RegularExpressions.RegexOptions.CultureInvariant, TimeSpan.FromSeconds(1));
        return match.Success && int.TryParse(match.Groups[1].Value, out var count) ? count : 0;
    }
    private async Task<T> LockedAsync<T>(string path, Func<Task<T>> action, CancellationToken cancellationToken)
    {
        await ValidateRootAsync(path, cancellationToken);
        var common = (await ReadGitAsync(path, ["rev-parse", "--path-format=absolute", "--git-common-dir"], cancellationToken)).Trim();
        var gate = GitRepositoryMutationLock.For(common);
        await gate.WaitAsync(cancellationToken);
        try { return await action(); }
        finally { gate.Release(); }
    }
    private async Task<RepositoryBranchPlan> PrepareCoreAsync(string path, RepositoryBranchRequest request, CancellationToken cancellationToken)
    {
        if (RepositoryRemoteOperations.Handles(request.Operation)) return await _remotes.PrepareAsync(path, request, cancellationToken);
        if (RepositoryResourceOperations.Handles(request.Operation)) return await _resources.PrepareAsync(path, request, cancellationToken);
        if (RepositoryGroupOperations.Handles(request.Operation)) return await _groups.PrepareAsync(path, request, cancellationToken);
        if (CommitOperations.Handles(request.Operation)) return await _commits.PrepareAsync(path, request, cancellationToken);
        var snapshot = await ReadAsync(path, cancellationToken);
        if (BranchOperationEngine.Handles(request)) return await _operations.PrepareAsync(path, snapshot, request, cancellationToken);
        var source = snapshot.Branches.FirstOrDefault(branch => branch.Name == request.Name)
            ?? throw new ConflictAppException(LocalizedText.Get("branch.missing"));
        var gitDir = (await ReadGitAsync(path, ["rev-parse", "--absolute-git-dir"], cancellationToken)).Trim();
        if (new[] { "MERGE_HEAD", "CHERRY_PICK_HEAD", "REVERT_HEAD", "rebase-merge", "rebase-apply", "BISECT_LOG" }.Any(name => Path.Exists(Path.Combine(gitDir, name))))
            throw new ConflictAppException(LocalizedText.Get("edit.in_progress"));
        if (request.Operation is "create" or "rename")
        {
            var valid = await reader.RunLimitedAsync(path, ["check-ref-format", "refs/heads/" + request.NewName], 256, cancellationToken);
            if (valid.Truncated || valid.ExitCode is not (0 or 1)) throw Failed();
            if (valid.ExitCode == 1) throw new ValidationAppException(LocalizedText.Get("branch.invalid"));
            if (snapshot.Branches.Any(branch => branch.Name.Equals(request.NewName, StringComparison.OrdinalIgnoreCase)))
                throw new ConflictAppException(LocalizedText.Get("branch.exists"));
        }
        if ((request.Operation == "delete" && source.IsCurrent) || (request.Operation is "rename" or "delete" && source.IsCheckedOut && !source.IsCurrent))
            throw new ConflictAppException(LocalizedText.Get("branch.checked_out"));
        var state = await ReadGitAsync(path, ["status", "--porcelain=v2", "-z", "--untracked-files=all"], cancellationToken);
        if(request.Operation=="create") { BranchCreation.Validate(request,state.Length>0); if(request.ExpectedCurrentBranch is not null && request.ExpectedCurrentBranch!=snapshot.CurrentBranch)throw new ConflictAppException(LocalizedText.Get("edit.stale")); }
        if (request.Operation == "checkout" && request.LocalChangesAction is not ("" or "keep" or "stash" or "discard")) throw new ValidationAppException(LocalizedText.Get("branch.invalid"));
        if ((request.Operation == "checkout" && (source.IsCurrent || source.IsCheckedOut || state.Length > 0 && request.LocalChangesAction is not ("keep" or "stash" or "discard"))))
            throw new ConflictAppException(LocalizedText.Get("branch.checkout_blocked"));
        var head = snapshot.HasCommits ? (await ReadGitAsync(path, ["rev-parse", "--verify", "HEAD"], cancellationToken)).Trim() : "";
        if (request.Operation == "delete")
        {
            if (head.Length == 0) throw new ConflictAppException(LocalizedText.Get("branch.unmerged"));
            var merged = await reader.RunLimitedAsync(path, ["merge-base", "--is-ancestor", source.Sha, head], 256, cancellationToken);
            if (merged.Truncated || merged.ExitCode is not (0 or 1)) throw Failed();
            if (merged.ExitCode == 1) throw new ConflictAppException(LocalizedText.Get("branch.unmerged"));
        }
        var index = await ReadGitAsync(path, ["ls-files", "--stage", "-z"], cancellationToken);
        var remotePlan = request.DeleteRemoteCounterpart ? await RemoteDeletionAsync(path, source, request, cancellationToken) : null;
        var discardState=request.Operation=="create" ? await BranchCreation.DiscardStateAsync(reader,path,request,cancellationToken) : "";
        var stateToken = JsonSerializer.Serialize(new { Profile = GitCosmos.Application.Common.Profiles.GitProfileExecution.Fingerprint,  Path = path, Request = request, Snapshot = snapshot, Head = head, State = state, Index = index, DiscardState=discardState, Remote = remotePlan?.Token });
        var token = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(stateToken)));
        return new(token, request.Operation, request.Name, request.NewName, source.Sha) {HasLocalChanges=state.Length>0,CurrentBranch=snapshot.CurrentBranch,Head=head};
    }
    public Task<RepositoryBranchPlan> PrepareAsync(string localPath, RepositoryBranchRequest request, CancellationToken cancellationToken = default) =>
        LockedAsync(localPath, async () => {
            var plan = await PrepareCoreAsync(localPath, request, cancellationToken);
            var modules = request.Operation is "updateSubmodules" or "initSubmodules" ? (await _groups.Modules(localPath, cancellationToken)).Select(item => item.Path).ToArray() : [];
            var commands = RepositoryCommandPreview.Build(request, plan, modules);
            if (request.DeleteRemoteCounterpart) {
                var source = (await ReadAsync(localPath, cancellationToken)).Branches.Single(branch => branch.Name == plan.Name);
                var remote = await RemoteDeletionAsync(localPath, source, request, cancellationToken);
                commands = [.. commands, .. RepositoryCommandPreview.Build(RemoteRequest(request, remote.Name), remote)];
            }
            return plan with { Commands = commands };
        }, cancellationToken);
    public Task<string> ExecuteAsync(string localPath, ExecuteRepositoryBranchRequest request, CancellationToken cancellationToken = default) =>
        LockedAsync(localPath, async () =>
        {
            var plan = await PrepareCoreAsync(localPath, request.Request, cancellationToken);
            if (!plan.Token.Equals(request.Token, StringComparison.Ordinal)) throw new ConflictAppException(LocalizedText.Get("edit.stale"));
            if (RepositoryRemoteOperations.Handles(request.Request.Operation)) return await _remotes.ExecuteAsync(localPath, request.Request, cancellationToken);
            if (RepositoryResourceOperations.Handles(request.Request.Operation)) return await _resources.ExecuteAsync(localPath, request.Request, plan, cancellationToken);
            if (RepositoryGroupOperations.Handles(request.Request.Operation)) return await _groups.ExecuteAsync(localPath, request.Request, cancellationToken);
            if (CommitOperations.Handles(request.Request.Operation)) return await _commits.ExecuteAsync(localPath, request.Request, plan, cancellationToken);
            if (BranchOperationEngine.Handles(request.Request)) return await _operations.ExecuteAsync(localPath, request.Request, plan, cancellationToken);
            var remoteDeletion = request.Request.DeleteRemoteCounterpart ? await RemoteDeletionAsync(localPath, (await ReadAsync(localPath, cancellationToken)).Branches.Single(branch => branch.Name == plan.Name), request.Request, cancellationToken) : null;
            if(plan.Operation=="create")return await BranchCreation.ExecuteAsync(reader,writer,localPath,request.Request,plan,cancellationToken);
            string[] args = RepositoryCommandArguments.Local(request.Request, plan);
            if (plan.Operation == "checkout" && request.Request.LocalChangesAction == "stash")
            {
                var stash = await writer.RunAsync(localPath, ["stash", "push", "--include-untracked", "-m", "GitCosmos branch checkout"], cancellationToken);
                if (stash.ExitCode != 0) throw GitFailure.From(stash);
            }
            else if (plan.Operation == "checkout" && request.Request.LocalChangesAction == "discard")
            {
                var reset = await writer.RunAsync(localPath, ["reset", "--hard"], cancellationToken); if (reset.ExitCode != 0) throw GitFailure.From(reset);
                var clean = await writer.RunAsync(localPath, ["clean", "-fd"], cancellationToken); if (clean.ExitCode != 0) throw GitFailure.From(clean);
            }
            var result = await writer.RunAsync(localPath, args, cancellationToken);
            if (result.ExitCode != 0) throw GitFailure.From(result);
            if (plan.Operation == "checkout" && request.Request.LocalChangesAction == "stash")
            {
                var restore = await writer.RunAsync(localPath, ["stash", "pop", "--index"], cancellationToken);
                if (restore.ExitCode != 0) throw GitFailure.From(restore);
            }
            if(request.Request.UpdateSubmodulesAfterCheckout && (plan.Operation=="checkout" || plan.Operation=="create"&&request.Request.CheckoutAfterCreate))await CheckoutSubmodules.UpdateAsync(writer,localPath,cancellationToken);
            if (remoteDeletion is not null)
            {
                try { await _operations.ExecuteAsync(localPath, RemoteRequest(request.Request, remoteDeletion.Name), remoteDeletion, cancellationToken); }
                catch (OperationFailedAppException exception) { throw new OperationFailedAppException(exception.Message, exception.ErrorCode, exception.StatusCode); }
            }
            return plan.Operation is "create" or "rename" ? plan.NewName : plan.Name;
        }, cancellationToken);
    private static RepositoryBranchRequest RemoteRequest(RepositoryBranchRequest request, string name) => new(request.RepositoryId, request.WorkspaceId, "deleteRemote", name, IsRemote: true, Confirmation: name);
    private async Task<RepositoryBranchPlan> RemoteDeletionAsync(string path, LocalGitBranch source, RepositoryBranchRequest request, CancellationToken ct)
    {
        if (source.Upstream is null || !source.Upstream.StartsWith("refs/remotes/", StringComparison.Ordinal)) throw new ValidationAppException(LocalizedText.Get("branch.invalid"));
        return await _operations.PrepareAsync(path, await ReadAsync(path, ct), RemoteRequest(request, source.Upstream[13..]), ct);
    }
    private static OperationFailedAppException Failed() => new(LocalizedText.Get("branch.failed"));
}
