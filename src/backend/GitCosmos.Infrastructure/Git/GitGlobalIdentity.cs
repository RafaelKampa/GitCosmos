using GitCosmos.Application.Interfaces.Git;
namespace GitCosmos.Infrastructure.Git;

public class GitGlobalIdentity(IBoundedGitProcessRunner runner) : IGitGlobalIdentity
{
    public async Task<IReadOnlyList<string>> ReadRemoteUrlsAsync(string path, CancellationToken ct)
    {
        var output = await runner.RunLimitedAsync(path, ["config", "--local", "--null", "--get-regexp", "^remote\\..*\\.(url|pushurl)$"], 100_000, ct);
        if (output.Truncated || output.ExitCode is not (0 or 1)) throw GitFailure.From(output);
        return output.Output.Split('\0', StringSplitOptions.RemoveEmptyEntries).Select(value => value[(value.IndexOf('\n') + 1)..]).ToArray();
    }
    public async Task<(string Name, string Email)> ReadAsync(CancellationToken ct)
    {
        var root = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
        var name = await runner.RunLimitedAsync(root, ["config", "--global", "--get", "user.name"], 2000, ct);
        var email = await runner.RunLimitedAsync(root, ["config", "--global", "--get", "user.email"], 2000, ct);
        return (name.ExitCode == 0 && !name.Truncated ? name.Output.Trim() : "", email.ExitCode == 0 && !email.Truncated ? email.Output.Trim() : "");
    }
}
