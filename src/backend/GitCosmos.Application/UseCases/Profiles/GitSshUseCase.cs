using System.Text.RegularExpressions;
using GitCosmos.Application.Common;
using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.Common.Localization;
using GitCosmos.Application.Interfaces.Git;
using GitCosmos.Application.Interfaces.Services;
namespace GitCosmos.Application.UseCases.Profiles;

public class GitSshUseCase(IGitSshKeys keys)
{
    public async Task<CustomResponse<GitSshStatus>> GetAsync(CancellationToken ct) => CustomResponse<GitSshStatus>.Ok(new(await keys.ListAsync(ct), await keys.AgentAvailableAsync(ct)));
    public async Task<CustomResponse<GitSshKey>> GenerateAsync(GenerateSshKeyRequest request, CancellationToken ct)
    {
        if (!request.ConfirmUnencrypted || request.Name is null || !Regex.IsMatch(request.Name, "^[a-zA-Z0-9][a-zA-Z0-9_-]{0,59}$") || request.Comment is null || request.Comment.Length > 200 || request.Comment.Any(char.IsControl)) throw new ValidationAppException(LocalizedText.Get("ssh.invalid"));
        return CustomResponse<GitSshKey>.Ok(await keys.GenerateAsync(request.Name, request.Comment.Trim(), ct));
    }
}
