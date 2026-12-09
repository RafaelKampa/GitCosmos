using GitCosmos.Application.Common;
using GitCosmos.Application.DTOs.Requests.Profile;
using GitCosmos.Application.DTOs.Responses.Profile;
using GitCosmos.Application.Interfaces.Git;
using GitCosmos.Application.Interfaces.Services;
using GitCosmos.Application.UseCases.Profiles;
using GitCosmos.Domain.Interfaces.Repositories;
namespace GitCosmos.Application.Services;

public class GitAccountService(IGitAccountRepository accounts, IGitSecretStore secrets, IGitAccountProvider provider, IGitAccountTokens? tokens = null) : IGitAccountService
{
    private readonly GitAccountUseCase useCase = new(accounts, secrets, provider, tokens);
    public Task<CustomResponse<IReadOnlyList<GitAccountResponse>>> GetAllAsync(CancellationToken ct) => useCase.GetAllAsync(ct);
    public Task<CustomResponse<GitAccountResponse>> SaveAsync(SaveGitAccountRequest request, CancellationToken ct) => useCase.SaveAsync(request, ct);
    public Task<CustomResponse<bool>> DisconnectAsync(int id, string revision, CancellationToken ct) => useCase.DisconnectAsync(id, revision, ct);
    public Task<CustomResponse<bool>> DeleteAsync(int id, string revision, CancellationToken ct) => useCase.DeleteAsync(id, revision, ct);
    public Task<CustomResponse<bool>> TestAsync(int id, CancellationToken ct) => useCase.TestAsync(id, ct);
    public Task<CustomResponse<GitHostedRepositoryPage>> GetRepositoriesAsync(int id, int page, CancellationToken ct) => useCase.GetRepositoriesAsync(id, page, ct);
}
