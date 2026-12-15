using GitCosmos.Application.Common;
using GitCosmos.Application.DTOs.Requests.Statistics;
using GitCosmos.Application.DTOs.Responses.Statistics;
using GitCosmos.Application.Interfaces.Git;
using GitCosmos.Application.Interfaces.Services;
using GitCosmos.Application.UseCases.Statistics;
using GitCosmos.Domain.Interfaces.Repositories;
namespace GitCosmos.Application.Services;
public class RepositoryStatisticsService(IRepositoryCatalogRepository catalog,IWorkspaceRepository workspaces,IRepositoryLinkRepository links,IRepositoryStatisticsReader reader):IRepositoryStatisticsService
{
 private readonly RepositoryStatisticsUseCase useCase=new(catalog,workspaces,links,reader);
 public Task<CustomResponse<StatisticsResponse>> GetAsync(StatisticsRequest request,CancellationToken ct)=>useCase.GetAsync(request,ct);
 public Task<CustomResponse<StatisticsTree>> TreeAsync(StatisticsTreeRequest request,CancellationToken ct)=>useCase.TreeAsync(request,ct);
}
