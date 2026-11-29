using FluentValidation;
using GitCosmos.Application.Common.Localization;
using GitCosmos.Application.DTOs.Requests.Repository;

namespace GitCosmos.Application.Validators.Repository;

public class RepositoryWatchRequestValidator : AbstractValidator<RepositoryWatchRequest>
{
    public RepositoryWatchRequestValidator()
    {
        RuleFor(item => item.Cursor).GreaterThanOrEqualTo(0).WithMessage(_ => LocalizedText.Get("watch.invalid"));
        RuleFor(item => item.Session).Must(value => value is null || value.Length <= 64 && !value.Any(char.IsControl)).WithMessage(_ => LocalizedText.Get("watch.invalid"));
    }
}
