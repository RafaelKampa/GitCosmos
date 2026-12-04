using System.Text;
using System.Text.Json;
using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.Common.Localization;
using GitCosmos.Application.DTOs.Requests.Repository;
using GitCosmos.Application.Interfaces.Git;

namespace GitCosmos.Infrastructure.Git;

public static class InteractiveRebase
{
    public static async Task<string> ExecuteAsync(string root, string target, IReadOnlyList<RebaseStep> steps, IGitMutationRunner writer, CancellationToken token, string? message = null, bool updateRefs = false, string? backupHead = null, string? gitDirectory = null, string? backupReference = null)
    {
        if (steps.Count == 0 || steps.Any(step => !GitHistoryParser.IsSha(step.Sha) || step.Action is not ("pick" or "drop" or "squash" or "fixup" or "edit" or "reword")))
            throw new ValidationAppException(LocalizedText.Get("branch.invalid"));
        if (backupHead is not null)
        {
            if (!GitHistoryParser.IsSha(backupHead)) throw new ValidationAppException(LocalizedText.Get("branch.invalid"));
            var backup = await writer.RunAsync(root, ["branch", "--no-track", "--", backupReference ?? "gitcosmos/backup-" + Guid.NewGuid().ToString("N"), backupHead], token);
            if (backup.ExitCode != 0) throw GitFailure.From(backup);
            if (backup.Truncated) throw new OperationFailedAppException(LocalizedText.Get("branch.operation_failed"));
        }
        var messages = steps.Where(step => step.Action == "reword" && step.Message is not null).ToDictionary(step => step.Sha, step => step.Message!);
        if (message is not null) foreach (var step in steps.Where(step => step.Action == "reword")) messages[step.Sha] = message;
        if (gitDirectory is not null) {
            if (messages.Count > 0) await File.WriteAllTextAsync(MessagesFile(gitDirectory), JsonSerializer.Serialize(messages), token);
            else File.Delete(MessagesFile(gitDirectory));
        }
        var folder = Directory.CreateTempSubdirectory("GitCosmos-rebase-");
        try
        {
            var todo = string.Join('\n', steps.Select(step => step.Action + " " + step.Sha)) + "\n";
            var file = Path.Combine(folder.FullName, OperatingSystem.IsWindows() ? "sequence.ps1" : "sequence.sh");
            var encoded = Convert.ToBase64String(Encoding.UTF8.GetBytes(todo));
            string editor;
            if (OperatingSystem.IsWindows())
            {
                await File.WriteAllTextAsync(file, "[IO.File]::WriteAllText($args[0], [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('" + encoded + "')), [Text.UTF8Encoding]::new($false))", token);
                var powershell = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.System), "WindowsPowerShell", "v1.0", "powershell.exe");
                editor = Quote(powershell) + " -NoProfile -NonInteractive -ExecutionPolicy Bypass -File " + Quote(file);
            }
            else
            {
                await File.WriteAllTextAsync(file, "#!/bin/sh\nprintf '%s' '" + todo + "' > \"$1\"\n", token);
                editor = "sh " + Quote(file);
            }
            var messageEditor = "true";
            if (message is not null)
            {
                var messageFile = Path.Combine(folder.FullName, OperatingSystem.IsWindows() ? "message.ps1" : "message.sh");
                var payload = Convert.ToBase64String(Encoding.UTF8.GetBytes(message));
                if (OperatingSystem.IsWindows())
                {
                    await File.WriteAllTextAsync(messageFile, "[IO.File]::WriteAllText($args[0], [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('" + payload + "')), [Text.UTF8Encoding]::new($false))", token);
                    messageEditor = Quote(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.System), "WindowsPowerShell", "v1.0", "powershell.exe")) + " -NoProfile -NonInteractive -ExecutionPolicy Bypass -File " + Quote(messageFile);
                }
                else { await File.WriteAllTextAsync(messageFile, "#!/bin/sh\nprintf '%s' '" + payload + "' | base64 -d > \"$1\"\n", token); messageEditor = "sh " + Quote(messageFile); }
            }
            if (messages.Count > 0) messageEditor = await CreateMessageEditor(folder.FullName, messages, token);
            var result = await writer.RunAsync(root, ["-c", "sequence.editor=" + editor, "-c", "core.editor=" + messageEditor, "rebase", "--interactive", "--no-autosquash", "--no-autostash", updateRefs ? "--update-refs" : "--no-update-refs", "--no-rebase-merges", target], token);
            if (result.ExitCode != 0) throw GitFailure.From(result);
            return target;
        }
        finally
        {
            // Only files allocated by this invocation are removed; no recursive cleanup of computed paths.
            foreach (var name in new[] { "sequence.ps1", "sequence.sh", "message.ps1", "message.sh" }) File.Delete(Path.Combine(folder.FullName, name));
            folder.Delete();
            if (gitDirectory is not null) CleanupMessages(gitDirectory);
        }
    }
    private static string MessagesFile(string gitDirectory)
    {
        var path = Path.Combine(gitDirectory, "gitcosmos-rebase-messages.json");
        var info = new FileInfo(path);
        if (info.LinkTarget is not null || info.Exists && (info.Length > 16_000_000 || info.Attributes.HasFlag(FileAttributes.ReparsePoint)))
            throw new ValidationAppException(LocalizedText.Get("branch.invalid"));
        return path;
    }
    private static void CleanupMessages(string gitDirectory)
    {
        if (!Directory.Exists(Path.Combine(gitDirectory, "rebase-merge")) && !Directory.Exists(Path.Combine(gitDirectory, "rebase-apply")))
            File.Delete(MessagesFile(gitDirectory));
    }
    public static async Task RecoverAsync(string root, string gitDirectory, string operation, IGitMutationRunner writer, CancellationToken token)
    {
        if (operation is not ("continue" or "abort")) throw new ValidationAppException(LocalizedText.Get("branch.invalid"));
        var folder = Directory.CreateTempSubdirectory("GitCosmos-rebase-");
        try
        {
            var editor = "true";
            var path = MessagesFile(gitDirectory);
            if (operation == "continue" && File.Exists(path))
            {
                Dictionary<string, string>? messages;
                try { messages = JsonSerializer.Deserialize<Dictionary<string, string>>(await File.ReadAllTextAsync(path, token)); }
                catch (JsonException) { throw new ValidationAppException(LocalizedText.Get("branch.invalid")); }
                if (messages is null || messages.Count > 200 || messages.Any(item => !GitHistoryParser.IsSha(item.Key) || string.IsNullOrWhiteSpace(item.Value) || item.Value.Length > 10000 || item.Value.Contains('\0')))
                    throw new ValidationAppException(LocalizedText.Get("branch.invalid"));
                editor = await CreateMessageEditor(folder.FullName, messages, token);
            }
            var result = await writer.RunAsync(root, ["-c", "core.editor=" + editor, "rebase", operation == "continue" ? "--continue" : "--abort"], token);
            if (result.ExitCode != 0) throw GitFailure.From(result);
        }
        finally
        {
            File.Delete(Path.Combine(folder.FullName, "message.ps1")); File.Delete(Path.Combine(folder.FullName, "message.sh")); folder.Delete();
            CleanupMessages(gitDirectory);
        }
    }
    private static async Task<string> CreateMessageEditor(string folder, Dictionary<string, string> messages, CancellationToken token)
    {
        // User messages are data, encoded before entering these fixed editor scripts.
        var file = Path.Combine(folder, OperatingSystem.IsWindows() ? "message.ps1" : "message.sh");
        if (OperatingSystem.IsWindows())
        {
            var payload = Convert.ToBase64String(Encoding.UTF8.GetBytes(JsonSerializer.Serialize(messages)));
            var script = $$"""
                $ErrorActionPreference='Stop'
                $map=([Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('{{payload}}')) | ConvertFrom-Json)
                $done=(& git rev-parse --git-path rebase-merge/done)
                if ($LASTEXITCODE -ne 0) { exit 1 }
                if (Test-Path -LiteralPath $done) {
                    $last=Get-Content -LiteralPath $done | Where-Object { $_ -match '\S' } | Select-Object -Last 1
                    if ($last -notmatch '^(?:reword|r) ([0-9a-fA-F]{4,64})(?:\s|$)') { exit 0 }
                    $revision=$Matches[1]
                } else { $revision='REBASE_HEAD' }
                $sha=(& git rev-parse --verify --quiet --end-of-options "$revision^{commit}")
                if ($LASTEXITCODE -ne 0) { exit 1 }
                $entry=$map.PSObject.Properties[$sha.Trim()]
                if ($null -ne $entry) { [IO.File]::WriteAllText($args[0], [string]$entry.Value, [Text.UTF8Encoding]::new($false)) }
                """;
            await File.WriteAllTextAsync(file, script, token);
            return Quote(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.System), "WindowsPowerShell", "v1.0", "powershell.exe")) + " -NoProfile -NonInteractive -ExecutionPolicy Bypass -File " + Quote(file);
        }
        var cases = string.Join('\n', messages.Select(item => item.Key + ") printf '%s' '" + Convert.ToBase64String(Encoding.UTF8.GetBytes(item.Value)) + "' | base64 -d > \"$1\" ;;"));
        var shell = "#!/bin/sh\ntarget=$1\ndone_file=$(git rev-parse --git-path rebase-merge/done) || exit 1\nif [ -f \"$done_file\" ]; then\n  last=$(sed '/^[[:space:]]*$/d' \"$done_file\" | tail -n 1)\n  case \"$last\" in\n    reword\\ *|r\\ *) set -- $last; revision=$2 ;;\n    *) exit 0 ;;\n  esac\nelse\n  revision=REBASE_HEAD\nfi\nsha=$(git rev-parse --verify --quiet --end-of-options \"$revision^{commit}\") || exit 1\nset -- \"$target\"\ncase \"$sha\" in\n" + cases + "\nesac\n";
        await File.WriteAllTextAsync(file, shell, token);
        return "sh " + Quote(file);
    }
    private static string Quote(string value) => "'" + value.Replace('\\', '/').Replace("'", "'\\''") + "'";
}
