namespace GitCosmos.Application.Tests;

public class GitTestDirectoryCleanupTests
{
    [Fact]
    public async Task CleanupAcceptsASqliteSidecarRemovedAfterEnumeration()
    {
        string root;
        await using (var fixture = new GitTestDirectory())
        {
            root = fixture.Root;
            var sidecar = Path.Combine(root, "CONCURRENT.DB-SHM.tmp");
            await File.WriteAllTextAsync(sidecar, "temporary SQLite sidecar");
            var enumerated = Assert.Single(Directory.EnumerateFiles(root));
            File.Delete(sidecar);

            // Deterministically reproduce the race without a timing-dependent task.
            GitTestDirectory.NormalizeAttributes(enumerated);
            Assert.False(File.Exists(sidecar));
            await File.WriteAllTextAsync(Path.Combine(root, "remaining.txt"), "cleanup must continue");
        }
        Assert.False(Directory.Exists(root));
    }

    [Fact]
    public async Task CleanupStillNormalizesAndDeletesExistingReadOnlyFilesInNestedDirectories()
    {
        string root;
        await using (var fixture = new GitTestDirectory())
        {
            root = fixture.Root;
            var nested = Directory.CreateDirectory(Path.Combine(root, "objects")).FullName;
            var file = Path.Combine(nested, "read-only-object");
            await File.WriteAllTextAsync(file, "fixture content");
            File.SetAttributes(file, FileAttributes.ReadOnly);
            GitTestDirectory.NormalizeAttributes(file);
            Assert.False(File.GetAttributes(file).HasFlag(FileAttributes.ReadOnly));
            Assert.Equal("fixture content", await File.ReadAllTextAsync(file));
            // Dispose must perform the normalization itself as well.
            File.SetAttributes(file, FileAttributes.ReadOnly);
        }
        Assert.False(Directory.Exists(root));
    }

    [Fact]
    public void AttributeNormalizationDoesNotHideInvalidPaths()
    {
        Assert.Throws<ArgumentException>(() => GitTestDirectory.NormalizeAttributes("\0"));
    }
}
