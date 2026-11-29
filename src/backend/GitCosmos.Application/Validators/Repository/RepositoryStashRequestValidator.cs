using FluentValidation;
using GitCosmos.Application.Common.Localization;
using GitCosmos.Application.DTOs.Requests.Repository;
namespace GitCosmos.Application.Validators.Repository;
public class RepositoryStashRequestValidator : AbstractValidator<RepositoryStashRequest>
{
    public RepositoryStashRequestValidator()
    {
        RuleFor(x => x.RepositoryId).GreaterThan(0).WithMessage(_ => LocalizedText.Get("repository.invalid_id"));
        RuleFor(x => x.WorkspaceId).GreaterThanOrEqualTo(0).WithMessage(_ => LocalizedText.Get("workspace.invalid_id"));
    }
}
