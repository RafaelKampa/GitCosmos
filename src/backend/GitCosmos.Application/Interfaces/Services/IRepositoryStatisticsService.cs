using GitCosmos.Application.Common;
using GitCosmos.Application.DTOs.Requests.Statistics;
using GitCosmos.Application.DTOs.Responses.Statistics;
using GitCosmos.Application.Interfaces.Git;
namespace GitCosmos.Application.Interfaces.Services;
public interface IRepositoryStatisticsService
{
 Task<CustomResponse<StatisticsResponse>> GetAsync(StatisticsRequest request,CancellationToken ct);
 Task<CustomResponse<StatisticsTree>> TreeAsync(StatisticsTreeRequest request,CancellationToken ct);
}
