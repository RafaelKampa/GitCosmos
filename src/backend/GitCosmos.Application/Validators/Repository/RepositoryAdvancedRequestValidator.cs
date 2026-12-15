using FluentValidation;
using GitCosmos.Application.Common.Localization;
using GitCosmos.Application.DTOs.Requests.Repository;
namespace GitCosmos.Application.Validators.Repository;
public class RepositoryAdvancedRequestValidator:AbstractValidator<RepositoryAdvancedRequest>
{
    public RepositoryAdvancedRequestValidator()
    {
        RuleFor(x=>x.RepositoryId).GreaterThan(0).WithMessage(_=>LocalizedText.Get("repository.invalid_id"));
        RuleFor(x=>x.WorkspaceId).GreaterThanOrEqualTo(0).WithMessage(_=>LocalizedText.Get("workspace.invalid_id"));
        RuleFor(x=>x).Must(x=>!x.AutoStash||x.Operation=="pull").WithMessage(_=>LocalizedText.Get("advanced.invalid"));
        RuleFor(x=>x.Operation).Must(x=>new[]{"status","reflog","unreachable","lfsLocks","flowInit","lfsTrack","lfsFetch","lfsPull","lfsPrune","lfsUninstall","patch","bisectStart","bisectGood","bisectBad","bisectSkip","bisectReset","fetch","pull","checkout"}.Contains(x)).WithMessage(_=>LocalizedText.Get("advanced.invalid"));
        RuleFor(x=>x).Must(x=>new[]{x.Reference,x.Good,x.Production,x.Development,x.FeaturePrefix,x.ReleasePrefix,x.HotfixPrefix,x.Pattern,x.Remote}.All(v=>v is not null && v.Length<=255 && !v.Any(char.IsControl) && !v.StartsWith('-'))
            && x.Patch is not null && x.Patch.Length<=1_000_000 && !x.Patch.Contains('\0')
            && (x.Paths is null || x.Paths.Length<=2000 && x.Paths.All(v=>v is not null && v.Length is >0 and <=32767 && !v.Any(char.IsControl)))
            && x.Tags is "auto" or "all" or "none" && x.PullStrategy is "ffOnly" or "merge" or "rebase" && x.Page is >=0 and <=1000).WithMessage(_=>LocalizedText.Get("advanced.invalid"));
    }
}
