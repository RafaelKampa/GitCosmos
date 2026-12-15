using GitCosmos.Application.DTOs.Requests.Statistics;
using GitCosmos.Application.Interfaces.Services;
using Microsoft.AspNetCore.Mvc;
namespace GitCosmos.API.Controllers;
[ApiController]
[Route("api/[controller]")]
public class RepositoryStatisticsController(IRepositoryStatisticsService service):ControllerBase
{
 [HttpGet("Get")]
 public async Task<IActionResult> Get([FromQuery]StatisticsRequest request,CancellationToken ct)=>Ok(await service.GetAsync(request,ct));
 [HttpGet("Tree")]
 public async Task<IActionResult> Tree([FromQuery]StatisticsTreeRequest request,CancellationToken ct)=>Ok(await service.TreeAsync(request,ct));
}
