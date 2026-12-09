using GitCosmos.Application.DTOs.Requests.Profile;
using GitCosmos.Application.Interfaces.Services;
using Microsoft.AspNetCore.Mvc;
namespace GitCosmos.API.Controllers;

[ApiController]
[Route("api/[controller]")]
public class GitAccountController(IGitAccountService accounts) : ControllerBase
{
    [HttpGet(Name = "GitAccount_GetAll")]
    [Route("GetAll")]
    [EndpointSummary("List account metadata without secrets")]
    public async Task<IActionResult> GetAll(CancellationToken ct) => Ok(await accounts.GetAllAsync(ct));
    [HttpPost(Name = "GitAccount_Save")]
    [Route("Save")]
    [EndpointSummary("Validate an account token and store it in the Windows credential vault")]
    public async Task<IActionResult> Save([FromBody] SaveGitAccountRequest request, CancellationToken ct) => Ok(await accounts.SaveAsync(request, ct));
    [HttpDelete(Name = "GitAccount_Disconnect")]
    [Route("Disconnect")]
    [EndpointSummary("Disconnect locally without revoking the provider token or changing profile bindings")]
    public async Task<IActionResult> Disconnect([FromQuery] int id, [FromQuery] string revision, CancellationToken ct) => Ok(await accounts.DisconnectAsync(id, revision, ct));
    [HttpDelete(Name = "GitAccount_Delete")]
    [Route("Delete")]
    [EndpointSummary("Remove an unused local account registration without revoking the provider token")]
    public async Task<IActionResult> Delete([FromQuery] int id, [FromQuery] string revision, CancellationToken ct) => Ok(await accounts.DeleteAsync(id, revision, ct));
    [HttpPost(Name = "GitAccount_Test")]
    [Route("Test")]
    public async Task<IActionResult> Test([FromQuery] int id, CancellationToken ct) => Ok(await accounts.TestAsync(id, ct));
    [HttpGet(Name = "GitAccount_ConnectionStatus")]
    [Route("ConnectionStatus")]
    [EndpointSummary("Read-only account health check for optional background notifications; does not run Git or refresh repository pages")]
    public async Task<IActionResult> ConnectionStatus([FromQuery] int id, CancellationToken ct) => Ok(await accounts.TestAsync(id, ct));
    [HttpGet(Name = "GitAccount_Repositories")]
    [Route("Repositories")]
    public async Task<IActionResult> Repositories([FromQuery] int id, [FromQuery] int page = 1, CancellationToken ct = default) => Ok(await accounts.GetRepositoriesAsync(id, page, ct));
}
