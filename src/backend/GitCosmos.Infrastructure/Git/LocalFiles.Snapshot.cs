using GitCosmos.Application.DTOs.Requests.Repository;
namespace GitCosmos.Infrastructure.Git;

public partial class LocalFiles
{
    private async Task SaveSnapshot(string root, LocalFilesRequest request, State state, CancellationToken ct)
    {
        // Only this private index is refreshed/staged by Git. The user's index and files are never restored or cleaned.
        var index = (await Git(root, ["rev-parse", "--path-format=absolute", "--git-path", "index"], ct)).Trim();
        var temporary = Path.Combine(Path.GetTempPath(), "gitcosmos-snapshot-" + Guid.NewGuid().ToString("N"));
        try
        {
            if (File.Exists(index)) File.Copy(index, temporary);
            else await Run(["read-tree", "--empty"]);
            var untracked = state.Changes.Files.Where(file => file.IsUntracked && request.Paths.Contains(file.Path)).Select(file => file.Path).ToArray();
            if (untracked.Length > 0) await Run(["--literal-pathspecs", "add", "--", .. untracked]);
            var sha = (await Run(["stash", "create", string.IsNullOrWhiteSpace(request.StashMessage) ? "Snapshot" : request.StashMessage.Trim()])).Trim();
            if (!GitHistoryParser.IsSha(sha)) throw Failed();
            var message = (await Git(root, ["show", "--no-show-signature", "-s", "--format=%s", sha], ct)).Trim();
            if ((await Snapshot(root, request, true, ct)).Token != state.Token) throw Stale();
            await Mutate(root, ["stash", "store", "--message", message, sha], ct);
        }
        finally
        {
            if (File.Exists(temporary)) File.Delete(temporary);
            if (File.Exists(temporary + ".lock")) File.Delete(temporary + ".lock");
        }
        async Task<string> Run(IReadOnlyList<string> arguments)
        {
            var result = await writer.RunWithIndexAsync(root, arguments, temporary, ct);
            if (result.ExitCode != 0) throw GitFailure.From(result);
            if (result.Truncated) throw Failed();
            return result.Output;
        }
    }
}
