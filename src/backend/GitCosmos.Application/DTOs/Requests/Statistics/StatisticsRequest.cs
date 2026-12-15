namespace GitCosmos.Application.DTOs.Requests.Statistics;
public record StatisticsRequest(int RepositoryId,int WorkspaceId,DateOnly From,DateOnly To,string Reference="HEAD",string Author="");
public record StatisticsTreeRequest(int RepositoryId,int WorkspaceId,string Reference="HEAD",string Path="");
