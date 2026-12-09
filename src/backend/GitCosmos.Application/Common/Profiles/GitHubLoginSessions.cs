using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.Common.Localization;
using GitCosmos.Application.DTOs.Responses.Profile;
using GitCosmos.Application.Interfaces.Git;
namespace GitCosmos.Application.Common.Profiles;

// Device codes never leave the backend. Completed metadata is retained briefly so
// a lost HTTP response can be reconciled without consuming the authorization twice.
public sealed class GitHubLoginSessions(TimeProvider clock)
{
    private readonly Dictionary<Guid, Session> sessions = [];
    public SemaphoreSlim SaveGate { get; } = new(1, 1);
    public Session Add(GitHubDeviceCode code, string name, int accountId, string revision, string username)
    {
        lock (sessions)
        {
            foreach (var key in sessions.Where(x => x.Value.ExpiresAt <= clock.GetUtcNow()).Select(x => x.Key).ToArray()) { sessions[key].Cancel.Cancel(); sessions.Remove(key); }
            if (sessions.Count >= 32) throw new ConflictAppException(LocalizedText.Get("oauth.limit"));
            var session = new Session(code, name, accountId, revision, username, clock.GetUtcNow()); sessions.Add(session.Id, session); return session;
        }
    }
    public Session Find(Guid id)
    {
        lock (sessions) return sessions.TryGetValue(id, out var session) && session.ExpiresAt > clock.GetUtcNow() && !session.Cancel.IsCancellationRequested ? session : throw new ValidationAppException(LocalizedText.Get("oauth.expired"));
    }
    public void Cancel(Guid id) { lock (sessions) { if (sessions.Remove(id, out var session)) session.Cancel.Cancel(); } }
    public sealed class Session(GitHubDeviceCode code, string name, int accountId, string revision, string username, DateTimeOffset now)
    {
        public Guid Id { get; } = Guid.NewGuid();
        public string DeviceCode { get; private set; } = code.DeviceCode;
        public string UserCode { get; } = code.UserCode;
        public string Name { get; } = name;
        public int AccountId { get; } = accountId;
        public string Revision { get; } = revision;
        public string Username { get; } = username;
        public DateTimeOffset ExpiresAt { get; } = now.AddSeconds(code.ExpiresIn);
        public DateTimeOffset NextPoll { get; set; } = now.AddSeconds(code.Interval);
        public int Interval { get; set; } = code.Interval;
        public SemaphoreSlim Gate { get; } = new(1, 1);
        public CancellationTokenSource Cancel { get; } = new();
        public GitAccountResponse? Account { get; private set; }
        public GitHubOAuthToken? Token { get; private set; }
        public void Authorize(GitHubOAuthToken token) { Token = token; DeviceCode = ""; }
        public void Complete(GitAccountResponse account) { Account = account; DeviceCode = ""; Token = null; }
        public override string ToString() => "GitHub login session [redacted]";
    }
}
