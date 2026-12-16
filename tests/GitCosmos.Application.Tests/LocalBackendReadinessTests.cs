using System.Net;
using System.Net.Http.Json;
using GitCosmos.API.Runtime;
using GitCosmos.Application.Common;
using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.Interfaces.Services;
namespace GitCosmos.Application.Tests;
public class LocalBackendReadinessTests
{
    private sealed class Handler(Func<int,CancellationToken,Task<HttpResponseMessage>> send):HttpMessageHandler
    {
        public int Calls;
        public readonly List<string> Methods=[],Urls=[];
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request,CancellationToken ct){Methods.Add(request.Method.Method);Urls.Add(request.RequestUri!.AbsoluteUri);return send(++Calls,ct);}
    }
    private static HttpResponseMessage Ready(string id="own",bool active=true)=>new(HttpStatusCode.OK){Content=JsonContent.Create(CustomResponse<ApplicationSessionInfo>.Ok(new(id,"token",active)))};
    [Fact]
    public async Task WindowOpensOnlyAfterTheCorrectInstanceAnswersItsApi()
    {
        var response=new TaskCompletionSource<HttpResponseMessage>(TaskCreationOptions.RunContinuationsAsynchronously);using var handler=new Handler((_,_)=>response.Task);using var client=new HttpClient(handler);var windows=new List<string>();var gate=new ReadyApplicationWindow(new(client),windows.Add,()=>"http://127.0.0.1:5212",()=>"own");
        gate.Activate();var start=gate.StartAsync(default);gate.Activate();Assert.Empty(windows);Assert.False(start.IsCompleted);response.SetResult(Ready());await start;Assert.Equal(new[]{"http://127.0.0.1:5212"},windows);gate.Activate();Assert.Equal(2,windows.Count);Assert.Equal(new[]{"GET"},handler.Methods);Assert.Equal("http://127.0.0.1:5212/api/ApplicationSession/Get",handler.Urls.Single());
    }
    [Fact]
    public async Task RetriesOnlyBoundedReadRequestsDuringStartupAndNeverOpensOnFailedResponses()
    {
        var pauses=0;using var handler=new Handler((attempt,_)=>attempt switch{
            1=>throw new HttpRequestException("connection refused"),
            2=>Task.FromResult(new HttpResponseMessage(HttpStatusCode.ServiceUnavailable)),
            3=>Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK){Content=new StringContent("not json")}),
            4=>Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK){Content=JsonContent.Create(CustomResponse<ApplicationSessionInfo>.Fail("not ready"))}),
            5=>Task.FromResult(Ready(active:false)),
            6=>throw new TaskCanceledException("request timeout"),
            7=>throw new NotSupportedException("invalid response"),
            _=>Task.FromResult(Ready())});using var client=new HttpClient(handler);var readiness=new LocalBackendReadiness(client,_=>{pauses++;return Task.CompletedTask;});await readiness.WaitAsync("http://127.0.0.1:5210","own",default);Assert.Equal(8,handler.Calls);Assert.Equal(7,pauses);Assert.All(handler.Methods,method=>Assert.Equal("GET",method));
    }
    [Theory]
    [InlineData("connection","connection_failed")][InlineData("http","http_503")][InlineData("json","invalid_json")][InlineData("empty","invalid_session")][InlineData("null","invalid_session")][InlineData("timeout","request_timeout")][InlineData("type","invalid_response")]
    public async Task AFailedStartupDoesNotLeaveAnErrorPageOpenOrRetryForever(string kind,string detail)
    {
        using var handler=new Handler((_,_)=>kind switch{
            "connection"=>throw new HttpRequestException(),"timeout"=>throw new TaskCanceledException(),"type"=>throw new NotSupportedException(),
            "http"=>Task.FromResult(new HttpResponseMessage(HttpStatusCode.ServiceUnavailable)),
            "json"=>Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK){Content=new StringContent("broken")}),
            "null"=>Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK){Content=JsonContent.Create<object?>(null)}),
            _=>Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK){Content=JsonContent.Create(CustomResponse<ApplicationSessionInfo>.Ok(null))})});using var client=new HttpClient(handler);var windows=new List<string>();var gate=new ReadyApplicationWindow(new(client,_=>Task.CompletedTask),windows.Add,()=>"http://127.0.0.1:5210",()=>"own");var error=await Assert.ThrowsAsync<OperationFailedAppException>(()=>gate.StartAsync(default));Assert.Equal(detail,error.Data["Readiness"]);Assert.Equal(20,handler.Calls);gate.Activate();Assert.Empty(windows);
    }
    [Fact]
    public async Task AResponseFromAnotherInstanceIsNeverAccepted()
    {
        using var handler=new Handler((_,_)=>Task.FromResult(Ready("other")));using var client=new HttpClient(handler);var error=await Assert.ThrowsAsync<OperationFailedAppException>(()=>new LocalBackendReadiness(client).WaitAsync("http://127.0.0.1:5211","own",default));Assert.Equal("instance_mismatch",error.Data["Readiness"]);Assert.Equal(1,handler.Calls);
    }
    [Fact]
    public async Task CancellationStopsStartupWithoutOpeningTheWindow()
    {
        using var ct=new CancellationTokenSource();using var handler=new Handler(async(_,token)=>{ct.Cancel();await Task.Delay(Timeout.Infinite,token);return Ready();});using var client=new HttpClient(handler);var opened=false;var gate=new ReadyApplicationWindow(new(client),_=>opened=true,()=>"http://127.0.0.1:5210",()=>"own");await Assert.ThrowsAnyAsync<OperationCanceledException>(()=>gate.StartAsync(ct.Token));Assert.False(opened);
        using var already=new CancellationTokenSource();already.Cancel();await Assert.ThrowsAnyAsync<OperationCanceledException>(()=>new LocalBackendReadiness(client).WaitAsync("http://127.0.0.1:5210","own",already.Token));Assert.Equal(1,handler.Calls);
    }
    [Fact]
    public async Task StartupHasAnOverallDeadlineAndSupportsNormalReadRetryDelay()
    {
        using(var handler=new Handler(async(_,ct)=>{await Task.Delay(Timeout.Infinite,ct);return Ready();}))
        using(var client=new HttpClient(handler)){var error=await Assert.ThrowsAsync<OperationFailedAppException>(()=>new LocalBackendReadiness(client,startupTimeout:TimeSpan.FromMilliseconds(20)).WaitAsync("http://127.0.0.1:5210","own",default));Assert.Equal("startup_timeout",error.Data["Readiness"]);}
        using var retry=new Handler((attempt,_)=>Task.FromResult(attempt==1?new HttpResponseMessage(HttpStatusCode.ServiceUnavailable):Ready()));using var http=new HttpClient(retry);await new LocalBackendReadiness(http).WaitAsync("http://127.0.0.1:5210","own",default);Assert.Equal(2,retry.Calls);
    }
    [Fact]
    public async Task ForeignAddressesAreRejectedWithoutAnyRequest()
    {
        using var handler=new Handler((_,_)=>Task.FromResult(Ready()));using var http=new HttpClient(handler);await Assert.ThrowsAsync<InvalidOperationException>(()=>new LocalBackendReadiness(http).WaitAsync("https://example.com","own",default));Assert.Equal(0,handler.Calls);
    }
    [Theory]
    [InlineData("GitCosmos",true)][InlineData("GitCosmos - Microsoft Edge",true)][InlineData("GitCosmos — Google Chrome",true)][InlineData("GitCosmos – Microsoft Edge",true)][InlineData("Microsoft Edge",false)][InlineData("Welcome to Microsoft Edge",false)][InlineData("",false)][InlineData("GitCosmosHelp",false)]
    public void ColdBrowserStartupWindowsAreNotMistakenForTheApplication(string title,bool expected)=>Assert.Equal(expected,BrowserWindowProcess.IsApplicationTitle(title));
    [Fact]
    public void DiagnosticLogContainsOnlyLifecycleCodesAndDoesNotBreakStartupIfUnwritable()
    {
        var root=Path.Combine(Path.GetTempPath(),"GitCosmos-Diagnostics-"+Guid.NewGuid());Directory.CreateDirectory(root);
        try{var log=new SessionDiagnostics(root);log.Record("server_starting");log.Record("startup_ready");var lines=File.ReadAllLines(Path.Combine(root,"desktop-session.log"));Assert.Equal(2,lines.Length);Assert.EndsWith("server_starting",lines[0]);Assert.EndsWith("startup_ready",lines[1]);var blocked=Path.Combine(root,"file");File.WriteAllText(blocked,"fixture");new SessionDiagnostics(blocked).Record("ignored");}finally{Directory.Delete(root,true);}
    }
}
