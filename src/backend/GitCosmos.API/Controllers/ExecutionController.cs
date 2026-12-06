using GitCosmos.Application.Common;
using GitCosmos.Application.Interfaces.Repositories;
using GitCosmos.Application.Interfaces.Services;
using Microsoft.AspNetCore.Mvc;

namespace GitCosmos.API.Controllers;

[ApiController]
[Route("api/[controller]")]
public class ExecutionController(IExecutionService executions) : ControllerBase
{
    [HttpGet(Name = "Execution_GetStatus")]
    [Route("GetStatus")]
    [ProducesResponseType<CustomResponse<ExecutionStatus>>(StatusCodes.Status200OK)]
    public async Task<IActionResult> GetStatus([FromQuery] Guid id, CancellationToken cancellationToken) => Ok(await executions.GetStatusAsync(id, cancellationToken));
}
