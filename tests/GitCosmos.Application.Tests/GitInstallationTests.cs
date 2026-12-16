using GitCosmos.API.Controllers;
using GitCosmos.API.Services;
using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.Interfaces.Repositories;
using GitCosmos.Application.Services;
using GitCosmos.Domain.Entities;
using GitCosmos.Infrastructure.Data;
using GitCosmos.Infrastructure.Git;
using GitCosmos.Infrastructure.Repositories;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Moq;
namespace GitCosmos.Application.Tests;

public class GitInstallationTests
{
    [Theory]
    [InlineData("git version 2.38.0.windows.1",true)]
    [InlineData("git version 3.0.1",true)]
    [InlineData("git version 2.37.9",false)]
    [InlineData("not git",false)]
    [InlineData("git version 99999999999999999.0",false)]
    public void RequiresSupportedGit(string version,bool supported)=>Assert.Equal(supported,GitExecutableSelection.Supported(version));

    [Fact]
    public async Task ValidatesBeforePersistingAndPreservesCancellation()
    {
        var repository=new Mock<IGitInstallationRepository>();
        repository.Setup(r=>r.GetAsync(It.IsAny<CancellationToken>())).ReturnsAsync(new GitInstallationSettings("",new("git","2.50",true),[]));
        repository.Setup(r=>r.ValidateAsync(It.IsAny<string>(),It.IsAny<CancellationToken>())).ReturnsAsync((string path,CancellationToken _) =>new GitInstallation(path,"2.50",true));
        var service=new GitInstallationService(repository.Object);var controller=new GitInstallationController(service);
        Assert.IsType<OkObjectResult>(await controller.Get(default));Assert.IsType<OkObjectResult>(await controller.Validate(new(" git.exe "),default));Assert.IsType<OkObjectResult>(await controller.Save(new(" git.exe "),default));
        repository.Verify(r=>r.SaveAsync("git.exe",default),Times.Once);
        foreach(var path in new[]{null!,"bad\0path",new string('a',2001)})await Assert.ThrowsAsync<ValidationAppException>(()=>service.SaveAsync(new(path),default));
        repository.Setup(r=>r.ValidateAsync("missing",default)).ReturnsAsync(new GitInstallation("missing","",false));
        await Assert.ThrowsAsync<ValidationAppException>(()=>service.SaveAsync(new("missing"),default));repository.Verify(r=>r.SaveAsync("missing",default),Times.Never);
        using var cancellation=new CancellationTokenSource();cancellation.Cancel();repository.Setup(r=>r.GetAsync(cancellation.Token)).ThrowsAsync(new OperationCanceledException(cancellation.Token));await Assert.ThrowsAsync<OperationCanceledException>(()=>service.GetAsync(cancellation.Token));
        var services=new ServiceCollection();services.AddSingleton(repository.Object);using var provider=services.BuildServiceProvider();var warmup=new GitInstallationWarmup(provider.GetRequiredService<IServiceScopeFactory>());await warmup.StartAsync(default);await warmup.StopAsync(default);
    }

    private sealed class Discovery:GitExecutableSelection
    {
        public string[] Paths=["first","second"];
        public HashSet<string> Available=["first","second"];
        public override IEnumerable<string> Candidates()=>Paths;
        public override Task<GitInstallation> ProbeAsync(string path,CancellationToken ct){ct.ThrowIfCancellationRequested();return Task.FromResult(new GitInstallation(path,"2.50",Available.Contains(path)));}
    }
    [Fact]
    public async Task StoresSelectionWithoutChangingRunningOperationsOrOtherPreferences()
    {
        await using var connection=new SqliteConnection("Data Source=:memory:");await connection.OpenAsync();await using var db=new GitCosmosDbContext(new DbContextOptionsBuilder<GitCosmosDbContext>().UseSqlite(connection).Options);await db.Database.EnsureCreatedAsync();
        var selection=new Discovery();var repository=new GitInstallationRepository(db,selection);
        Assert.Equal("first",(await repository.GetAsync(default)).Active.Path);Assert.Equal("first",selection.Executable);
        db.DesktopPreferences.Add(new DesktopPreferences{Json="{\"UserPreferences\":{\"showTabs\":false}}"});await db.SaveChangesAsync();
        await repository.SaveAsync("second",default);var result=await repository.GetAsync(default);Assert.Equal("second",result.SelectedPath);Assert.Equal("first",result.Active.Path);Assert.True(result.RestartRequired);Assert.Contains("showTabs",(await db.DesktopPreferences.SingleAsync()).Json);
        var tools=new ApplicationSettingsRepository(db,Mock.Of<GitCosmos.Application.Interfaces.Git.IGitGlobalIdentity>(),Mock.Of<GitCosmos.Application.Interfaces.Git.IBoundedGitProcessRunner>());await tools.SaveAsync(new DesktopToolSettings(),default);Assert.Equal("second",(await repository.GetAsync(default)).SelectedPath);
        selection.Paths=["second"];Assert.Contains((await repository.GetAsync(default)).Installations,item=>item.Path=="first");
        var restarted=new Discovery();Assert.Equal("second",(await new GitInstallationRepository(db,restarted).GetAsync(default)).Active.Path);
        await repository.SaveAsync("missing",default);var unavailable=await new GitInstallationRepository(db,new Discovery()).GetAsync(default);Assert.False(unavailable.Active.Available);Assert.False(unavailable.RestartRequired);Assert.Equal("missing",unavailable.SelectedPath);
        Assert.False((await repository.ValidateAsync("missing",default)).Available);Assert.True((await repository.ValidateAsync("",default)).Available);
        selection.Available.Clear();Assert.False((await repository.ValidateAsync("",default)).Available);
        await repository.SaveAsync("",default);Assert.Equal("",(await repository.GetAsync(default)).SelectedPath);
        var empty=new Discovery{Paths=[]};var emptyRepository=new GitInstallationRepository(db,empty);Assert.False((await emptyRepository.GetAsync(default)).Active.Available);Assert.Throws<OperationFailedAppException>(()=>empty.Executable);
        var fallback=new GitExecutableSelection();Assert.Equal("git",fallback.Executable);fallback.Initialize("custom");fallback.Initialize("other");Assert.Equal("custom",fallback.Executable);
    }
    [Fact]
    public async Task RejectsNonGitPathsAndFindsOnlyExistingAbsoluteCandidates()
    {
        var discovery=new GitExecutableSelection();foreach(var path in new[]{"git","relative/git.exe",Path.Combine(Path.GetTempPath(),"other.exe"),Path.Combine(Path.GetTempPath(),Guid.NewGuid().ToString(),"git.exe")})Assert.False((await discovery.ProbeAsync(path,default)).Available);
        Assert.All(discovery.Candidates(),path=>{Assert.True(Path.IsPathFullyQualified(path));Assert.True(File.Exists(path));});
        var candidate=discovery.Candidates().FirstOrDefault();Assert.NotNull(candidate);Assert.True((await discovery.ProbeAsync(candidate,default)).Available);await Assert.ThrowsAnyAsync<OperationCanceledException>(()=>discovery.ProbeAsync(candidate,new CancellationToken(true)));
        var root=Path.Combine(Path.GetTempPath(),"GitCosmos-Probe-"+Guid.NewGuid());Directory.CreateDirectory(root);var invalid=Path.Combine(root,OperatingSystem.IsWindows()?"git.exe":"git");try{await File.WriteAllTextAsync(invalid,"");Assert.False((await discovery.ProbeAsync(invalid,default)).Available);}finally{Directory.Delete(root,true);}
    }
    [Fact]
    public async Task AllExecutorsResolveTheSelectedBinaryAtInvocationTime()
    {
        var selected=new GitExecutableSelection();selected.Initialize("");var root=Path.GetTempPath();
        await Assert.ThrowsAsync<OperationFailedAppException>(()=>new GitMutationRunner(selected).RunAsync(root,["--version"]));
        await Assert.ThrowsAsync<OperationFailedAppException>(()=>new GitCloneRunner(selected).CloneAsync("unused",Path.Combine(root,"not-created-"+Guid.NewGuid())));
        await Assert.ThrowsAsync<OperationFailedAppException>(()=>new GitProcessRunner(()=>selected.Executable,TimeSpan.FromSeconds(2)).RunAsync(root,["--version"]));
        await Assert.ThrowsAsync<OperationFailedAppException>(()=>new GitBlobReader(()=>selected.Executable,TimeSpan.FromSeconds(2)).ReadAsync(root,new string('a',40),default));
        var valid=new GitExecutableSelection();valid.Initialize(valid.Candidates().First());var result=await new GitMutationRunner(valid).RunAsync(root,["--version"]);Assert.Equal(0,result.ExitCode);Assert.Contains("git version",result.Output);
    }
}
