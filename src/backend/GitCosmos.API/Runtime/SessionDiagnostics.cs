namespace GitCosmos.API.Runtime;
public sealed class SessionDiagnostics(string directory)
{
    private readonly object gate=new();
    public void Record(string code)
    {
        lock(gate)
        {
            try{File.AppendAllText(Path.Combine(directory,"desktop-session.log"),DateTimeOffset.UtcNow.ToString("O")+" "+code+Environment.NewLine);}
            catch(IOException){}catch(UnauthorizedAccessException){}
        }
    }
}
