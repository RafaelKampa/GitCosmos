using GitCosmos.Application.Common;
using GitCosmos.Application.Interfaces.Repositories;
using GitCosmos.Application.Interfaces.Services;
using GitCosmos.Application.UseCases.Settings;
namespace GitCosmos.Application.Services;
public class GitInstallationService(IGitInstallationRepository repository):IGitInstallationService
{
    private readonly GitInstallationUseCase useCase=new(repository);
    public Task<CustomResponse<GitInstallationSettings>> GetAsync(CancellationToken ct)=>useCase.GetAsync(ct);
    public Task<CustomResponse<GitInstallation>> ValidateAsync(SelectGitInstallationRequest request,CancellationToken ct)=>useCase.ValidateAsync(request,ct);
    public Task<CustomResponse<bool>> SaveAsync(SelectGitInstallationRequest request,CancellationToken ct)=>useCase.SaveAsync(request,ct);
}
