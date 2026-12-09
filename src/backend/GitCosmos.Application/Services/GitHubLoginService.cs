using GitCosmos.Application.Common;
using GitCosmos.Application.Common.Profiles;
using GitCosmos.Application.DTOs.Requests.Profile;
using GitCosmos.Application.DTOs.Responses.Profile;
using GitCosmos.Application.Interfaces.Git;
using GitCosmos.Application.Interfaces.Services;
using GitCosmos.Application.UseCases.Profiles;
using GitCosmos.Domain.Interfaces.Repositories;
namespace GitCosmos.Application.Services;

public sealed class GitHubLoginService(IGitAccountRepository accounts, IGitSecretStore secrets, IGitAccountTokens tokens, IGitHubOAuthClient oauth, GitHubLoginSessions sessions, TimeProvider clock) : IGitHubLoginService
{
    private readonly GitHubLoginUseCase useCase = new(accounts, secrets, tokens, oauth, sessions, clock);
    public Task<CustomResponse<GitHubLoginResponse>> BeginAsync(GitHubLoginRequest request, CancellationToken ct) => useCase.BeginAsync(request, ct);
    public Task<CustomResponse<GitHubLoginStatus>> PollAsync(Guid sessionId, CancellationToken ct) => useCase.PollAsync(sessionId, ct);
    public CustomResponse<bool> Cancel(Guid sessionId) => useCase.Cancel(sessionId);
}
