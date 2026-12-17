using System.Security.Cryptography;
namespace GitCosmos.API.Runtime;

public static class FrontendAssets
{
    public static string BuildId(string webRoot)
    {
        var path=Path.Combine(webRoot,"index.html");
        if(!File.Exists(path))return "unavailable";
        using var stream=File.OpenRead(path);
        return Convert.ToHexString(SHA256.HashData(stream))[..16];
    }

    public static StaticFileOptions Options()=>new()
    {
        OnPrepareResponse=context=>
        {
            // Entry HTML selects the hashed assets of this build. Never reuse an
            // earlier entry document after an installation update or SPA reload.
            if(context.File.Name.Equals("index.html",StringComparison.OrdinalIgnoreCase))
                context.Context.Response.Headers.CacheControl="no-store, max-age=0";
        }
    };
}
