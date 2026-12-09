namespace GitCosmos.Application.Interfaces.Git;

public interface IGitSecretStore
{
    string? Read(string key);
    void Write(string key, string secret);
    void Delete(string key);
}
