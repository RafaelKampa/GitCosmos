using GitCosmos.Application.Interfaces.FileSystem;

namespace GitCosmos.Infrastructure.FileSystem;

// Watcher callbacks only record revisions. Git status is read by the scoped application use case.
public sealed class RepositoryChangeMonitor(Func<string, FileSystemWatcher>? createWatcher = null, TimeSpan? quietWindow = null, TimeSpan? waitTimeout = null) : IRepositoryChangeMonitor, IDisposable
{
    private readonly object _gate = new();
    private readonly string _session = Guid.NewGuid().ToString("N");
    private readonly Dictionary<int, Registration> _roots = [];
    private readonly Dictionary<int, long> _versions = [];
    private TaskCompletionSource _changed = NewSignal();
    private long _revision;
    private bool _disposed;
    private static TaskCompletionSource NewSignal() => new(TaskCreationOptions.RunContinuationsAsynchronously);

    public void Synchronize(IReadOnlyList<RepositoryWatchRoot> roots)
    {
        lock (_gate)
        {
            ObjectDisposedException.ThrowIf(_disposed, this);
            foreach (var id in _roots.Keys.Except(roots.Select(root => root.Id)).ToArray())
            { _roots[id].Dispose(); _roots.Remove(id); _versions.Remove(id); }
            foreach (var root in roots)
            {
                if (_roots.TryGetValue(root.Id, out var old))
                {
                    if (old.Path == root.LocalPath && !old.Failed) continue;
                    old.Dispose(); _roots.Remove(root.Id);
                }
                var registration = new Registration(root.LocalPath); _roots[root.Id] = registration;
                try
                {
                    foreach (var directory in WatchDirectories(root.LocalPath))
                    {
                        var watcher = createWatcher is null ? new FileSystemWatcher(directory) : createWatcher(directory);
                        watcher.IncludeSubdirectories = true; watcher.NotifyFilter = NotifyFilters.FileName | NotifyFilters.DirectoryName | NotifyFilters.LastWrite | NotifyFilters.Size; watcher.InternalBufferSize = 32 * 1024;
                        registration.Watchers.Add(watcher);
                        watcher.Changed += (_, args) => Notify(root.Id, args.FullPath, directory != root.LocalPath);
                        watcher.Created += (_, args) => Notify(root.Id, args.FullPath, directory != root.LocalPath);
                        watcher.Deleted += (_, args) => Notify(root.Id, args.FullPath, directory != root.LocalPath);
                        watcher.Renamed += (_, args) => { Notify(root.Id, args.OldFullPath, directory != root.LocalPath); Notify(root.Id, args.FullPath, directory != root.LocalPath); };
                        watcher.Error += (_, _) => { lock (_gate) { registration.Failed = true; Notify(root.Id, root.LocalPath); } };
                        watcher.EnableRaisingEvents = true;
                    }
                }
                catch (Exception exception) when (exception is IOException or UnauthorizedAccessException or ArgumentException)
                { registration.Dispose(); registration.Failed = true; }
                Notify(root.Id, root.LocalPath);
            }
        }
    }

    public static IReadOnlyList<string> WatchDirectories(string root)
    {
        var result = new List<string> { root };
        var dotGit = System.IO.Path.Combine(root, ".git");
        if (!File.Exists(dotGit)) return result;
        var pointer = File.ReadAllText(dotGit).Trim();
        if (!pointer.StartsWith("gitdir: ", StringComparison.OrdinalIgnoreCase)) return result;
        var git = System.IO.Path.GetFullPath(pointer[8..], root); result.Add(git);
        var common = System.IO.Path.Combine(git, "commondir");
        if (File.Exists(common)) result.Add(System.IO.Path.GetFullPath(File.ReadAllText(common).Trim(), git));
        return result.Distinct(StringComparer.OrdinalIgnoreCase).ToArray();
    }

    public static bool Relevant(string path, bool metadata = false)
    {
        var normalized = path.Replace('\\', '/');
        if (normalized.EndsWith("/logs/refs/stash", StringComparison.OrdinalIgnoreCase)) return true;
        return !normalized.Contains("/.git/objects/", StringComparison.OrdinalIgnoreCase)
            && !(metadata && normalized.Contains("/objects/", StringComparison.OrdinalIgnoreCase))
            && !normalized.Contains("/.git/logs/", StringComparison.OrdinalIgnoreCase)
            && !((metadata || normalized.Contains("/.git/", StringComparison.OrdinalIgnoreCase)) && normalized.EndsWith(".lock", StringComparison.OrdinalIgnoreCase));
    }

    public void Notify(int repositoryId, string path, bool metadata = false)
    {
        if (!Relevant(path, metadata)) return;
        lock (_gate)
        {
            if (_disposed || !_roots.ContainsKey(repositoryId)) return;
            if (string.Equals(System.IO.Path.GetFullPath(path), System.IO.Path.Combine(_roots[repositoryId].Path, ".git"), StringComparison.OrdinalIgnoreCase)) _roots[repositoryId].Failed = true;
            _versions[repositoryId] = ++_revision;
            _changed.TrySetResult();
        }
    }

    public async Task<RepositoryUpdates> WaitAsync(string? session, long cursor, CancellationToken cancellationToken)
    {
        Task signal;
        lock (_gate)
        {
            ObjectDisposedException.ThrowIf(_disposed, this);
            if (session != _session || cursor != _revision) signal = Task.CompletedTask;
            else { if (_changed.Task.IsCompleted) _changed = NewSignal(); signal = _changed.Task; }
        }
        try { await signal.WaitAsync(waitTimeout ?? TimeSpan.FromSeconds(20), cancellationToken); }
        catch (TimeoutException) { }
        // A bounded window coalesces a burst without starving refreshes during long builds.
        if (signal.IsCompletedSuccessfully) await Task.Delay(quietWindow ?? TimeSpan.FromMilliseconds(750), cancellationToken);
        lock (_gate)
        {
            return new(_session, _revision, _versions.Where(item => session != _session || cursor > _revision || item.Value > cursor).Select(item => item.Key).ToArray());
        }
    }

    public void Dispose()
    {
        lock (_gate)
        {
            if (_disposed) return;
            _disposed = true; foreach (var root in _roots.Values) root.Dispose(); _roots.Clear();
            _changed.TrySetCanceled();
        }
    }
    private sealed class Registration(string path) : IDisposable
    {
        public string Path { get; } = path;
        public bool Failed { get; set; }
        public List<FileSystemWatcher> Watchers { get; } = [];
        public void Dispose() { foreach (var watcher in Watchers) watcher.Dispose(); Watchers.Clear(); }
    }
}
