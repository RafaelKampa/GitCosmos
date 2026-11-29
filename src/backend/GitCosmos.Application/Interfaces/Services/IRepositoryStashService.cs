using GitCosmos.Application.Common;
using GitCosmos.Application.DTOs.Requests.Repository;
using GitCosmos.Application.Interfaces.Git;
namespace GitCosmos.Application.Interfaces.Services;
public interface IRepositoryStashService
{
    Task<CustomResponse<GitStashList>> ReadAsync(RepositoryStashRequest request, CancellationToken ct);
    Task<CustomResponse<IReadOnlyList<GitStashFile>>> ReadFilesAsync(RepositoryStashFilesRequest request, CancellationToken ct);
}
