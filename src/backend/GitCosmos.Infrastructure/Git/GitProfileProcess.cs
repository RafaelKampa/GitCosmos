using System.Diagnostics;
using GitCosmos.Application.Common.Profiles;
using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.Common.Localization;
namespace GitCosmos.Infrastructure.Git;

public static class GitProfileProcess
{
    public static void Configure(ProcessStartInfo process, IReadOnlyList<string>? arguments = null)
    {
        var profile = GitProfileExecution.Current; if (profile == null || profile.Id == null && !profile.ForceGlobal) return;
        void Set(string name, string value) { process.ArgumentList.Add("-c"); process.ArgumentList.Add(name + "=" + value); }
        Set("user.name", profile.AuthorName); Set("user.email", profile.AuthorEmail);
        foreach (var name in new[] { "GIT_AUTHOR_NAME", "GIT_AUTHOR_EMAIL", "GIT_COMMITTER_NAME", "GIT_COMMITTER_EMAIL" }) process.Environment.Remove(name);
        process.Environment["GIT_COMMITTER_NAME"] = profile.AuthorName; process.Environment["GIT_COMMITTER_EMAIL"] = profile.AuthorEmail;
        if (profile.Authentication == "https")
        {
            Set("credential.https://" + profile.Host + ".username", profile.Username); Set("credential.useHttpPath", "true");
            foreach (var address in (profile.RemoteUrls ?? Array.Empty<string>()).Concat(arguments ?? Array.Empty<string>()).Distinct())
            {
                if (!Uri.TryCreate(address, UriKind.Absolute, out var url) || url.Scheme is not ("https" or "http") || !url.Host.Equals(profile.Host, StringComparison.OrdinalIgnoreCase)) continue;
                if (url.UserInfo.Contains(':')) throw new ValidationAppException(LocalizedText.Get("profile.invalid"));
                var target = new UriBuilder(url) { UserName = profile.Username, Password = "" }.Uri.AbsoluteUri;
                Set("url." + target + ".insteadOf", address);
            }
        }
        if (profile.Authentication == "ssh")
        {
            var file = new FileInfo(profile.SshKeyPath); if (!file.Exists || file.LinkTarget != null || file.Attributes.HasFlag(FileAttributes.ReparsePoint)) throw new ValidationAppException(LocalizedText.Get("profile.invalid"));
            var quoted = "'" + profile.SshKeyPath.Replace('\\', '/').Replace("'", "'\\''") + "'";
            process.Environment["GIT_SSH_COMMAND"] = "ssh -o IdentitiesOnly=yes -i " + quoted; process.Environment["GIT_SSH_VARIANT"] = "ssh";
        }
    }
}
