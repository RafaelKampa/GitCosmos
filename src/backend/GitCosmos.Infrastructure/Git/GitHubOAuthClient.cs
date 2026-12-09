using System.Net;
using System.Net.Http.Headers;
using System.Text.Json;
using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.Common.Localization;
using GitCosmos.Application.Interfaces.Git;
namespace GitCosmos.Infrastructure.Git;

public sealed class GitHubOAuthClient(HttpClient? client = null, TimeProvider? clock = null) : IGitHubOAuthClient
{
    public const string ClientId = "Ov23lid3LVYBgSPzs8gi"; // Public application identifier, never a client secret.
    private static readonly HttpClient Client = new(new HttpClientHandler { AllowAutoRedirect = false }) { Timeout = TimeSpan.FromSeconds(30), MaxResponseContentBufferSize = 32_768 };
    private TimeProvider Clock => clock ?? TimeProvider.System;
    public async Task<GitHubDeviceCode> BeginAsync(CancellationToken ct)
    {
        using var json = await Send("https://github.com/login/device/code", new() { ["client_id"] = ClientId, ["scope"] = "repo read:user offline_access" }, null, ct);
        var root = json.RootElement;
        CheckError(root);
        var device = Text(root, "device_code"); var user = Text(root, "user_code");
        var expires = Seconds(root, "expires_in"); var interval = Seconds(root, "interval");
        if (device.Length is < 1 or > 256 || user.Length is < 1 or > 32 || expires is < 1 or > 1800 || interval is < 1 or > 60 || Text(root, "verification_uri") != "https://github.com/login/device") throw Failed();
        return new(device, user, expires, interval);
    }
    public async Task<GitHubOAuthResult> PollAsync(string deviceCode, CancellationToken ct)
    {
        using var json = await Send("https://github.com/login/oauth/access_token", new() { ["client_id"] = ClientId, ["device_code"] = deviceCode, ["grant_type"] = "urn:ietf:params:oauth:grant-type:device_code" }, null, ct);
        var error = Text(json.RootElement, "error");
        if (error is "authorization_pending" or "slow_down") return new(error);
        return new("completed", Token(json.RootElement));
    }
    public async Task<GitHubOAuthToken> RefreshAsync(string refreshToken, CancellationToken ct)
    {
        using var json = await Send("https://github.com/login/oauth/access_token", new() { ["client_id"] = ClientId, ["grant_type"] = "refresh_token", ["refresh_token"] = refreshToken }, null, ct);
        return Token(json.RootElement);
    }
    public async Task<GitHubIdentity> IdentifyAsync(string accessToken, CancellationToken ct)
    {
        using var json = await Send("https://api.github.com/user", null, accessToken, ct); var root = json.RootElement;
        if (!root.TryGetProperty("id", out var id) || id.ValueKind != JsonValueKind.Number || !id.TryGetInt64(out var number) || number <= 0 || Text(root, "login") is not { Length: > 0 and <= 100 } login || login.Any(x => !char.IsAsciiLetterOrDigit(x) && x != '-')) throw Failed();
        return new(number.ToString(System.Globalization.CultureInfo.InvariantCulture), login);
    }
    private GitHubOAuthToken Token(JsonElement root)
    {
        CheckError(root);
        var access = Text(root, "access_token"); var refresh = Text(root, "refresh_token");
        if (!Safe(access) || refresh.Length > 0 && !Safe(refresh) || !Text(root, "token_type").Equals("bearer", StringComparison.OrdinalIgnoreCase)) throw Failed();
        return new(access, refresh, Expiry(root, "expires_in"), Expiry(root, "refresh_token_expires_in"));
    }
    private DateTimeOffset? Expiry(JsonElement root, string key) => !root.TryGetProperty(key, out _) ? null : Seconds(root, key) is > 0 and var seconds ? Clock.GetUtcNow().AddSeconds(seconds) : throw Failed();
    private static void CheckError(JsonElement root)
    {
        var error = Text(root, "error");
        if (error.Length > 0) throw new AuthenticationFailedAppException(LocalizedText.Get(error == "access_denied" ? "oauth.denied" : error == "expired_token" ? "oauth.expired" : error == "device_flow_disabled" ? "oauth.disabled" : "oauth.reconnect"));
    }
    private async Task<JsonDocument> Send(string url, Dictionary<string, string>? form, string? token, CancellationToken ct)
    {
        using var request = new HttpRequestMessage(form == null ? HttpMethod.Get : HttpMethod.Post, url);
        request.Headers.UserAgent.ParseAdd("GitCosmos/0.1"); request.Headers.Accept.ParseAdd("application/json");
        if (form != null) request.Content = new FormUrlEncodedContent(form);
        if (token != null) request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        try
        {
            using var response = await (client ?? Client).SendAsync(request, ct);
            if (response.StatusCode is HttpStatusCode.Unauthorized or HttpStatusCode.Forbidden) throw new AuthenticationFailedAppException(LocalizedText.Get("oauth.reconnect"));
            if (!response.IsSuccessStatusCode && response.StatusCode is not (HttpStatusCode.BadRequest or HttpStatusCode.UnprocessableEntity)) throw Failed();
            var body = await response.Content.ReadAsStringAsync(ct); if (body.Length > 32_768) throw Failed();
            var json = JsonDocument.Parse(body);
            if (json.RootElement.ValueKind == JsonValueKind.Object && (response.IsSuccessStatusCode || Text(json.RootElement, "error").Length > 0)) return json;
            json.Dispose(); throw Failed();
        }
        catch (HttpRequestException) { throw Failed(); }
        catch (JsonException) { throw Failed(); }
        catch (OperationCanceledException) when (!ct.IsCancellationRequested) { throw Failed(); }
    }
    private static bool Safe(string value) => value.Length is > 0 and <= 256 && value.All(x => char.IsAsciiLetterOrDigit(x) || x is '_' or '-');
    private static string Text(JsonElement root, string key) => root.TryGetProperty(key, out var value) && value.ValueKind == JsonValueKind.String ? value.GetString() ?? "" : "";
    private static int Seconds(JsonElement root, string key) => root.TryGetProperty(key, out var value) && value.ValueKind == JsonValueKind.Number && value.TryGetInt32(out var seconds) && seconds is > 0 and <= 31_536_000 ? seconds : 0;
    private static OperationFailedAppException Failed() => new(LocalizedText.Get("oauth.failed"));
}
