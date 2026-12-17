using System.Text.Json;
using GitCosmos.API.Controllers;
using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.Interfaces.Git;
using GitCosmos.Application.Interfaces.Repositories;
using GitCosmos.Application.Services;
using GitCosmos.Domain.Entities;
using GitCosmos.Infrastructure.Data;
using GitCosmos.Infrastructure.Repositories;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Moq;
namespace GitCosmos.Application.Tests;
public class UserPreferencesTests
{
 [Theory]
 [InlineData(true)]
 [InlineData(false)]
 public async Task AcceptsExplicitStartupFetchWithoutRequiringPeriodicFetch(bool enabled)
 {
  var repository=new Mock<IApplicationSettingsRepository>();
  var value=new UserInterfacePreferences{Scopes=Scope("fetchOnStartup",enabled?"true":"false")};
  await new ApplicationSettingsService(repository.Object).SavePreferencesAsync(value,default);
  repository.Verify(x=>x.SavePreferencesAsync(value,default),Times.Once);
 }
 private static Dictionary<string,Dictionary<string,JsonElement>> Scope(string key,string json)=>new(){["global"]=new(){[key]=JsonSerializer.Deserialize<JsonElement>(json)}};
 [Fact]
 public async Task LegacyNullSettingsAreReadAsDefaultsAndCanBeReplacedWithoutLosingNewPreferences()
 {
  using var connection=new SqliteConnection("Data Source=:memory:");await connection.OpenAsync();await using var db=new GitCosmosDbContext(new DbContextOptionsBuilder<GitCosmosDbContext>().UseSqlite(connection).Options);await db.Database.EnsureCreatedAsync();
  db.DesktopPreferences.Add(new DesktopPreferences{Json="null"});await db.SaveChangesAsync();var repository=new ApplicationSettingsRepository(db,Mock.Of<IGitGlobalIdentity>(),Mock.Of<IBoundedGitProcessRunner>());
  Assert.Equal(new DesktopToolSettings(),await repository.GetAsync(default));Assert.Null(repository.Get("diff"));Assert.Null(await repository.GetPreferencesAsync(default));
  await repository.SavePreferencesAsync(new(){AutoExpandGroups=["tags"]},default);Assert.Equal(["tags"],(await repository.GetPreferencesAsync(default))!.AutoExpandGroups);
  (await db.DesktopPreferences.SingleAsync()).Json="null";await db.SaveChangesAsync();
  await repository.SaveAsync(new(),default);Assert.Null(await repository.GetPreferencesAsync(default));
  await repository.SavePreferencesAsync(new(){AutoExpandGroups=["remotes"]},default);Assert.Equal(["remotes"],(await repository.GetPreferencesAsync(default))!.AutoExpandGroups);
 }
 [Fact]
 public async Task TruncatedIdentityWriteIsReportedEvenWhenGitExitCodeIsZero()
 {
  using var connection=new SqliteConnection("Data Source=:memory:");await connection.OpenAsync();await using var db=new GitCosmosDbContext(new DbContextOptionsBuilder<GitCosmosDbContext>().UseSqlite(connection).Options);
  var runner=new Mock<IBoundedGitProcessRunner>();runner.Setup(x=>x.RunLimitedAsync(It.IsAny<string>(),It.IsAny<IReadOnlyList<string>>(),2000,It.IsAny<CancellationToken>())).ReturnsAsync(new LimitedGitOutput(0,"truncated",true));
  var repository=new ApplicationSettingsRepository(db,Mock.Of<IGitGlobalIdentity>(),runner.Object);await Assert.ThrowsAnyAsync<Exception>(()=>repository.WriteIdentityAsync(new("User","user@example.com"),default));runner.Verify(x=>x.RunLimitedAsync(It.IsAny<string>(),It.IsAny<IReadOnlyList<string>>(),2000,It.IsAny<CancellationToken>()),Times.Once);
 }
 [Fact]
 public async Task RepositoryKeepsUserPreferencesAndToolsIndependentAcrossDatabaseSessions()
 {
  using var connection=new SqliteConnection("Data Source=:memory:");await connection.OpenAsync();var options=new DbContextOptionsBuilder<GitCosmosDbContext>().UseSqlite(connection).Options;
  await using(var db=new GitCosmosDbContext(options))
  {
   await db.Database.EnsureCreatedAsync();var repository=new ApplicationSettingsRepository(db,Mock.Of<IGitGlobalIdentity>(),Mock.Of<IBoundedGitProcessRunner>());
   Assert.Null(await repository.GetPreferencesAsync(default));
   await repository.SaveAsync(new(new("C:/diff.exe",[])),default);Assert.Null(await repository.GetPreferencesAsync(default));
   var value=new UserInterfacePreferences{TranslateGitTerms=true,ShowTabs=false,ShowRestore=true,AutoExpandGroups=["tags","stashes"],Scopes=Scope("avatars","false"),NotificationTargets=[new(2,"Account")]};
   await repository.SavePreferencesAsync(value,default);await repository.SaveAsync(new(new("C:/updated.exe",[])),default);
   var saved=(await repository.GetPreferencesAsync(default))!;Assert.True(saved.TranslateGitTerms);Assert.False(saved.ShowTabs);Assert.True(saved.ShowRestore);Assert.Equal(value.AutoExpandGroups,saved.AutoExpandGroups);Assert.False(saved.Scopes["global"]["avatars"].GetBoolean());Assert.Equal(2,saved.NotificationTargets.Single().Id);Assert.Equal("C:/updated.exe",(await repository.GetAsync(default)).Diff!.Path);
  }
  await using(var db=new GitCosmosDbContext(options)){var repository=new ApplicationSettingsRepository(db,Mock.Of<IGitGlobalIdentity>(),Mock.Of<IBoundedGitProcessRunner>());Assert.True((await repository.GetPreferencesAsync(default))!.TranslateGitTerms);await repository.SavePreferencesAsync(new(),default);Assert.False((await repository.GetPreferencesAsync(default))!.TranslateGitTerms);}
 }
 [Fact]
 public async Task SavingPreferencesWithoutToolsCreatesOneSettingsRow()
 {
  using var connection=new SqliteConnection("Data Source=:memory:");await connection.OpenAsync();await using var db=new GitCosmosDbContext(new DbContextOptionsBuilder<GitCosmosDbContext>().UseSqlite(connection).Options);await db.Database.EnsureCreatedAsync();var repository=new ApplicationSettingsRepository(db,Mock.Of<IGitGlobalIdentity>(),Mock.Of<IBoundedGitProcessRunner>());
  await repository.SavePreferencesAsync(new(),default);Assert.Single(db.DesktopPreferences);Assert.Equal(new DesktopToolSettings(),await repository.GetAsync(default));
 }
 [Fact]
 public async Task ServiceAndControllerPreservePreferencePayloadAndCancellation()
 {
  using var cancellation=new CancellationTokenSource();var value=new UserInterfacePreferences{Scopes=new(){["repository:1"]=new(){["diffSize"]=JsonSerializer.SerializeToElement(14)},["workspace:2"]=new(){["firstParent"]=JsonSerializer.SerializeToElement(true)},["global"]=new(){["mainBranch"]=JsonSerializer.SerializeToElement("main")}}};var repository=new Mock<IApplicationSettingsRepository>();repository.Setup(x=>x.GetPreferencesAsync(cancellation.Token)).ReturnsAsync(value);var service=new ApplicationSettingsService(repository.Object);var controller=new ApplicationSettingsController(service);
  Assert.Same(value,(await service.GetPreferencesAsync(cancellation.Token)).Result);Assert.IsType<OkObjectResult>(await controller.GetPreferences(cancellation.Token));Assert.IsType<OkObjectResult>(await controller.SavePreferences(value,cancellation.Token));repository.Verify(x=>x.SavePreferencesAsync(value,cancellation.Token),Times.Once);
 }
 [Theory]
 [InlineData("unknown","true")][InlineData("avatars","1")][InlineData("avatars","null")][InlineData("diffSize","9")][InlineData("diffSize","25")][InlineData("diffSize","\"14\"")][InlineData("diffSize","13.5")][InlineData("diffFont","false")][InlineData("mainBranch","null")]
 public async Task RejectsInvalidScopedSettingsBeforeWriting(string key,string json)
 {
  var repository=new Mock<IApplicationSettingsRepository>();await Assert.ThrowsAsync<ValidationAppException>(()=>new ApplicationSettingsService(repository.Object).SavePreferencesAsync(new(){Scopes=Scope(key,json)},default));repository.Verify(x=>x.SavePreferencesAsync(It.IsAny<UserInterfacePreferences>(),It.IsAny<CancellationToken>()),Times.Never);
 }
 public static IEnumerable<object[]> InvalidPreferences()
 {
  yield return [new UserInterfacePreferences{Scopes=null!}];yield return [new UserInterfacePreferences{Scopes=Enumerable.Range(1,10001).ToDictionary(id=>"repository:"+id,_=>new Dictionary<string,JsonElement>())}];
  yield return [new UserInterfacePreferences{AutoExpandGroups=null!}];yield return [new UserInterfacePreferences{AutoExpandGroups=["branches","remotes","tags","stashes","submodules","extra"]}];yield return [new UserInterfacePreferences{AutoExpandGroups=["branches","branches"]}];yield return [new UserInterfacePreferences{AutoExpandGroups=["invalid"]}];
  yield return [new UserInterfacePreferences{NotificationMinutes=1}];yield return [new UserInterfacePreferences{NotificationTargets=null!}];yield return [new UserInterfacePreferences{NotificationTargets=Enumerable.Repeat(new AccountNotificationTarget(1,"Account"),101).ToArray()}];yield return [new UserInterfacePreferences{NotificationTargets=[null!]}];yield return [new UserInterfacePreferences{NotificationTargets=[new(0,"Account")]}];yield return [new UserInterfacePreferences{NotificationTargets=[new(1,"")]}];yield return [new UserInterfacePreferences{NotificationTargets=[new(1,new string('a',101))]}];
  yield return [new UserInterfacePreferences{Scopes=new(){["invalid"]=[]}}];yield return [new UserInterfacePreferences{Scopes=new(){["global"]=null!}}];yield return [new UserInterfacePreferences{Scopes=new(){["global"]=Enumerable.Range(1,41).ToDictionary(id=>"key"+id,_=>JsonSerializer.SerializeToElement(true))}}];yield return [new UserInterfacePreferences{Scopes=Scope("diffFont",JsonSerializer.Serialize(new string('x',10001)))}];yield return [new UserInterfacePreferences{Scopes=Scope("diffFont",JsonSerializer.Serialize("bad\0"))}];
 }
 [Fact]
 public async Task RejectsMalformedPreferenceCollections()
 {
  var repository=new Mock<IApplicationSettingsRepository>();var service=new ApplicationSettingsService(repository.Object);
  foreach(var scenario in InvalidPreferences())await Assert.ThrowsAsync<ValidationAppException>(()=>service.SavePreferencesAsync((UserInterfacePreferences)scenario[0],default));
  repository.Verify(x=>x.SavePreferencesAsync(It.IsAny<UserInterfacePreferences>(),It.IsAny<CancellationToken>()),Times.Never);
 }
 [Theory][InlineData(5)][InlineData(15)][InlineData(60)]
 public async Task AcceptsValidSidebarChoicesAndNotificationIntervals(int interval)
 {
  var repository=new Mock<IApplicationSettingsRepository>();var value=new UserInterfacePreferences{NotificationMinutes=interval,AutoExpandGroups=["branches","remotes","tags","stashes","submodules"],NotificationTargets=[new(1,"Account")]};Assert.True((await new ApplicationSettingsService(repository.Object).SavePreferencesAsync(value,default)).Success);Assert.True((await new ApplicationSettingsService(repository.Object).SavePreferencesAsync(value with{AutoExpandGroups=[]},default)).Success);
 }
}
