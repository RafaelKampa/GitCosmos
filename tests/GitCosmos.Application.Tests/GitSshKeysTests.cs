using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Infrastructure.Git;
namespace GitCosmos.Application.Tests;

public class GitSshKeysTests
{
    [Fact]
    public async Task GeneratesWithoutReplacingKeysAndListsOnlyBoundedPublicFilesWithPrivateCounterparts()
    {
        var root = Path.Combine(Path.GetTempPath(), "gitcosmos-ssh-fixture-" + Guid.NewGuid().ToString("N")); Directory.CreateDirectory(root);
        try
        {
            var manager = new GitSshKeys(root, async (tool, arguments, ct) =>
            {
                if (tool == "ssh-add") return 1;
                var path = arguments[Array.IndexOf(arguments, "-f") + 1];
                await File.WriteAllTextAsync(path, "private-fixture", ct); await File.WriteAllTextAsync(path + ".pub", "ssh-ed25519 public-fixture", ct); return 0;
            });
            Assert.Empty(await manager.ListAsync(default)); var key = await manager.GenerateAsync("work", "comment", default);
            Assert.Contains("public-fixture", key.PublicKey); Assert.DoesNotContain("private-fixture", key.PublicKey);
            Assert.Single(await manager.ListAsync(default)); await Assert.ThrowsAsync<ConflictAppException>(() => manager.GenerateAsync("work", "comment", default));
            var folder = Path.Combine(root, ".ssh"); await File.WriteAllTextAsync(Path.Combine(folder, "orphan.pub"), "ssh-ed25519 public");
            await File.WriteAllTextAsync(Path.Combine(folder, "not-key"), "private"); await File.WriteAllTextAsync(Path.Combine(folder, "not-key.pub"), "not a public key");
            await File.WriteAllTextAsync(Path.Combine(folder, "large"), "private"); await File.WriteAllTextAsync(Path.Combine(folder, "large.pub"), new string('x', 17000));
            Assert.Single(await manager.ListAsync(default)); Assert.True(await manager.AgentAvailableAsync(default));
        }
        finally { Directory.Delete(root, true); }
    }
    [Fact]
    public async Task FailedGenerationDoesNotInstallAnyKeyAndCleansItsOwnedTemporaryFolder()
    {
        var root = Path.Combine(Path.GetTempPath(), "gitcosmos-ssh-fixture-" + Guid.NewGuid().ToString("N")); Directory.CreateDirectory(root);
        try
        {
            var manager = new GitSshKeys(root, (_, _, _) => Task.FromResult(2));
            await Assert.ThrowsAsync<OperationFailedAppException>(() => manager.GenerateAsync("work", "comment", default));
            Assert.Empty(Directory.GetFileSystemEntries(Path.Combine(root, ".ssh"))); Assert.False(await manager.AgentAvailableAsync(default));
            using var canceled = new CancellationTokenSource(); canceled.Cancel();
            await File.WriteAllTextAsync(Path.Combine(root, ".ssh", "key.pub"), "ssh-ed25519 public");
            await Assert.ThrowsAnyAsync<OperationCanceledException>(() => manager.ListAsync(canceled.Token));
        }
        finally { Directory.Delete(root, true); }
    }
}
