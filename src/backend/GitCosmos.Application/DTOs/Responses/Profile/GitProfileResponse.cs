namespace GitCosmos.Application.DTOs.Responses.Profile;

public record GitProfileResponse(int Id, string Name, string AuthorName, string AuthorEmail, string Authentication, string Host, string Username, string SshKeyPath, string Revision, int? GitAccountId = null);
public record EffectiveGitProfileResponse(int? ProfileId, string Source, string Name, string AuthorName, string AuthorEmail, string Mode, string Fingerprint, int? GitAccountId = null, string AccountName = "");
