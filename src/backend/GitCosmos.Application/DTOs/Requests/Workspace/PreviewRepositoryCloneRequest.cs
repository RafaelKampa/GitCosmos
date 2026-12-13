namespace GitCosmos.Application.DTOs.Requests.Workspace;

public record PreviewRepositoryCloneRequest(int WorkspaceId, string RemoteUrl, string ParentPath, int? ProfileId = null, string Branch = "", bool IncludeSubmodules = false);
public record CloneWorkspaceRepositoryRequest(int WorkspaceId, string RemoteUrl, string ParentPath, string DestinationPath, int? ProfileId = null, string Branch = "", bool IncludeSubmodules = false);
