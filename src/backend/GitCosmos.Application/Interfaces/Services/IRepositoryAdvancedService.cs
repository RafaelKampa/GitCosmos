using GitCosmos.Application.Common;
using GitCosmos.Application.DTOs.Requests.Repository;
using GitCosmos.Application.Interfaces.Git;
namespace GitCosmos.Application.Interfaces.Services;
public interface IRepositoryAdvancedService
{
    Task<CustomResponse<AdvancedInfo>> ReadAsync(RepositoryAdvancedRequest request, CancellationToken ct);
    Task<CustomResponse<AdvancedPlan>> PrepareAsync(RepositoryAdvancedRequest request, CancellationToken ct);
    Task<CustomResponse<AdvancedResult>> ExecuteAsync(ExecuteRepositoryAdvancedRequest request, CancellationToken ct);
}
