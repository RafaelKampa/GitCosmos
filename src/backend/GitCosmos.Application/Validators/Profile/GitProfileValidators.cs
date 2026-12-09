using FluentValidation;
using GitCosmos.Application.DTOs.Requests.Profile;
using GitCosmos.Application.Common.Localization;
namespace GitCosmos.Application.Validators.Profile;

public class SaveGitProfileValidator : AbstractValidator<SaveGitProfileRequest>
{
    public SaveGitProfileValidator()
    {
        RuleFor(x => x.Id).GreaterThanOrEqualTo(0);
        RuleFor(x => x.Name).Must(x => Text(x, 100)); RuleFor(x => x.AuthorName).Must(x => Text(x, 200));
        RuleFor(x => x.AuthorEmail).Must(x => Text(x, 254) && x.Contains('@') && !x.Contains(' '));
        RuleFor(x => x.Authentication).Must(x => x is "system" or "https" or "ssh");
        RuleFor(x => x.Host).Must(x => x is not null && (x == "" || Text(x, 253) && Uri.CheckHostName(x) != UriHostNameType.Unknown && !x.Contains(':')));
        RuleFor(x => x.Username).Must(x => x is not null && (x == "" || System.Text.RegularExpressions.Regex.IsMatch(x, "^[a-zA-Z0-9_][a-zA-Z0-9_.@+-]{0,199}$")));
        RuleFor(x => x.SshKeyPath).Must(x => x is not null && x.Length <= 3000 && !x.Any(char.IsControl));
        RuleFor(x => x).Must(x => x.Authentication != "https" || !string.IsNullOrWhiteSpace(x.Host) && !string.IsNullOrWhiteSpace(x.Username));
        RuleFor(x => x).Must(x => x.Authentication != "ssh" || !string.IsNullOrWhiteSpace(x.SshKeyPath) && Path.IsPathFullyQualified(x.SshKeyPath));
        RuleFor(x => x.Revision).Must(x => x is not null && (x == "" || x.Length == 32 && x.All(Uri.IsHexDigit)));
    }
    private static bool Text(string? x, int max) => !string.IsNullOrWhiteSpace(x) && x.Length <= max && !x.Any(char.IsControl);
}
