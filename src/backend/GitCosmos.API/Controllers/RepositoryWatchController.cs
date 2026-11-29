using GitCosmos.Application.Common;
using GitCosmos.Application.Interfaces.FileSystem;
using GitCosmos.Application.Interfaces.Services;
using Microsoft.AspNetCore.Mvc;

namespace GitCosmos.API.Controllers;

[ApiController]
[Route("api/[controller]")]
public class RepositoryWatchController(IRepositoryWatchService service) : ControllerBase
{
    [HttpGet(Name = "RepositoryWatch_GetUpdates")]
    [Route("GetUpdates")]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    [ProducesResponseType<CustomResponse<RepositoryUpdates>>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> GetUpdates([FromQuery] string? session, [FromQuery] long cursor, CancellationToken cancellationToken)
    {
        var response = await service.GetUpdatesAsync(session, cursor, cancellationToken);
        if (!response.Success) return BadRequest(response);
        return Ok(response);
    }
}
