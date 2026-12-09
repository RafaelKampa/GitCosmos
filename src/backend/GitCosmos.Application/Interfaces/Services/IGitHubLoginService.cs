using GitCosmos.Application.Common;
using GitCosmos.Application.DTOs.Requests.Profile;
using GitCosmos.Application.DTOs.Responses.Profile;
namespace GitCosmos.Application.Interfaces.Services;

public interface IGitHubLoginService
{
    Task<CustomResponse<GitHubLoginResponse>> BeginAsync(GitHubLoginRequest request, CancellationToken ct);
    Task<CustomResponse<GitHubLoginStatus>> PollAsync(Guid sessionId, CancellationToken ct);
    CustomResponse<bool> Cancel(Guid sessionId);
}
