using GitCosmos.Application.Interfaces.Repositories;
using GitCosmos.Application.Interfaces.Services;
using Microsoft.AspNetCore.Mvc;
namespace GitCosmos.API.Controllers;
[ApiController]
[Route("api/[controller]")]
public class GitInstallationController(IGitInstallationService service):ControllerBase
{
    [HttpGet("Get")]
    public async Task<IActionResult> Get(CancellationToken ct)=>Ok(await service.GetAsync(ct));
    [HttpPost("Validate")]
    public async Task<IActionResult> Validate([FromBody]SelectGitInstallationRequest request,CancellationToken ct)=>Ok(await service.ValidateAsync(request,ct));
    [HttpPost("Save")]
    public async Task<IActionResult> Save([FromBody]SelectGitInstallationRequest request,CancellationToken ct)=>Ok(await service.SaveAsync(request,ct));
}
