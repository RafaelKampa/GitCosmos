using GitCosmos.Application.Common;
using GitCosmos.Application.Common.Profiles;
using GitCosmos.Application.DTOs.Requests.Profile;
using GitCosmos.Application.DTOs.Responses.Profile;
namespace GitCosmos.Application.Interfaces.Services;

public interface IGitProfileService
{
    Task<CustomResponse<IReadOnlyList<GitProfileResponse>>> GetAllAsync(CancellationToken ct = default);
    Task<CustomResponse<GitProfileResponse>> SaveAsync(SaveGitProfileRequest request, CancellationToken ct = default);
    Task<CustomResponse<int>> DeleteAsync(int id, string revision, CancellationToken ct = default);
    Task<CustomResponse<EffectiveGitProfileResponse>> GetEffectiveAsync(GitProfileScopeRequest request, CancellationToken ct = default);
    Task<CustomResponse<bool>> BindAsync(BindGitProfileRequest request, CancellationToken ct = default);
    Task<GitExecutionProfile> ResolveAsync(GitProfileScopeRequest request, int? alternative, CancellationToken ct = default);
}
