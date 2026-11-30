using System.Diagnostics;
using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.Common.Profiles;
using GitCosmos.Application.DTOs.Requests.Repository;
using GitCosmos.Infrastructure.Git;
namespace GitCosmos.Application.Tests;

public class GitProfileExecutionTests
{
    private static GitExecutionProfile Profile(int id = 1, string auth = "system", string key = "") => new(id, "Profile " + id, "Author " + id, id + "@example.invalid", auth, "example.com", "account", key, "fingerprint-" + id);
    [Fact]
    public async Task ContextIsNestedAndIsolatedAcrossConcurrentAsyncOperations()
    {
        Assert.Null(GitProfileExecution.Current); using (var outer = GitProfileExecution.Enter(Profile()))
        {
            Assert.Equal(1, GitProfileExecution.Current!.Id); using (GitProfileExecution.Enter(Profile(2))) Assert.Equal(2, GitProfileExecution.Current!.Id); Assert.Equal(1, GitProfileExecution.Current!.Id);
            var results = await Task.WhenAll(Enumerable.Range(3, 8).Select(async id => { using var scope = GitProfileExecution.Enter(Profile(id)); await Task.Yield(); return GitProfileExecution.Current!.Id; })); Assert.Equal(Enumerable.Range(3, 8).Select(id => (int?)id), results); Assert.Equal(1, GitProfileExecution.Current!.Id);
        }
        Assert.Null(GitProfileExecution.Current); Assert.Equal("", GitProfileExecution.Fingerprint);
    }
    [Fact]
    public void ExistingMachineConfigurationIsUntouchedUnlessExplicitlySelected()
    {
        var info = new ProcessStartInfo(); GitProfileProcess.Configure(info); Assert.Empty(info.ArgumentList); using (GitProfileExecution.Enter(new(null, "machine", "", "", "system", "", "", "", ""))) { GitProfileProcess.Configure(info); Assert.Empty(info.ArgumentList); }
        using (GitProfileExecution.Enter(new(null, "machine", "Global", "global@example.invalid", "system", "", "", "", "global", true))) { GitProfileProcess.Configure(info); Assert.Contains("user.name=Global", info.ArgumentList); }
    }
    [Fact]
    public void AppliesIdentityPerProcessWithoutOverridingTheOriginalAuthorOfReplayedCommits()
    {
        var info = new ProcessStartInfo(); info.Environment["GIT_AUTHOR_NAME"] = "inherited"; using var scope = GitProfileExecution.Enter(Profile()); GitProfileProcess.Configure(info); Assert.Contains("user.name=Author 1", info.ArgumentList); Assert.Contains("user.email=1@example.invalid", info.ArgumentList); Assert.False(info.Environment.ContainsKey("GIT_AUTHOR_NAME")); Assert.Equal("Author 1", info.Environment["GIT_COMMITTER_NAME"]);
    }
    [Fact]
    public void HttpsUsesTheChosenAccountEvenWhenTheRemoteUrlContainsAnotherUsername()
    {
        var info = new ProcessStartInfo(); using var scope = GitProfileExecution.Enter(Profile(auth: "https") with { RemoteUrls = new[] { "https://old@example.com/team/repo.git", "ssh://git@example.com/repo", "https://elsewhere.invalid/repo" } });
        GitProfileProcess.Configure(info, new[] { "clone", "https://example.com/other.git" }); Assert.Contains("credential.https://example.com.username=account", info.ArgumentList); Assert.Contains("url.https://account@example.com/team/repo.git.insteadOf=https://old@example.com/team/repo.git", info.ArgumentList); Assert.Contains("url.https://account@example.com/other.git.insteadOf=https://example.com/other.git", info.ArgumentList); Assert.DoesNotContain(info.ArgumentList, arg => arg.Contains("elsewhere"));
    }
    [Fact]
    public void DoesNotExposePasswordsFromLegacyRemoteUrlsInProcessArguments()
    {
        var info = new ProcessStartInfo(); using var scope = GitProfileExecution.Enter(Profile(auth: "https")); Assert.Throws<ValidationAppException>(() => GitProfileProcess.Configure(info, new[] { "https://old:secret@example.com/repo" })); Assert.DoesNotContain(info.ArgumentList, arg => arg.Contains("secret"));
    }
    [Fact]
    public void SshUsesOnlyTheConfiguredExistingKeyAndQuotesItsPath()
    {
        var file = Path.Combine(Path.GetTempPath(), "gitcosmos-key-" + Guid.NewGuid() + " ' key"); File.WriteAllText(file, "fixture"); try { var info = new ProcessStartInfo(); using (var scope = GitProfileExecution.Enter(Profile(auth: "ssh", key: file))) { GitProfileProcess.Configure(info); Assert.Contains("IdentitiesOnly=yes", info.Environment["GIT_SSH_COMMAND"]); Assert.Contains("'\\''", info.Environment["GIT_SSH_COMMAND"]); Assert.Equal("ssh", info.Environment["GIT_SSH_VARIANT"]); } File.Delete(file); using (GitProfileExecution.Enter(Profile(auth: "ssh", key: file))) Assert.Throws<ValidationAppException>(() => GitProfileProcess.Configure(new())); } finally { if (File.Exists(file)) File.Delete(file); }
    }
    [Fact]
    public async Task RealCommitsUseTheScopedIdentityAndLeaveRepositoryConfigUnchanged()
    {
        await using var f = await GitTestDirectory.CreateAsync(); var root = f.RepositoryPath; await f.RunAsync(root, "config", "user.name", "Permanent"); await f.RunAsync(root, "config", "user.email", "permanent@example.invalid"); await f.RunAsync(root, "config", "commit.gpgSign", "false"); await f.RunAsync(root, "config", "core.hooksPath", Path.Combine(f.Root, "no-hooks"));
        await File.WriteAllTextAsync(Path.Combine(root, "file.txt"), "first"); await f.RunAsync(root, "add", "--all"); var runner = new GitMutationRunner(); using (GitProfileExecution.Enter(Profile())) Assert.Equal(0, (await runner.RunAsync(root, new[] { "commit", "-m", "Profile one" })).ExitCode);
        Assert.StartsWith("Author 1|1@example.invalid", (await f.RunAsync(root, "show", "-s", "--format=%an|%ae", "HEAD")).Trim()); Assert.Equal("Permanent", (await f.RunAsync(root, "config", "--local", "user.name")).Trim());
    }
    [Theory]
    [InlineData("", true)]
    [InlineData("machine", true)]
    [InlineData("12", true)]
    [InlineData("-1", false)]
    [InlineData("secret", false)]
    [InlineData(null, false)]
    public void ValidatesAlternativeProfileIdentifiers(string? id, bool expected) => Assert.Equal(expected, GitProfileExecution.ValidAlternative(id));
    [Fact]
    public void AuthenticationErrorsHaveASpecificCodeWithoutRawDiagnostics()
    {
        var error = GitFailure.From(new(128, "", false) { Error = "Authentication failed for https://user:secret@example.com" }); Assert.Equal(403, error.StatusCode); Assert.Equal("git_authentication", error.ErrorCode); Assert.DoesNotContain("secret", error.Message);
    }
}
