using GitCosmos.Application.Interfaces.Repositories;
using GitCosmos.Application.Common;
using GitCosmos.Application.Interfaces.Services;
using Microsoft.AspNetCore.Mvc;
namespace GitCosmos.API.Controllers;

[ApiController]
[Route("api/[controller]")]
public class WorkspaceHistoryController(IWorkspaceHistoryService service) : ControllerBase
{
    [HttpPost("GetBatches")]
    [EndpointSummary("Incrementally index local history and read batch membership for the displayed workspace commits")]
    [ProducesResponseType<CustomResponse<WorkspaceHistoryBatches>>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetBatches([FromBody] WorkspaceBatchQuery query, CancellationToken ct) => Ok(await service.GetAsync(query.WorkspaceId, ct, query.Commits));
    [HttpGet("GetPreferences")]
    [ProducesResponseType<CustomResponse<WorkspaceBatchPreferences>>(StatusCodes.Status200OK)]
    public async Task<IActionResult> GetPreferences(CancellationToken ct) => Ok(await service.GetPreferencesAsync(ct));
    [HttpPost("SavePreferences")]
    [ProducesResponseType<CustomResponse<WorkspaceBatchPreferences>>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> SavePreferences([FromBody] WorkspaceBatchPreferences preferences, CancellationToken ct) => Ok(await service.SavePreferencesAsync(preferences, ct));
}
