using GitCosmos.Application.Common;
using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.Common.Localization;
using GitCosmos.Application.DTOs.Requests.Profile;
using GitCosmos.Application.DTOs.Responses.Profile;
using GitCosmos.Application.Interfaces.Git;
using GitCosmos.Domain.Entities;
using GitCosmos.Domain.Interfaces.Repositories;
namespace GitCosmos.Application.UseCases.Profiles;

public class GitAccountUseCase(IGitAccountRepository accounts, IGitSecretStore secrets, IGitAccountProvider provider, IGitAccountTokens? tokens = null)
{
    private GitAccountResponse Response(GitAccount account) => new(account.Id, account.Name, account.Provider, account.ServerUrl, account.Username, account.Revision, secrets.Read(account.SecretKey) is { Length: > 0 });
    public async Task<CustomResponse<IReadOnlyList<GitAccountResponse>>> GetAllAsync(CancellationToken ct) => CustomResponse<IReadOnlyList<GitAccountResponse>>.Ok((await accounts.GetAllAsync(ct)).Select(Response).ToArray());
    public async Task<CustomResponse<GitAccountResponse>> SaveAsync(SaveGitAccountRequest request, CancellationToken ct)
    {
        if (request.Id < 0 || !Text(request.Name, 100) || !Text(request.Username, 200) || request.Username.Contains(':') || request.Provider is not ("github" or "github-enterprise" or "azure" or "gitlab" or "gitlab-server" or "gitea" or "bitbucket" or "bitbucket-server") || !Uri.TryCreate(request.ServerUrl, UriKind.Absolute, out var server) || server.Scheme != "https" || server.UserInfo.Length != 0 || server.Query.Length != 0 || server.Fragment.Length != 0 || server.Port != 443) throw Invalid();
        if (request.Provider == "github" && (server.Host != "github.com" || server.AbsolutePath != "/") || request.Provider == "bitbucket" && (server.Host != "bitbucket.org" || server.AbsolutePath.Trim('/').Split('/').Length > 1) || request.Provider == "gitlab" && (server.Host != "gitlab.com" || server.AbsolutePath != "/")) throw Invalid();
        if (request.Provider == "azure" && (server.Host != "dev.azure.com" || server.AbsolutePath.Trim('/').Split('/').Length != 1 || server.AbsolutePath.Trim('/').Length == 0)) throw Invalid();
        var account = request.Id == 0 ? new GitAccount() : await Find(request.Id, ct);
        if (request.Id > 0 && request.Revision != account.Revision) throw new ConflictAppException(LocalizedText.Get("profile.stale"));
        var token = request.Token.Length > 0 ? request.Token : tokens != null ? await tokens.ReadAsync(account, ct) : secrets.Read(account.SecretKey);
        if (string.IsNullOrWhiteSpace(token) || token.Length > 1200 || token.Any(char.IsControl)) throw Invalid();
        // Never test a saved token against a different server or user without an explicit replacement.
        var normalized = server.AbsoluteUri.TrimEnd('/');
        if (request.Id > 0 && request.Token.Length == 0 && (account.ServerUrl != normalized || account.Provider != request.Provider || account.Username != request.Username.Trim())) throw Invalid();
        account.Name = request.Name.Trim(); account.Provider = request.Provider; account.ServerUrl = normalized; account.Username = request.Username.Trim();
        await provider.ValidateAsync(account, token, ct);
        var oldKey = account.SecretKey; account.SecretKey = Guid.NewGuid().ToString("N");
        secrets.Write(account.SecretKey, request.Token.Length > 0 ? token : secrets.Read(oldKey)!);
        try { account.Revision = Guid.NewGuid().ToString("N"); account.RefreshUpdatedAt(); await accounts.SaveAsync(account, ct); }
        catch { secrets.Delete(account.SecretKey); throw; }
        await DeleteSecret(oldKey);
        return CustomResponse<GitAccountResponse>.Ok(Response(account));
    }
    public async Task<CustomResponse<bool>> DisconnectAsync(int id, string revision, CancellationToken ct)
    {
        var account = await Find(id, ct);
        if (revision != account.Revision) throw new ConflictAppException(LocalizedText.Get("profile.stale"));
        // Keep metadata/profile references so an explicit account never becomes an implicit global account.
        await DeleteSecret(account.SecretKey); account.Revision = Guid.NewGuid().ToString("N"); account.RefreshUpdatedAt(); await accounts.SaveAsync(account, ct);
        return CustomResponse<bool>.Ok(true);
    }
    public async Task<CustomResponse<bool>> TestAsync(int id, CancellationToken ct)
    {
        var account = await Find(id, ct); await provider.ValidateAsync(account, await Secret(account, ct), ct); return CustomResponse<bool>.Ok(true);
    }
    public async Task<CustomResponse<bool>> DeleteAsync(int id, string revision, CancellationToken ct)
    {
        var account = await Find(id, ct);
        if (revision != account.Revision) throw new ConflictAppException(LocalizedText.Get("profile.stale"));
        await accounts.DeleteAsync(account, ct); await DeleteSecret(account.SecretKey);
        return CustomResponse<bool>.Ok(true);
    }
    public async Task<CustomResponse<GitHostedRepositoryPage>> GetRepositoriesAsync(int id, int page, CancellationToken ct)
    {
        if (page < 1 || page > 10000) throw Invalid();
        var account = await Find(id, ct); return CustomResponse<GitHostedRepositoryPage>.Ok(await provider.GetRepositoriesAsync(account, await Secret(account, ct), page, ct));
    }
    private async Task<string> Secret(GitAccount account, CancellationToken ct) => (tokens != null ? await tokens.ReadAsync(account, ct) : secrets.Read(account.SecretKey)) ?? throw new AuthenticationFailedAppException(LocalizedText.Get("account.disconnected"));
    private async Task DeleteSecret(string key) { if (tokens != null) await tokens.DeleteAsync(key, CancellationToken.None); else secrets.Delete(key); }
    private async Task<GitAccount> Find(int id, CancellationToken ct) => await accounts.FindAsync(id, ct) ?? throw new NotFoundAppException(LocalizedText.Get("account.missing"));
    private static bool Text(string? value, int length) => !string.IsNullOrWhiteSpace(value) && value.Length <= length && !value.Any(char.IsControl);
    private static ValidationAppException Invalid() => new(LocalizedText.Get("account.invalid"));
}
