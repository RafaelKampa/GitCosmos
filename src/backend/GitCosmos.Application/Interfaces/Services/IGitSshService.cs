using GitCosmos.Application.Common;
using GitCosmos.Application.Interfaces.Git;
namespace GitCosmos.Application.Interfaces.Services;

public record GenerateSshKeyRequest(string Name, string Comment, bool ConfirmUnencrypted = false);
public record GitSshStatus(IReadOnlyList<GitSshKey> Keys, bool AgentAvailable);
public interface IGitSshService
{
    Task<CustomResponse<GitSshStatus>> GetAsync(CancellationToken ct);
    Task<CustomResponse<GitSshKey>> GenerateAsync(GenerateSshKeyRequest request, CancellationToken ct);
}
