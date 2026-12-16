namespace GitCosmos.API.Runtime;

public static class RuntimePaths
{
    public static string ContextKey(string context)=>Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(System.Text.Encoding.UTF8.GetBytes(Path.GetFullPath(context).ToUpperInvariant())))[..32];
    public static string SessionDirectory(string context)=>string.Equals(Path.GetFullPath(context),Path.Combine(UserDataDirectory,"gitcosmos.db"),StringComparison.OrdinalIgnoreCase)?UserDataDirectory:Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"GitCosmos","Sessions",ContextKey(context));
    public const string Marker="gitcosmos.distribution.json";
    public static bool Packaged=>File.Exists(Path.Combine(AppContext.BaseDirectory,Marker));
    public static string DataDirectory(string localApplicationData,string? configured=null)
    {
        var path=string.IsNullOrWhiteSpace(configured)?Path.Combine(localApplicationData,"GitCosmos","Data"):configured;
        if(!Path.IsPathFullyQualified(path))throw new InvalidOperationException("GITCOSMOS_DATA_DIR must be an absolute directory.");
        return Path.GetFullPath(path);
    }
    public static string UserDataDirectory=>DataDirectory(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),Environment.GetEnvironmentVariable("GITCOSMOS_DATA_DIR"));
}
