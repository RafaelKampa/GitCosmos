using GitCosmos.Application.Common;
using GitCosmos.Application.DTOs.Requests.Repository;
using GitCosmos.Application.DTOs.Responses.Repository;
using GitCosmos.Application.Interfaces.Services;
using Microsoft.AspNetCore.Mvc;
namespace GitCosmos.API.Controllers;

[ApiController]
[Route("api/[controller]")]
public class OperationsController(IOperationService operations) : ControllerBase
{
    [HttpPost(Name = "Operations_Start")][Route("Start")]
    [ProducesResponseType<CustomResponse<OperationSnapshot>>(StatusCodes.Status200OK)]
    public async Task<IActionResult> Start([FromBody] QueueOperationRequest request, CancellationToken ct) => Ok(await operations.StartAsync(request, ct));
    [HttpGet(Name = "Operations_Get")][Route("Get")]
    [ProducesResponseType<CustomResponse<OperationSnapshot>>(StatusCodes.Status200OK)]
    public async Task<IActionResult> Get([FromQuery] Guid id, CancellationToken ct) => Ok(await operations.GetAsync(id, ct));
    [HttpGet(Name = "Operations_List")][Route("List")]
    [ProducesResponseType<CustomResponse<IReadOnlyList<OperationSnapshot>>>(StatusCodes.Status200OK)]
    public async Task<IActionResult> List([FromQuery] int page = 1, CancellationToken ct = default) => Ok(await operations.ListAsync(page, ct));
    [HttpPost(Name = "Operations_Control")][Route("Control")]
    [ProducesResponseType<CustomResponse<OperationSnapshot>>(StatusCodes.Status200OK)]
    public async Task<IActionResult> Control([FromBody] OperationControlRequest request, CancellationToken ct) => Ok(await operations.ControlAsync(request, ct));
    [HttpPost(Name = "Operations_Benchmark")][Route("Benchmark")]
    [ProducesResponseType<CustomResponse<RepositoryBenchmark>>(StatusCodes.Status200OK)]
    public async Task<IActionResult> Benchmark([FromBody] RepositoryBenchmarkRequest request, CancellationToken ct) => Ok(await operations.BenchmarkAsync(request, ct));
}
