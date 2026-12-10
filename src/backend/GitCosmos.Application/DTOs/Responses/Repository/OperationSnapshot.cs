namespace GitCosmos.Application.DTOs.Responses.Repository;

// Only safe metadata is durable/broadcast. Never persist request tokens, URLs, paths or Git output.
public record OperationItemSnapshot(int Position, int RepositoryId, int WorkspaceId, string Name, string Operation,
    string State, string Profile, string Code, DateTimeOffset? StartedAt = null, DateTimeOffset? FinishedAt = null,
    [property: global::System.Text.Json.Serialization.JsonIgnore(Condition = global::System.Text.Json.Serialization.JsonIgnoreCondition.WhenWritingNull)] string? Diagnostic = null,
    string? ResultSha = null);
public record OperationSnapshot(Guid Id, long Revision, string State, DateTimeOffset CreatedAt,
    DateTimeOffset? FinishedAt, int Parallelism, OperationItemSnapshot[] Items);
public record BenchmarkMeasurement(string Name, double Milliseconds);
public record RepositoryBenchmark(int RepositoryId, DateTimeOffset MeasuredAt, string Level, BenchmarkMeasurement[] Measurements);
