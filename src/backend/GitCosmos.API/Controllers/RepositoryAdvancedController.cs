using GitCosmos.Application.DTOs.Requests.Repository;
using GitCosmos.Application.Common;
using GitCosmos.Application.Interfaces.Git;
using GitCosmos.Application.Interfaces.Services;
using Microsoft.AspNetCore.Mvc;
namespace GitCosmos.API.Controllers;
[ApiController]
[Route("api/[controller]")]
public class RepositoryAdvancedController(IRepositoryAdvancedService service):ControllerBase
{
    [HttpPost(Name="RepositoryAdvanced_Read")]
    [Route("Read")]
    [EndpointSummary("Inspect Git extensions, bisect status and recovery events without modifying the repository")]
    [ProducesResponseType<CustomResponse<AdvancedInfo>>(StatusCodes.Status200OK)]
    public async Task<IActionResult> Read([FromBody]RepositoryAdvancedRequest request,CancellationToken cancellationToken)
    {
        var response=await service.ReadAsync(request,cancellationToken);if(!response.Success)return BadRequest(response);return Ok(response);
    }
    [HttpPost(Name="RepositoryAdvanced_Prepare")]
    [Route("Prepare")]
    [EndpointSummary("Validate an advanced Git operation and capture its state-bound command preview")]
    [ProducesResponseType<CustomResponse<AdvancedPlan>>(StatusCodes.Status200OK)]
    public async Task<IActionResult> Prepare([FromBody]RepositoryAdvancedRequest request,CancellationToken cancellationToken)
    {
        var response=await service.PrepareAsync(request,cancellationToken);if(!response.Success)return BadRequest(response);return Ok(response);
    }
    [HttpPost(Name="RepositoryAdvanced_Execute")]
    [Route("Execute")]
    [EndpointSummary("Revalidate and execute a reviewed operation, reporting each completed or failed step")]
    [ProducesResponseType<CustomResponse<AdvancedResult>>(StatusCodes.Status200OK)]
    public async Task<IActionResult> Execute([FromBody]ExecuteRepositoryAdvancedRequest request,CancellationToken cancellationToken)
    {
        var response=await service.ExecuteAsync(request,cancellationToken);if(!response.Success)return BadRequest(response);return Ok(response);
    }
}
