namespace GitCosmos.Application.DTOs.Requests.Repository;

public record QueueOperationItem(ExecuteRepositoryBranchRequest? Execution = null, int? ProfileId = null,
    ExecuteRepositoryEditRequest? Commit = null, LocalFilesRequest? Stash = null);
public record QueueOperationRequest(Guid Id, QueueOperationItem[] Items, int Parallelism = 1);
public record OperationControlRequest(Guid Id, string Action);
public record RepositoryBenchmarkRequest(int RepositoryId, int WorkspaceId = 0, string Level = "summary");
