using Xunit;

// MSBuild -m:1 does not limit xUnit collections. Real-Git fixtures launch many
// processes; running test classes together can exhaust their validation budget
// under coverage instrumentation. Explicit concurrency inside a test is retained.
[assembly: CollectionBehavior(DisableTestParallelization = true, MaxParallelThreads = 1)]
