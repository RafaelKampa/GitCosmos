using GitCosmos.Application.Common;
using GitCosmos.Application.DTOs.Requests.Repository;
using GitCosmos.Application.Interfaces.FileSystem;
using GitCosmos.Application.Interfaces.Services;
using Microsoft.AspNetCore.Mvc;
namespace GitCosmos.API.Controllers;
[ApiController]
[Route("api/[controller]")]
public class RepositoryConsoleController(IRepositoryConsoleService service) : ControllerBase
{
    [HttpPost(Name = "RepositoryConsole_Reveal")]
    [Route("Reveal")]
    [ProducesResponseType<CustomResponse<bool>>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Reveal([FromBody] RepositoryConsoleRequest request, CancellationToken cancellationToken)
    {
        var response = await service.RevealAsync(request, cancellationToken);
        if (!response.Success) return BadRequest(response);
        return Ok(response);
    }
    [HttpGet(Name = "RepositoryConsole_GetTools")]
    [Route("GetTools")]
    [EndpointSummary("List installed Git Bash and PowerShell consoles for a registered repository")]
    [ProducesResponseType<CustomResponse<IReadOnlyList<RepositoryConsoleTool>>>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetTools([FromQuery] RepositoryConsoleRequest request, CancellationToken cancellationToken)
    {
        var response = await service.ToolsAsync(request, cancellationToken);
        if (!response.Success) return BadRequest(response);
        return Ok(response);
    }
    [HttpPost(Name = "RepositoryConsole_Open")]
    [Route("Open")]
    [EndpointSummary("Open a selected installed console in the registered local repository directory")]
    [ProducesResponseType<CustomResponse<bool>>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Open([FromBody] RepositoryConsoleRequest request, CancellationToken cancellationToken)
    {
        var response = await service.OpenAsync(request, cancellationToken);
        if (!response.Success) return BadRequest(response);
        return Ok(response);
    }
}
