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
            if (profile.Credential is { } credential)
            {
                // Empty helper disables every inherited helper. Secrets are process environment values,
                // never command-line arguments, remote URLs or persistent Git configuration.
                Set("credential.helper", ""); Set("core.askPass", ""); Set("http.followRedirects", "false");
                Set("credential.interactive", "false"); Set("protocol.ssh.allow", "never"); Set("protocol.http.allow", "never");
                Set("http.sslVerify", "true"); process.Environment.Remove("GIT_SSL_NO_VERIFY"); process.Environment.Remove("GIT_CURL_VERBOSE");
                foreach (var key in process.Environment.Keys.Where(key => key.StartsWith("GIT_CONFIG_", StringComparison.OrdinalIgnoreCase) || key.StartsWith("GIT_TRACE", StringComparison.OrdinalIgnoreCase)).ToArray()) process.Environment.Remove(key);
                process.Environment.Remove("GIT_ASKPASS"); process.Environment.Remove("SSH_ASKPASS");
                var server = new Uri(credential.ServerUrl.TrimEnd('/') + "/");
                var basic = Convert.ToBase64String(System.Text.Encoding.UTF8.GetBytes(credential.Username + ":" + credential.Secret));
                var entries = new List<(string Key, string Value)> { ("http.extraHeader", "") };
                void Header(string address) { entries.Add(("http." + address + ".extraHeader", "")); entries.Add(("http." + address + ".extraHeader", "Authorization: Basic " + basic)); }
                Header(server.AbsoluteUri);
                foreach (var address in (profile.RemoteUrls ?? Array.Empty<string>()).Concat(arguments ?? Array.Empty<string>()).Distinct())
                    if (Uri.TryCreate(address, UriKind.Absolute, out var url) && url.Scheme == "https" && url.Host.Equals(server.Host, StringComparison.OrdinalIgnoreCase) && url.AbsolutePath.StartsWith(server.AbsolutePath, StringComparison.Ordinal)) Header(url.GetLeftPart(UriPartial.Path));
                for (var i = 0; i < entries.Count; i++) { process.Environment["GIT_CONFIG_KEY_" + i] = entries[i].Key; process.Environment["GIT_CONFIG_VALUE_" + i] = entries[i].Value; }
                process.Environment["GIT_CONFIG_COUNT"] = entries.Count.ToString(System.Globalization.CultureInfo.InvariantCulture);
            }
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
            // A selected SSH identity must never fall back to HTTPS credentials.
            Set("protocol.http.allow", "never"); Set("protocol.https.allow", "never");
            var file = new FileInfo(profile.SshKeyPath); if (!file.Exists || file.LinkTarget != null || file.Attributes.HasFlag(FileAttributes.ReparsePoint)) throw new ValidationAppException(LocalizedText.Get("profile.invalid"));
            var quoted = "'" + profile.SshKeyPath.Replace('\\', '/').Replace("'", "'\\''") + "'";
            process.Environment["GIT_SSH_COMMAND"] = "ssh -F none -o IdentitiesOnly=yes -o BatchMode=yes -i " + quoted; process.Environment["GIT_SSH_VARIANT"] = "ssh";
        }
    }

    public static string Redact(string value)
    {
        var credential = GitProfileExecution.Current?.Credential;
        if (credential == null) return value;
        var basic = Convert.ToBase64String(System.Text.Encoding.UTF8.GetBytes(credential.Username + ":" + credential.Secret));
        return value.Replace(credential.Secret, "[redacted]", StringComparison.Ordinal).Replace(basic, "[redacted]", StringComparison.Ordinal);
    }
}
