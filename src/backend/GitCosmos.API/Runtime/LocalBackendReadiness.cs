using System.Net.Http.Json;
using System.Text.Json;
using GitCosmos.Application.Common;
using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.Common.Localization;
using GitCosmos.Application.Interfaces.Services;
namespace GitCosmos.API.Runtime;

// Read-only startup verification. Never retries a Git operation or a mutation.
public sealed class LocalBackendReadiness(HttpClient client,Func<CancellationToken,Task>? pause=null,TimeSpan? startupTimeout=null)
{
    public async Task WaitAsync(string address,string instanceId,CancellationToken ct)
    {
        _=AppWindowLauncher.Build(address,null); // Validate literal loopback and port range.
        var endpoint=new Uri(new Uri(address),"/api/ApplicationSession/Get");
        using var budget=new CancellationTokenSource(startupTimeout??TimeSpan.FromSeconds(10));
        using var linked=CancellationTokenSource.CreateLinkedTokenSource(ct,budget.Token);
        var detail="not_ready";
        try
        {
            for(var attempt=0;attempt<20;attempt++)
            {
                linked.Token.ThrowIfCancellationRequested();
                try
                {
                    using var response=await client.GetAsync(endpoint,linked.Token);
                    if(response.IsSuccessStatusCode)
                    {
                        var body=await response.Content.ReadFromJsonAsync<CustomResponse<ApplicationSessionInfo>>(linked.Token);
                        if(body?.Success==true&&body.Result is {} session)
                        {
                            if(session.InstanceId!=instanceId)throw Failure("instance_mismatch");
                            if(session.CanShutdown)return;
                        }
                        detail="invalid_session";
                    }
                    else detail="http_"+(int)response.StatusCode;
                }
                catch(HttpRequestException){detail="connection_failed";}
                catch(JsonException){detail="invalid_json";}
                catch(NotSupportedException){detail="invalid_response";}
                catch(OperationCanceledException) when(!ct.IsCancellationRequested&&!budget.IsCancellationRequested){detail="request_timeout";}
                if(attempt<19)await (pause?.Invoke(linked.Token)??Task.Delay(250,linked.Token));
            }
        }
        catch(OperationCanceledException) when(!ct.IsCancellationRequested){detail="startup_timeout";}
        ct.ThrowIfCancellationRequested();throw Failure(detail);
    }
    private static OperationFailedAppException Failure(string detail){var error=new OperationFailedAppException(LocalizedText.Get("session.backend_not_ready"));error.Data["Readiness"]=detail;return error;}
}

public sealed class ReadyApplicationWindow(LocalBackendReadiness readiness,Action<string> open,Func<string> address,Func<string> instanceId)
{
    private int ready;
    public void Activate(){if(Volatile.Read(ref ready)==1)open(address());}
    public async Task StartAsync(CancellationToken ct)
    {
        await readiness.WaitAsync(address(),instanceId(),ct);ct.ThrowIfCancellationRequested();
        Volatile.Write(ref ready,1);Activate();
    }
}
