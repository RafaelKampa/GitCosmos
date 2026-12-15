namespace GitCosmos.Application.DTOs.Responses.Statistics;
public record StatisticsMonth(string Month,int Commits);
public record StatisticsContributor(string Key,string Name,string Email,int Commits,double Participation);
public record StatisticsRepository(int RepositoryId,string Name,string ReferenceSha,int Commits,string? Error);
public record StatisticsResponse(int TotalCommits,int SharedCommits,IReadOnlyList<StatisticsMonth> Months,IReadOnlyList<StatisticsContributor> Contributors,IReadOnlyList<StatisticsRepository> Repositories);
