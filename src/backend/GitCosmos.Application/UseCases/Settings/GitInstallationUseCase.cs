using GitCosmos.Application.Common;
using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.Common.Localization;
using GitCosmos.Application.Interfaces.Repositories;
namespace GitCosmos.Application.UseCases.Settings;
public class GitInstallationUseCase(IGitInstallationRepository repository)
{
    public async Task<CustomResponse<GitInstallationSettings>> GetAsync(CancellationToken ct) => CustomResponse<GitInstallationSettings>.Ok(await repository.GetAsync(ct));
    private static string PathOf(SelectGitInstallationRequest request)
    {
        if(request.Path is null||request.Path.Length>2000||request.Path.Any(char.IsControl))throw new ValidationAppException(LocalizedText.Get("installation.invalid"));
        return request.Path.Trim();
    }
    public async Task<CustomResponse<GitInstallation>> ValidateAsync(SelectGitInstallationRequest request,CancellationToken ct)=>CustomResponse<GitInstallation>.Ok(await repository.ValidateAsync(PathOf(request),ct));
    public async Task<CustomResponse<bool>> SaveAsync(SelectGitInstallationRequest request,CancellationToken ct)
    {
        var path=PathOf(request);if(!(await repository.ValidateAsync(path,ct)).Available)throw new ValidationAppException(LocalizedText.Get("installation.invalid"));
        await repository.SaveAsync(path,ct);return CustomResponse<bool>.Ok(true);
    }
}
