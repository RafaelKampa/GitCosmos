using GitCosmos.Application.Common;
using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.Common.Localization;
using GitCosmos.Application.Common.Profiles;
using GitCosmos.Application.DTOs.Requests.Profile;
using GitCosmos.Application.DTOs.Responses.Profile;
using GitCosmos.Application.Interfaces.Git;
using GitCosmos.Domain.Entities;
using GitCosmos.Domain.Interfaces.Repositories;
namespace GitCosmos.Application.UseCases.Profiles;

public sealed class GitHubLoginUseCase(IGitAccountRepository accounts, IGitSecretStore secrets, IGitAccountTokens tokens, IGitHubOAuthClient oauth, GitHubLoginSessions sessions, TimeProvider clock)
{
    public async Task<CustomResponse<GitHubLoginResponse>> BeginAsync(GitHubLoginRequest request, CancellationToken ct)
    {
        if (request.AccountId < 0 || string.IsNullOrWhiteSpace(request.Name) || request.Name.Length > 100 || request.Name.Any(char.IsControl)) throw new ValidationAppException(LocalizedText.Get("oauth.invalid"));
        var account = request.AccountId > 0 ? await Existing(request.AccountId, request.Revision, ct) : null;
        var code = await oauth.BeginAsync(ct); ct.ThrowIfCancellationRequested();
        var session = sessions.Add(code, request.Name.Trim(), request.AccountId, request.Revision, account?.Username ?? "");
        return CustomResponse<GitHubLoginResponse>.Ok(new(session.Id, session.UserCode, "https://github.com/login/device", session.ExpiresAt, session.Interval));
    }
    public async Task<CustomResponse<GitHubLoginStatus>> PollAsync(Guid id, CancellationToken ct)
    {
        var session = sessions.Find(id); await session.Gate.WaitAsync(ct);
        try
        {
            using var linked = CancellationTokenSource.CreateLinkedTokenSource(ct, session.Cancel.Token); var signal = linked.Token; signal.ThrowIfCancellationRequested();
            if (session.Account != null) return CustomResponse<GitHubLoginStatus>.Ok(new("completed", session.Interval, session.Account));
            if (clock.GetUtcNow() >= session.ExpiresAt) throw new ValidationAppException(LocalizedText.Get("oauth.expired"));
            if (session.Token == null)
            {
                if (clock.GetUtcNow() < session.NextPoll) return Pending(session);
                session.NextPoll = clock.GetUtcNow().AddSeconds(session.Interval);
                var result = await oauth.PollAsync(session.DeviceCode, signal);
                if (result.State is "authorization_pending" or "slow_down")
                {
                    if (result.State == "slow_down") session.Interval = Math.Min(session.Interval + 5, 300);
                    session.NextPoll = clock.GetUtcNow().AddSeconds(session.Interval); return Pending(session);
                }
                if (result.Token == null) throw new OperationFailedAppException(LocalizedText.Get("oauth.failed"));
                session.Authorize(result.Token);
            }
            var token = session.Token!;
            var identity = await oauth.IdentifyAsync(token.AccessToken, signal);
            await sessions.SaveGate.WaitAsync(signal);
            try
            {
                if (clock.GetUtcNow() >= session.ExpiresAt) throw new ValidationAppException(LocalizedText.Get("oauth.expired"));
                var account = session.AccountId > 0 ? await Existing(session.AccountId, session.Revision, signal) : new GitAccount();
                if (session.AccountId > 0 && !identity.Login.Equals(session.Username, StringComparison.OrdinalIgnoreCase)) throw new AuthenticationFailedAppException(LocalizedText.Get("oauth.mismatch"));
                if (session.AccountId == 0 && (await accounts.GetAllAsync(signal)).Any(x => x.Provider == "github" && x.ServerUrl == "https://github.com" && x.Username.Equals(identity.Login, StringComparison.OrdinalIgnoreCase))) throw new ConflictAppException(LocalizedText.Get("oauth.duplicate"));
                signal.ThrowIfCancellationRequested();
                var oldKey = account.SecretKey; account.SecretKey = Guid.NewGuid().ToString("N"); account.Name = session.Name; account.Provider = "github"; account.ServerUrl = "https://github.com"; account.Username = identity.Login; account.Revision = Guid.NewGuid().ToString("N"); account.RefreshUpdatedAt();
                secrets.Write(account.SecretKey, new GitHubStoredCredential(token, identity.Id, identity.Login).Encode());
                try { await accounts.SaveAsync(account, signal); } catch { await tokens.DeleteAsync(account.SecretKey, CancellationToken.None); throw; }
                // Finalize the receipt before cleanup, so a lost response cannot repeat login/save.
                session.Complete(new(account.Id, account.Name, account.Provider, account.ServerUrl, account.Username, account.Revision, true));
                await tokens.DeleteAsync(oldKey, CancellationToken.None);
                return CustomResponse<GitHubLoginStatus>.Ok(new("completed", session.Interval, session.Account));
            }
            finally { sessions.SaveGate.Release(); }
        }
        finally { session.Gate.Release(); }
    }
    public CustomResponse<bool> Cancel(Guid id) { sessions.Cancel(id); return CustomResponse<bool>.Ok(true); }
    private static CustomResponse<GitHubLoginStatus> Pending(GitHubLoginSessions.Session session) => CustomResponse<GitHubLoginStatus>.Ok(new("pending", session.Interval));
    private async Task<GitAccount> Existing(int id, string revision, CancellationToken ct)
    {
        var account = await accounts.FindAsync(id, ct) ?? throw new NotFoundAppException(LocalizedText.Get("account.missing"));
        if (account.Provider != "github" || account.ServerUrl != "https://github.com") throw new ValidationAppException(LocalizedText.Get("oauth.invalid"));
        if (account.Revision != revision) throw new ConflictAppException(LocalizedText.Get("profile.stale"));
        return account;
    }
}
