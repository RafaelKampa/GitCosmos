using GitCosmos.Application.Common;
using GitCosmos.Application.DTOs.Requests.Repository;
namespace GitCosmos.Application.Interfaces.Services;

public interface IRepositoryInitializationService { Task<CustomResponse<int>> InitializeAsync(InitializeRepositoryRequest request, CancellationToken ct = default); }
