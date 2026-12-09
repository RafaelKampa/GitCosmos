using GitCosmos.Application.DTOs.Requests.Profile;
using GitCosmos.Application.Interfaces.Services;
using Microsoft.AspNetCore.Mvc;
namespace GitCosmos.API.Controllers;

[ApiController]
[Route("api/[controller]")]
public sealed class GitHubLoginController(IGitHubLoginService service) : ControllerBase
{
    [HttpPost(Name = "GitHubLogin_Begin")]
    [Route("Begin")]
    [EndpointSummary("Begin GitHub device authorization; never returns tokens or the device code")]
    public async Task<IActionResult> Begin([FromBody] GitHubLoginRequest request, CancellationToken ct) => Ok(await service.BeginAsync(request, ct));
    [HttpPost(Name = "GitHubLogin_Poll")]
    [Route("Poll")]
    [EndpointSummary("Poll a backend-owned device session and persist the authorized account")]
    public async Task<IActionResult> Poll([FromBody] GitHubLoginSessionRequest request, CancellationToken ct) => Ok(await service.PollAsync(request.SessionId, ct));
    [HttpPost(Name = "GitHubLogin_Cancel")]
    [Route("Cancel")]
    [EndpointSummary("Cancel the local login session without revoking existing accounts")]
    public IActionResult Cancel([FromBody] GitHubLoginSessionRequest request) => Ok(service.Cancel(request.SessionId));
}
