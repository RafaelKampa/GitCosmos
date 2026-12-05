using GitCosmos.Application.DTOs.Requests.Repository;
using GitCosmos.Infrastructure.Git;

namespace GitCosmos.Application.Tests;

public class InteractiveRebaseEditorTests
{
    private sealed class Repository : IDisposable
    {
        public string Root { get; } = Directory.CreateTempSubdirectory("gitcosmos-reword-regression-").FullName;
        public GitMutationRunner Writer { get; } = new();
        public async Task<string> Git(params string[] args)
        {
            var result = await Writer.RunAsync(Root, args);
            Assert.True(result.ExitCode == 0, result.Output); return result.Output.Trim();
        }
        public async Task<string> Commit(string name)
        {
            await File.WriteAllTextAsync(Path.Combine(Root, name + ".txt"), name + "\n");
            await Git("add", "--", name + ".txt"); await Git("commit", "-m", name);
            return await Git("rev-parse", "HEAD");
        }
        public async Task Initialize()
        {
            await Git("init", "--initial-branch=main"); await Git("config", "user.name", "Test Author");
            await Git("config", "user.email", "author@example.invalid"); await Git("config", "commit.gpgsign", "false");
            await Git("config", "core.autocrlf", "false"); await Git("config", "core.hooksPath", Path.Combine(Root, "no-hooks"));
        }
        public void Dispose()
        {
            foreach (var file in Directory.EnumerateFiles(Root, "*", SearchOption.AllDirectories))
                File.SetAttributes(file, FileAttributes.Normal);
            Directory.Delete(Root, true);
        }
    }

    [Fact]
    public void RemovesReadOnlyGitObjectsWhenDisposingTheTemporaryRepository()
    {
        string root;
        using (var repo = new Repository())
        {
            root = repo.Root;
            var objects = Directory.CreateDirectory(Path.Combine(root, ".git", "objects", "ab")).FullName;
            var gitObject = Path.Combine(objects, "readonly-object");
            File.WriteAllText(gitObject, "temporary Git object");
            File.SetAttributes(gitObject, FileAttributes.ReadOnly);
            Assert.True(File.GetAttributes(gitObject).HasFlag(FileAttributes.ReadOnly));
        }
        Assert.False(Directory.Exists(root));
    }

    [Theory]
    [InlineData("fixup")][InlineData("squash")]
    public async Task RewordsMultipleCommitsWithoutRebaseHeadAndLeavesCombinedMessagesToGit(string lastAction)
    {
        using var repo = new Repository(); await repo.Initialize(); var basis = await repo.Commit("base");
        var first = await repo.Commit("first"); var second = await repo.Commit("second"); var third = await repo.Commit("third");
        RebaseStep[] steps = [new(first, "reword", "Renamed first\n\nBody 'quoted' $literal"), new(second, "reword", "Renamed second"), new(third, lastAction)];
        await InteractiveRebase.ExecuteAsync(repo.Root, basis, steps, repo.Writer, default, gitDirectory: Path.Combine(repo.Root, ".git"));
        var messages = await repo.Git("log", "--format=%B", basis + "..HEAD");
        Assert.Contains("Renamed first", messages); Assert.Contains("Body 'quoted' $literal", messages); Assert.Contains("Renamed second", messages);
        if (lastAction == "squash") Assert.Contains("third", messages);
        Assert.Equal("2", await repo.Git("rev-list", "--count", basis + "..HEAD")); Assert.Equal("", await repo.Git("status", "--porcelain"));
        Assert.False(File.Exists(Path.Combine(repo.Root, ".git", "gitcosmos-rebase-messages.json")));
    }

    [Fact]
    public async Task RestoresTheMessageEditorAfterAnEditPauseAndRewordsTheNextCommit()
    {
        using var repo = new Repository(); await repo.Initialize(); var basis = await repo.Commit("base");
        var first = await repo.Commit("first"); var second = await repo.Commit("second"); var third = await repo.Commit("third");
        var git = Path.Combine(repo.Root, ".git");
        await InteractiveRebase.ExecuteAsync(repo.Root, basis, [new(first, "reword", "First changed"), new(second, "edit"), new(third, "reword", "Third changed")], repo.Writer, default, gitDirectory: git);
        Assert.True(Directory.Exists(Path.Combine(git, "rebase-merge")));
        await repo.Git("commit", "--amend", "-m", "Second edited"); await InteractiveRebase.RecoverAsync(repo.Root, git, "continue", repo.Writer, default);
        var messages = await repo.Git("log", "--format=%s", basis + "..HEAD");
        Assert.Contains("First changed", messages); Assert.Contains("Second edited", messages); Assert.Contains("Third changed", messages);
        Assert.False(Directory.Exists(Path.Combine(git, "rebase-merge"))); Assert.Equal("", await repo.Git("status", "--porcelain"));
    }
}
