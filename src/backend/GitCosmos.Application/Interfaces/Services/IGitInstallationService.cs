using GitCosmos.Application.Common;
using GitCosmos.Application.Interfaces.Repositories;
namespace GitCosmos.Application.Interfaces.Services;
public interface IGitInstallationService
{
    Task<CustomResponse<GitInstallationSettings>> GetAsync(CancellationToken ct);
    Task<CustomResponse<GitInstallation>> ValidateAsync(SelectGitInstallationRequest request, CancellationToken ct);
    Task<CustomResponse<bool>> SaveAsync(SelectGitInstallationRequest request, CancellationToken ct);
}
