using GitCosmos.Application.Common;
using GitCosmos.Application.Common.Profiles;
using GitCosmos.Application.DTOs.Requests.Profile;
using GitCosmos.Application.DTOs.Responses.Profile;
using GitCosmos.Application.Interfaces.Git;
using GitCosmos.Application.Interfaces.Services;
using GitCosmos.Application.UseCases.Profiles;
using GitCosmos.Domain.Interfaces.Repositories;
namespace GitCosmos.Application.Services;

public class GitProfileService(IGitProfileRepository profiles, IRepositoryCatalogRepository catalog, IWorkspaceRepository workspaces, IRepositoryLinkRepository links, IGitGlobalIdentity global, IGitAccountRepository? accounts = null, IGitSecretStore? secrets = null, IGitAccountTokens? tokens = null) : IGitProfileService
{
    private readonly GitProfileUseCase useCase = new(profiles, catalog, workspaces, links, global, accounts, secrets, tokens);
    public Task<CustomResponse<IReadOnlyList<GitProfileResponse>>> GetAllAsync(CancellationToken ct = default) => useCase.GetAllAsync(ct);
    public Task<CustomResponse<GitProfileResponse>> SaveAsync(SaveGitProfileRequest request, CancellationToken ct = default) => useCase.SaveAsync(request, ct);
    public Task<CustomResponse<int>> DeleteAsync(int id, string revision, CancellationToken ct = default) => useCase.DeleteAsync(id, revision, ct);
    public Task<CustomResponse<EffectiveGitProfileResponse>> GetEffectiveAsync(GitProfileScopeRequest request, CancellationToken ct = default) => useCase.GetEffectiveAsync(request, ct);
    public Task<CustomResponse<bool>> BindAsync(BindGitProfileRequest request, CancellationToken ct = default) => useCase.BindAsync(request, ct);
    public Task<GitExecutionProfile> ResolveAsync(GitProfileScopeRequest request, int? alternative, CancellationToken ct = default) => useCase.ResolveAsync(request, alternative, ct);
}
