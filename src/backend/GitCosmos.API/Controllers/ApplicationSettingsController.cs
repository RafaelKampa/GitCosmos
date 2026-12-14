using GitCosmos.Application.Interfaces.Repositories;
using GitCosmos.Application.Interfaces.Services;
using Microsoft.AspNetCore.Mvc;
namespace GitCosmos.API.Controllers;
[ApiController]
[Route("api/[controller]")]
public class ApplicationSettingsController(IApplicationSettingsService service):ControllerBase
{
 [HttpGet("Get")]
 public async Task<IActionResult> Get(CancellationToken ct)=>Ok(await service.GetAsync(ct));
 [HttpPost("SaveTools")]
 public async Task<IActionResult> SaveTools([FromBody]DesktopToolSettings value,CancellationToken ct)=>Ok(await service.SaveToolsAsync(value,ct));
 [HttpPost("SaveIdentity")]
 public async Task<IActionResult> SaveIdentity([FromBody]GlobalIdentitySettings value,CancellationToken ct)=>Ok(await service.SaveIdentityAsync(value,ct));
 [HttpGet("GetPreferences")]
 public async Task<IActionResult> GetPreferences(CancellationToken ct)=>Ok(await service.GetPreferencesAsync(ct));
 [HttpPost("SavePreferences")]
 public async Task<IActionResult> SavePreferences([FromBody]UserInterfacePreferences value,CancellationToken ct)=>Ok(await service.SavePreferencesAsync(value,ct));
}
