using GitCosmos.Application.Interfaces.Services;
using Microsoft.AspNetCore.Mvc;
namespace GitCosmos.API.Controllers;
[ApiController]
[Route("api/[controller]")]
public class ApplicationSessionController(IApplicationSessionService service):ControllerBase
{
    [HttpGet("Get")]
    public async Task<IActionResult> Get(CancellationToken ct){Response.Headers.CacheControl="no-store";return Ok(await service.GetAsync(ct));}
    [HttpPost("Shutdown")]
    public async Task<IActionResult> Shutdown([FromBody]ShutdownApplicationRequest request,CancellationToken ct)
    {
        var result=await service.ShutdownAsync(request,ct);
        // Finish the response before asking the host to drain and stop. Never kill a PID.
        Response.OnCompleted(service.CompleteShutdownAsync);return Ok(result);
    }
}
