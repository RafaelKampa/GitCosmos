namespace GitCosmos.Application.Interfaces.FileSystem;
public record RepositoryConsoleTool(string Id, string Name);
public interface IRepositoryConsole
{
    IReadOnlyList<RepositoryConsoleTool> Tools();
    void Open(string root, string tool);
    void Reveal(string root);
}
