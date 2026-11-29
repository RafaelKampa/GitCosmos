using GitCosmos.Application.Common;
using GitCosmos.Application.DTOs.Requests.Repository;
using GitCosmos.Application.Interfaces.Git;
using GitCosmos.Application.Interfaces.Services;
using Microsoft.AspNetCore.Mvc;
namespace GitCosmos.API.Controllers;
[ApiController]
[Route("api/[controller]")]
public class RepositoryStashController(IRepositoryStashService service) : ControllerBase
{
    [HttpGet(Name = "RepositoryStash_GetFiles")]
    [Route("GetFiles")]
    [EndpointSummary("Read staged, working and untracked files stored in a local stash")]
    [ProducesResponseType<CustomResponse<IReadOnlyList<GitStashFile>>>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetFiles([FromQuery] RepositoryStashFilesRequest request, CancellationToken cancellationToken)
    {
        var response = await service.ReadFilesAsync(request, cancellationToken);
        if (!response.Success) return BadRequest(response);
        return Ok(response);
    }
    [HttpGet(Name = "RepositoryStash_GetStashes")]
    [Route("GetStashes")]
    [EndpointSummary("Read up to 500 local stash entries, including stashes created outside GitCosmos")]
    [ProducesResponseType<CustomResponse<GitStashList>>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetStashes([FromQuery] RepositoryStashRequest request, CancellationToken cancellationToken)
    {
        var response = await service.ReadAsync(request, cancellationToken);
        if (!response.Success) return BadRequest(response);
        return Ok(response);
    }
}
