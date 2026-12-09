namespace GitCosmos.Application.DTOs.Requests.Profile;

public record SaveGitAccountRequest(int Id, string Name, string Provider, string ServerUrl, string Username, string Token = "", string Revision = "")
{
    public override string ToString() => $"GitAccount {Id} ({Provider}): [credential omitted]";
}
