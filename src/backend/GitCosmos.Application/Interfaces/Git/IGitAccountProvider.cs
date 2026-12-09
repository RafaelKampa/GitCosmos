using GitCosmos.Domain.Entities;
using GitCosmos.Application.DTOs.Responses.Profile;
namespace GitCosmos.Application.Interfaces.Git;

public interface IGitAccountProvider
{
    Task ValidateAsync(GitAccount account, string token, CancellationToken ct);
    Task<GitHostedRepositoryPage> GetRepositoriesAsync(GitAccount account, string token, int page, CancellationToken ct);
}
