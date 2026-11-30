using GitCosmos.Application.Common;
using GitCosmos.Application.DTOs.Requests.Profile;
using GitCosmos.Application.DTOs.Responses.Profile;
using GitCosmos.Application.Interfaces.Services;
using Microsoft.AspNetCore.Mvc;
namespace GitCosmos.API.Controllers;

[ApiController]
[Route("api/[controller]")]
public class GitProfileController(IGitProfileService profiles) : ControllerBase
{
    [HttpGet(Name = "GitProfile_GetAll")]
    [Route("GetAll")]
    [EndpointSummary("List configured Git identities without credentials")]
    [ProducesResponseType<CustomResponse<IReadOnlyList<GitProfileResponse>>>(StatusCodes.Status200OK)]
    public async Task<IActionResult> GetAll(CancellationToken ct) { var response = await profiles.GetAllAsync(ct); if (!response.Success) return BadRequest(response); return Ok(response); }
    [HttpPost(Name = "GitProfile_Save")]
    [Route("Save")]
    [EndpointSummary("Create or edit a Git profile using system credential helpers or an existing SSH key")]
    [ProducesResponseType<CustomResponse<GitProfileResponse>>(StatusCodes.Status200OK)]
    public async Task<IActionResult> Save([FromBody] SaveGitProfileRequest request, CancellationToken ct) { var response = await profiles.SaveAsync(request, ct); if (!response.Success) return BadRequest(response); return Ok(response); }
    [HttpDelete(Name = "GitProfile_Delete")]
    [Route("Delete")]
    [EndpointSummary("Delete an unused Git profile")]
    [ProducesResponseType<CustomResponse<int>>(StatusCodes.Status200OK)]
    public async Task<IActionResult> Delete([FromQuery] int id, [FromQuery] string revision, CancellationToken ct) { var response = await profiles.DeleteAsync(id, revision, ct); if (!response.Success) return BadRequest(response); return Ok(response); }
    [HttpGet(Name = "GitProfile_GetEffective")]
    [Route("GetEffective")]
    [EndpointSummary("Resolve workspace priority, repository fallback and explicit global configuration")]
    [ProducesResponseType<CustomResponse<EffectiveGitProfileResponse>>(StatusCodes.Status200OK)]
    public async Task<IActionResult> GetEffective([FromQuery] GitProfileScopeRequest request, CancellationToken ct) { var response = await profiles.GetEffectiveAsync(request, ct); if (!response.Success) return BadRequest(response); return Ok(response); }
    [HttpPut(Name = "GitProfile_Bind")]
    [Route("Bind")]
    [EndpointSummary("Configure a workspace or repository profile without rewriting Git config")]
    [ProducesResponseType<CustomResponse<bool>>(StatusCodes.Status200OK)]
    public async Task<IActionResult> Bind([FromBody] BindGitProfileRequest request, CancellationToken ct) { var response = await profiles.BindAsync(request, ct); if (!response.Success) return BadRequest(response); return Ok(response); }
}
