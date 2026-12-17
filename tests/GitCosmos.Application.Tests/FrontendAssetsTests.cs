using GitCosmos.API.Runtime;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
namespace GitCosmos.Application.Tests;

public class FrontendAssetsTests
{
    [Fact]
    public void UpdatingTheEntryDocumentChangesTheLaunchUrlWithoutResettingTheBrowserProfile()
    {
        var root=Path.Combine(Path.GetTempPath(),"GitCosmos-assets-"+Guid.NewGuid());
        Directory.CreateDirectory(root);
        try
        {
            Assert.Equal("unavailable",FrontendAssets.BuildId(root));
            File.WriteAllText(Path.Combine(root,"index.html"),"<script src='/assets/old.js'></script>");
            var profile=Path.Combine(root,"Browser" );
            var browser=Path.Combine(root,"msedge.exe");
            var first=AppWindowLauncher.BuildManaged("http://127.0.0.1:5210",browser,profile,root);
            var repeated=AppWindowLauncher.BuildManaged("http://127.0.0.1:5210/",browser,profile,root);
            Assert.Equal(first.ArgumentList[0],repeated.ArgumentList[0]);
            Assert.Matches(@"^--app=http://127\.0\.0\.1:5210/\?build=[A-F0-9]{16}$",first.ArgumentList[0]);
            File.WriteAllText(Path.Combine(root,"index.html"),"<script src='/assets/new.js'></script>");
            var updated=AppWindowLauncher.BuildManaged("http://127.0.0.1:5210",browser,profile,root);
            Assert.NotEqual(first.ArgumentList[0],updated.ArgumentList[0]);
            Assert.Equal(first.ArgumentList.Skip(1),updated.ArgumentList.Skip(1));
            Assert.Contains("--user-data-dir="+profile,updated.ArgumentList);
            Assert.False(Directory.Exists(profile));
            Assert.Throws<InvalidOperationException>(()=>AppWindowLauncher.BuildManaged("http://127.0.0.1:5210/?arbitrary=1",browser,profile,root));
        }
        finally{Directory.Delete(root,true);}
    }

    [Fact]
    public async Task EntryHtmlIsNotStoredForDefaultDocumentsOrDeepSpaRoutes()
    {
        var root=Path.Combine(Path.GetTempPath(),"GitCosmos-entry-"+Guid.NewGuid());
        var webRoot=Path.Combine(root,"wwwroot");Directory.CreateDirectory(webRoot);
        File.WriteAllText(Path.Combine(webRoot,"index.html"),"<!doctype html><title>current frontend</title>");
        File.WriteAllText(Path.Combine(webRoot,"asset.js"),"current asset");
        try
        {
            var builder=WebApplication.CreateBuilder(new WebApplicationOptions{ContentRootPath=root,WebRootPath=webRoot});
            builder.WebHost.UseUrls("http://127.0.0.1:0");
            await using var app=builder.Build();var runtime=new LocalApplicationRuntime();runtime.Attach(app);
            app.UseDefaultFiles();app.UseStaticFiles(FrontendAssets.Options());app.MapFallbackToFile("index.html",FrontendAssets.Options());
            await app.StartAsync();
            try
            {
                using var client=new HttpClient{BaseAddress=new Uri(runtime.Url),Timeout=TimeSpan.FromSeconds(5)};
                foreach(var path in new[]{"/?build=old","/index.html","/workspaces/1/repositories/2"})
                {
                    using var response=await client.GetAsync(path);response.EnsureSuccessStatusCode();
                    Assert.True(response.Headers.CacheControl!.NoStore);
                    Assert.Equal(TimeSpan.Zero,response.Headers.CacheControl.MaxAge);
                    Assert.Contains("current frontend",await response.Content.ReadAsStringAsync());
                }
                using var asset=await client.GetAsync("/asset.js");asset.EnsureSuccessStatusCode();
                Assert.Null(asset.Headers.CacheControl);Assert.Equal("current asset",await asset.Content.ReadAsStringAsync());
            }
            finally{await app.StopAsync();}
        }
        finally{Directory.Delete(root,true);}
    }
}
