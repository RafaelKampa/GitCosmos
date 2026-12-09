using System.Diagnostics;
using GitCosmos.Application.DTOs.Responses.Repository;
using GitCosmos.Application.Interfaces.Git;
using GitCosmos.Application.Interfaces.Services;
using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.Common.Localization;
namespace GitCosmos.Infrastructure.Git;

public class RepositoryBenchmarkRunner(IGitProcessRunner runner) : IRepositoryBenchmarkRunner
{
    public async Task<BenchmarkMeasurement[]> MeasureAsync(string path, string level, CancellationToken ct)
    {
        var result = new List<BenchmarkMeasurement>();
        var commands = new (string Name, string[] Args)[] { ("status", ["status", "--porcelain=v1", "-uno"]), ("references", ["for-each-ref", "--format=%(refname)"]), ("history", ["log", "-100", "--format=%H", "--all"]) };
        foreach (var (name, args) in commands)
        {
            var watch = Stopwatch.StartNew(); var response = await runner.RunAsync(path, args, ct); watch.Stop();
            if (response.ExitCode != 0 && name != "history") throw new OperationFailedAppException(LocalizedText.Get("operation.benchmark_failed"));
            if (response.ExitCode != 0) { result.Add(new("historyUnavailable", Math.Round(watch.Elapsed.TotalMilliseconds, 2))); continue; }
            result.Add(new(name, Math.Round(watch.Elapsed.TotalMilliseconds, 2)));
        }
        if (level == "detailed") result.Add(new("total", result.Sum(item => item.Milliseconds)));
        return result.ToArray();
    }
}
