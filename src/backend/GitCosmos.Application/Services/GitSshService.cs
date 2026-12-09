using GitCosmos.Application.Common;
using GitCosmos.Application.Interfaces.Git;
using GitCosmos.Application.Interfaces.Services;
using GitCosmos.Application.UseCases.Profiles;
namespace GitCosmos.Application.Services;

public class GitSshService(IGitSshKeys keys) : IGitSshService
{
    private readonly GitSshUseCase useCase = new(keys);
    public Task<CustomResponse<GitSshStatus>> GetAsync(CancellationToken ct) => useCase.GetAsync(ct);
    public Task<CustomResponse<GitSshKey>> GenerateAsync(GenerateSshKeyRequest request, CancellationToken ct) => useCase.GenerateAsync(request, ct);
}
