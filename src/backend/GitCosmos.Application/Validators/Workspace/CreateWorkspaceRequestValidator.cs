using FluentValidation;
using GitCosmos.Application.Common.Localization;
using GitCosmos.Application.DTOs.Requests.Workspace;

namespace GitCosmos.Application.Validators.Workspace;

public class CreateWorkspaceRequestValidator : AbstractValidator<CreateWorkspaceRequest>
{
    public CreateWorkspaceRequestValidator()
    {
        RuleFor(x => x.RepositoryIds).Must(ids => ids is null || ids.Length <= 500 && ids.All(id => id > 0) && ids.Distinct().Count() == ids.Length)
            .WithMessage(_ => LocalizedText.Get("repository.invalid_id"));
        RuleFor(x => x.Name).Cascade(CascadeMode.Stop)
            .NotEmpty().WithMessage(_ => LocalizedText.Get("workspace.name_required"))
            .Must(name => name.Trim().Length <= 100).WithMessage(_ => LocalizedText.Get("workspace.name_length"));
    }
}

