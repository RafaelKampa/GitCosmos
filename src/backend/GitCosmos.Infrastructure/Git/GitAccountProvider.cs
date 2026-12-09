using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.Common.Localization;
using GitCosmos.Application.DTOs.Responses.Profile;
using GitCosmos.Application.Interfaces.Git;
using GitCosmos.Domain.Entities;
namespace GitCosmos.Infrastructure.Git;

public sealed class GitAccountProvider(HttpClient? client = null) : IGitAccountProvider
{
    // Redirects must never forward an authorization header to an unexpected server.
    private static readonly HttpClient Client = new(new HttpClientHandler { AllowAutoRedirect = false }) { Timeout = TimeSpan.FromSeconds(30), MaxResponseContentBufferSize = 2_000_000 };
    public async Task ValidateAsync(GitAccount account, string token, CancellationToken ct)
    {
        var path = account.Provider switch
        {
            "github" or "github-enterprise" => "user",
            "gitlab" or "gitlab-server" => "user",
            "gitea" => "user",
            "azure" => "_apis/connectionData?connectOptions=1&lastChangeId=-1&lastChangeId64=-1",
            "bitbucket" => "user",
            "bitbucket-server" => "profile/recent/repos?limit=1",
            _ => throw Invalid()
        };
        using var json = await Get(account, token, path, ct);
        var field = account.Provider is "github" or "github-enterprise" or "gitea" ? "login" : account.Provider is "gitlab" or "gitlab-server" ? "username" : "";
        if (field.Length > 0 && !Read(json.RootElement, field).Equals(account.Username, StringComparison.OrdinalIgnoreCase)) throw Denied();
        if (account.Provider == "azure" && (!json.RootElement.TryGetProperty("authenticatedUser", out var user) || !user.TryGetProperty("id", out var id) || id.GetString() is null or "00000000-0000-0000-0000-000000000000")) throw Denied();
    }
    public async Task<GitHostedRepositoryPage> GetRepositoriesAsync(GitAccount account, string token, int page, CancellationToken ct)
    {
        var workspace = new Uri(account.ServerUrl).AbsolutePath.Trim('/');
        if (account.Provider == "bitbucket" && workspace.Length == 0) throw new ValidationAppException(LocalizedText.Get("account.workspace"));
        var path = account.Provider switch
        {
            "github" or "github-enterprise" => $"user/repos?per_page=50&page={page}&sort=full_name&affiliation=owner,collaborator,organization_member",
            "gitlab" or "gitlab-server" => $"projects?membership=true&per_page=50&page={page}&order_by=id&sort=asc",
            "gitea" => $"user/repos?limit=50&page={page}",
            "azure" => "_apis/git/repositories?api-version=7.1",
            "bitbucket" => $"repositories/{Uri.EscapeDataString(workspace)}?role=member&pagelen=50&page={page}",
            "bitbucket-server" => $"repos?permission=REPO_READ&limit=50&start={(page - 1) * 50}",
            _ => throw Invalid()
        };
        using var json = await Get(account, token, path, ct);
        var root = json.RootElement;
        var array = root.ValueKind == JsonValueKind.Array ? root : root.TryGetProperty(account.Provider == "azure" ? "value" : "values", out var values) ? values : throw Invalid();
        var all = array.EnumerateArray();
        // Azure's endpoint returns one collection; paginate locally without claiming a server continuation.
        var items = (account.Provider == "azure" ? all.Skip((page - 1) * 50).Take(50) : all.AsEnumerable()).Select(item => Map(account, item)).Where(item => SafeClone(account, item.CloneUrl)).ToArray();
        var more = account.Provider == "azure" ? array.GetArrayLength() > page * 50 : account.Provider == "bitbucket" ? root.TryGetProperty("next", out _) : account.Provider == "bitbucket-server" ? root.TryGetProperty("isLastPage", out var last) && !last.GetBoolean() : array.GetArrayLength() == 50;
        return new(items, page, more);
    }
    private static GitHostedRepository Map(GitAccount account, JsonElement item)
    {
        if (account.Provider is "github" or "github-enterprise" or "gitea") return new(Read(item, "full_name"), Read(item, "clone_url"), Read(item, "html_url"));
        if (account.Provider is "gitlab" or "gitlab-server") return new(Read(item, "path_with_namespace"), Read(item, "http_url_to_repo"), Read(item, "web_url"));
        if (account.Provider == "azure") return new(Read(item, "name"), Read(item, "remoteUrl"), Read(item, "webUrl"));
        var links = item.GetProperty("links");
        var clone = links.GetProperty("clone").EnumerateArray().FirstOrDefault(x => Read(x, "name") is "https" or "http");
        return new(Read(item, account.Provider == "bitbucket" ? "full_name" : "name"), clone.ValueKind == JsonValueKind.Object ? Read(clone, "href") : "", "");
    }
    private static bool SafeClone(GitAccount account, string address)
    {
        if (!Uri.TryCreate(address, UriKind.Absolute, out var uri) || uri.Scheme != "https" || uri.UserInfo.Contains(':')) return false;
        return uri.Host.Equals(new Uri(account.ServerUrl).Host, StringComparison.OrdinalIgnoreCase);
    }
    private async Task<JsonDocument> Get(GitAccount account, string token, string path, CancellationToken ct)
    {
        var basis = account.Provider switch { "github" => "https://api.github.com/", "github-enterprise" => account.ServerUrl + "/api/v3/", "gitlab" or "gitlab-server" => account.ServerUrl + "/api/v4/", "gitea" => account.ServerUrl + "/api/v1/", "bitbucket" => "https://api.bitbucket.org/2.0/", "bitbucket-server" => account.ServerUrl + "/rest/api/latest/", _ => account.ServerUrl + "/" };
        using var request = new HttpRequestMessage(HttpMethod.Get, new Uri(new Uri(basis), path));
        request.Headers.UserAgent.ParseAdd("GitCosmos/0.1"); request.Headers.Accept.ParseAdd("application/json");
        if (account.Provider is "gitlab" or "gitlab-server") request.Headers.Add("PRIVATE-TOKEN", token);
        else if (account.Provider is "github" or "github-enterprise" or "gitea" or "bitbucket-server") request.Headers.Authorization = new("Bearer", token);
        else request.Headers.Authorization = new("Basic", Convert.ToBase64String(Encoding.UTF8.GetBytes(account.Username + ":" + token)));
        try
        {
            using var response = await (client ?? Client).SendAsync(request, ct);
            if (response.StatusCode is System.Net.HttpStatusCode.Unauthorized or System.Net.HttpStatusCode.Forbidden) throw Denied();
            if (!response.IsSuccessStatusCode) throw new OperationFailedAppException(LocalizedText.Get("account.connection"));
            return JsonDocument.Parse(await response.Content.ReadAsStringAsync(ct));
        }
        catch (OperationCanceledException) when (!ct.IsCancellationRequested) { throw new OperationFailedAppException(LocalizedText.Get("account.connection")); }
        catch (HttpRequestException) { throw new OperationFailedAppException(LocalizedText.Get("account.connection")); }
        catch (JsonException) { throw new OperationFailedAppException(LocalizedText.Get("account.connection")); }
    }
    private static string Read(JsonElement item, string name) => item.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.String ? value.GetString() ?? "" : "";
    private static AuthenticationFailedAppException Denied() => new(LocalizedText.Get("account.denied"));
    private static ValidationAppException Invalid() => new(LocalizedText.Get("account.invalid"));
}
