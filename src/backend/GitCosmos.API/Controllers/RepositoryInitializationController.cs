using GitCosmos.Application.Common;
using GitCosmos.Application.DTOs.Requests.Repository;
using GitCosmos.Application.Interfaces.Services;
using Microsoft.AspNetCore.Mvc;
namespace GitCosmos.API.Controllers;

[ApiController]
[Route("api/[controller]")]
public class RepositoryInitializationController(IRepositoryInitializationService initialization) : ControllerBase
{
    [HttpPost(Name = "RepositoryInitialization_Initialize")]
    [Route("Initialize")]
    [EndpointSummary("Initialize a new Git repository in an existing directory and register it, without deleting files")]
    [ProducesResponseType<CustomResponse<int>>(StatusCodes.Status200OK)]
    public async Task<IActionResult> Initialize([FromBody] InitializeRepositoryRequest request, CancellationToken ct) { var response = await initialization.InitializeAsync(request, ct); if (!response.Success) return BadRequest(response); return Ok(response); }
}
