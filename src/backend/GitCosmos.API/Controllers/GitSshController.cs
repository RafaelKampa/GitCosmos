using GitCosmos.Application.Interfaces.Services;
using Microsoft.AspNetCore.Mvc;
namespace GitCosmos.API.Controllers;

[ApiController]
[Route("api/[controller]")]
public class GitSshController(IGitSshService keys) : ControllerBase
{
    [HttpGet(Name = "GitSsh_Get")]
    [Route("Get")]
    [EndpointSummary("Discover public SSH keys and report agent availability without reading private key content")]
    public async Task<IActionResult> Get(CancellationToken ct) => Ok(await keys.GetAsync(ct));
    [HttpPost(Name = "GitSsh_Generate")]
    [Route("Generate")]
    [EndpointSummary("Explicitly generate an unencrypted Ed25519 key without replacing any existing key")]
    public async Task<IActionResult> Generate([FromBody] GenerateSshKeyRequest request, CancellationToken ct) => Ok(await keys.GenerateAsync(request, ct));
}
