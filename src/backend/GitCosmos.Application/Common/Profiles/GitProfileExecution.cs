using System.Threading;
namespace GitCosmos.Application.Common.Profiles;

public record GitExecutionProfile(int? Id, string Name, string AuthorName, string AuthorEmail, string Authentication, string Host, string Username, string SshKeyPath, string Fingerprint, bool ForceGlobal = false, IReadOnlyList<string>? RemoteUrls = null)
{
    public int? GitAccountId { get; init; }
    public string AccountName { get; init; } = "";
    [System.Text.Json.Serialization.JsonIgnore]
    public GitAccountCredential? Credential { get; init; }
}
public sealed class GitAccountCredential(string serverUrl, string username, string secret)
{
    public string ServerUrl { get; } = serverUrl;
    public string Username { get; } = username;
    [System.Text.Json.Serialization.JsonIgnore] public string Secret { get; } = secret;
    public override string ToString() => "[protected account credential]";
}
public static class GitProfileExecution
{
    private static readonly AsyncLocal<GitExecutionProfile?> Slot = new();
    public static bool ValidAlternative(string? value) => value is not null && (value == "" || value == "machine" || int.TryParse(value, out var id) && id > 0);
    public static GitExecutionProfile? Current => Slot.Value;
    public static string Fingerprint => Current?.Fingerprint ?? "";
    public static IDisposable Enter(GitExecutionProfile profile) { var old = Slot.Value; Slot.Value = profile; return new Scope(old); }
    private sealed class Scope(GitExecutionProfile? old) : IDisposable { public void Dispose() => Slot.Value = old; }
}
