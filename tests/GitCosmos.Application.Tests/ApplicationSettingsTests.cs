using GitCosmos.API.Controllers;
using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.Interfaces.Git;
using GitCosmos.Application.Interfaces.Repositories;
using GitCosmos.Application.Services;
using GitCosmos.Infrastructure.Data;
using GitCosmos.Infrastructure.Repositories;
using GitCosmos.Infrastructure.FileSystem;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Moq;
namespace GitCosmos.Application.Tests;
public class ApplicationSettingsTests
{
 [Fact]
 public void SignedOffIsAnExplicitCommitArgument()
 {
  var request=new GitCosmos.Application.DTOs.Requests.Repository.RepositoryEditRequest(1,0,"commit",[],"Subject",SignedOff:true);
  Assert.Contains("--signoff",GitCosmos.Infrastructure.Git.RepositoryCommandArguments.Edit(request,[],"head"));
  Assert.DoesNotContain("--signoff",GitCosmos.Infrastructure.Git.RepositoryCommandArguments.Edit(request with{SignedOff=false},[],"head"));
 }
 [Fact]
 public async Task PersistsOnlyDesktopToolsAndExplicitlyWritesGlobalIdentityThroughGit()
 {
  await using var connection=new SqliteConnection("Data Source=:memory:");await connection.OpenAsync();
  await using var db=new GitCosmosDbContext(new DbContextOptionsBuilder<GitCosmosDbContext>().UseSqlite(connection).Options);await db.Database.EnsureCreatedAsync();
  var identity=new Mock<IGitGlobalIdentity>();identity.Setup(x=>x.ReadAsync(It.IsAny<CancellationToken>())).ReturnsAsync(("User","user@example.com"));
  var runner=new Mock<IBoundedGitProcessRunner>();runner.Setup(x=>x.RunLimitedAsync(It.IsAny<string>(),It.IsAny<IReadOnlyList<string>>(),It.IsAny<int>(),It.IsAny<CancellationToken>())).ReturnsAsync(new LimitedGitOutput(0,"",false));
  var repository=new ApplicationSettingsRepository(db,identity.Object,runner.Object);Assert.Equal(new DesktopToolSettings(),await repository.GetAsync(default));Assert.Null(repository.Get("diff"));
  var value=new DesktopToolSettings(new("C:/diff.exe",["{left}","{right}"]),new("C:/merge.exe",["{result}"]),new("C:/shell.exe",[]));
  await repository.SaveAsync(value,default);var stored=await repository.GetAsync(default);Assert.Equal(value.Diff!.Path,stored.Diff!.Path);Assert.Equal(value.Merge!.Path,repository.Get("merge")!.Path);Assert.Equal(value.Shell!.Path,repository.Get("shell")!.Path);Assert.Null(repository.Get("invalid"));
  await repository.SaveAsync(new(),default);Assert.Null(repository.Get("diff"));Assert.Equal(new GlobalIdentitySettings("User","user@example.com"),await repository.ReadIdentityAsync(default));
  await repository.WriteIdentityAsync(new("Explicit","explicit@example.com"),default);runner.Verify(x=>x.RunLimitedAsync(It.IsAny<string>(),It.Is<IReadOnlyList<string>>(args=>args.Contains("user.name")&&args.Contains("Explicit")),2000,It.IsAny<CancellationToken>()),Times.Once);
  runner.Setup(x=>x.RunLimitedAsync(It.IsAny<string>(),It.IsAny<IReadOnlyList<string>>(),It.IsAny<int>(),It.IsAny<CancellationToken>())).ReturnsAsync(new LimitedGitOutput(1,"error",false));await Assert.ThrowsAnyAsync<Exception>(()=>repository.WriteIdentityAsync(new("User","user@example.com"),default));
 }
 [Fact]
 public async Task ServiceAndControllerValidateInputsBeforeSaving()
 {
  var repository=new Mock<IApplicationSettingsRepository>();repository.Setup(x=>x.ReadIdentityAsync(It.IsAny<CancellationToken>())).ReturnsAsync(new GlobalIdentitySettings("User","user@example.com"));repository.Setup(x=>x.GetAsync(It.IsAny<CancellationToken>())).ReturnsAsync(new DesktopToolSettings());
  var service=new ApplicationSettingsService(repository.Object);var controller=new ApplicationSettingsController(service);
  Assert.IsType<OkObjectResult>(await controller.Get(default));Assert.IsType<OkObjectResult>(await controller.SaveIdentity(new("User","user@example.com"),default));Assert.IsType<OkObjectResult>(await controller.SaveTools(new(),default));
  foreach(var invalid in new[]{new GlobalIdentitySettings("","user@example.com"),new("a\n","user@example.com"),new("a","bad"),new(new string('a',201),"user@example.com"),new("a",new string('a',260)+"@example.com")})await Assert.ThrowsAsync<ValidationAppException>(()=>service.SaveIdentityAsync(invalid,default));
  foreach(var invalid in new[]{new ConfiguredTool("relative.exe",[]),new("C:/missing.exe",[]),new("C:/file.cmd",[])})await Assert.ThrowsAsync<ValidationAppException>(()=>service.SaveToolsAsync(new(invalid),default));
  var path=Path.Combine(Path.GetTempPath(),"GitCosmos-Settings-"+Guid.NewGuid()+".exe");await File.WriteAllTextAsync(path,"");
  try{Assert.True((await service.SaveToolsAsync(new(new(path,["{left}","{right}"])),default)).Success);foreach(var args in new[]{new[]{"bad\0"},new[]{"bad\n"},new[]{"bad\r"},new[]{new string('a',2001)},Enumerable.Repeat("x",21).ToArray()})await Assert.ThrowsAsync<ValidationAppException>(()=>service.SaveToolsAsync(new(new(path,args)),default));}finally{File.Delete(path);}
 }
 private class Desktop(IConfiguredTools configured):CommitFileDesktop(configured)
 {
  public readonly List<System.Diagnostics.ProcessStartInfo> Started=[];
  protected override bool SupportsDesktop=>true;
  protected override bool Exists(string path)=>path.EndsWith(".exe",StringComparison.OrdinalIgnoreCase);
  protected override System.Diagnostics.Process? Start(System.Diagnostics.ProcessStartInfo info){Started.Add(info);return System.Diagnostics.Process.GetCurrentProcess();}
 }
 [Fact]
 public void LaunchesConfiguredToolsWithSeparateArgumentsAndPreservesTheMergeResultPath()
 {
  var tools=new Mock<IConfiguredTools>();tools.Setup(x=>x.Get("diff")).Returns(new ConfiguredTool("C:/tool.exe",["{left}","{right}"]));tools.Setup(x=>x.Get("merge")).Returns(new ConfiguredTool("C:/tool.exe",["{base}","{left}","{right}","{result}"]));var desktop=new Desktop(tools.Object);
  Assert.Contains(desktop.Tools(),tool=>tool.Id=="configured");desktop.Diff("configured","code.cs",[1],[2]);Assert.Equal(2,desktop.Started[0].ArgumentList.Count);Assert.False(desktop.Started[0].UseShellExecute);
  var path=Path.GetTempFileName();try{desktop.Merge("configured",path,[1],[2],[3]);Assert.Equal(path,desktop.Started[1].ArgumentList[3]);}finally{File.Delete(path);}
  tools.Setup(x=>x.Get("diff")).Returns((ConfiguredTool?)null);Assert.Throws<OperationFailedAppException>(()=>desktop.Diff("configured","code.cs",[],[]));
 }
}
