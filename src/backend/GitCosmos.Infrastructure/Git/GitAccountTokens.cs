using System.Text.Json;
using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.Common.Localization;
using GitCosmos.Application.Common.Profiles;
using GitCosmos.Application.Interfaces.Git;
using GitCosmos.Domain.Entities;
namespace GitCosmos.Infrastructure.Git;

public sealed class GitAccountTokens(IGitSecretStore secrets, IGitHubOAuthClient oauth, TimeProvider clock) : IGitAccountTokens
{
    private readonly SemaphoreSlim[] gates = Enumerable.Range(0, 64).Select(_ => new SemaphoreSlim(1, 1)).ToArray();
    private SemaphoreSlim Gate(string key) => gates[(uint)StringComparer.Ordinal.GetHashCode(key) % (uint)gates.Length];
    public async Task<string?> ReadAsync(GitAccount account, CancellationToken ct)
    {
        var gate = Gate(account.SecretKey); await gate.WaitAsync(ct);
        try
        {
            var raw = secrets.Read(account.SecretKey);
            if (raw == null || !raw.StartsWith(GitHubStoredCredential.Prefix, StringComparison.Ordinal)) return raw;
            GitHubStoredCredential saved;
            try { saved = JsonSerializer.Deserialize<GitHubStoredCredential>(raw[GitHubStoredCredential.Prefix.Length..]) ?? throw Denied(); }
            catch (JsonException) { throw Denied(); }
            if (account.Provider != "github" || account.ServerUrl != "https://github.com" || !account.Username.Equals(saved.Login, StringComparison.OrdinalIgnoreCase) || saved.Token == null || string.IsNullOrWhiteSpace(saved.Token.AccessToken)) throw Denied();
            if (!saved.Token.ExpiresAt.HasValue || saved.Token.ExpiresAt > clock.GetUtcNow().AddMinutes(1)) return saved.Token.AccessToken;
            if (string.IsNullOrEmpty(saved.Token.RefreshToken) || saved.Token.RefreshExpiresAt <= clock.GetUtcNow()) throw Denied();
            var token = await oauth.RefreshAsync(saved.Token.RefreshToken, ct);
            var identity = await oauth.IdentifyAsync(token.AccessToken, ct);
            if (identity.Id != saved.SubjectId || !identity.Login.Equals(saved.Login, StringComparison.OrdinalIgnoreCase)) throw Denied();
            ct.ThrowIfCancellationRequested(); secrets.Write(account.SecretKey, (saved with { Token = token }).Encode());
            return token.AccessToken;
        }
        finally { gate.Release(); }
    }
    public async Task DeleteAsync(string key, CancellationToken ct)
    {
        var gate = Gate(key); await gate.WaitAsync(ct);
        try { secrets.Delete(key); } finally { gate.Release(); }
    }
    private static AuthenticationFailedAppException Denied() => new(LocalizedText.Get("oauth.reconnect"));
}
