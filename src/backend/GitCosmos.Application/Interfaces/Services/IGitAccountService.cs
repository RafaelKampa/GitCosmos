using GitCosmos.Application.Common;
using GitCosmos.Application.DTOs.Requests.Profile;
using GitCosmos.Application.DTOs.Responses.Profile;
namespace GitCosmos.Application.Interfaces.Services;

public interface IGitAccountService
{
    Task<CustomResponse<IReadOnlyList<GitAccountResponse>>> GetAllAsync(CancellationToken ct);
    Task<CustomResponse<GitAccountResponse>> SaveAsync(SaveGitAccountRequest request, CancellationToken ct);
    Task<CustomResponse<bool>> DisconnectAsync(int id, string revision, CancellationToken ct);
    Task<CustomResponse<bool>> DeleteAsync(int id, string revision, CancellationToken ct);
    Task<CustomResponse<bool>> TestAsync(int id, CancellationToken ct);
    Task<CustomResponse<GitHostedRepositoryPage>> GetRepositoriesAsync(int id, int page, CancellationToken ct);
}
