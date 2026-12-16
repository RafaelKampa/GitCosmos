using System.Net;
using System.Net.Sockets;
using Microsoft.AspNetCore.Server.Kestrel.Transport.Sockets;
namespace GitCosmos.API.Runtime;
public static class LoopbackPorts
{
    public const int First=5210,Last=5309;
    public static Socket Bind(EndPoint endpoint)
    {
        if(endpoint is not IPEndPoint ip||!IPAddress.Loopback.Equals(ip.Address)||ip.Port!=First)throw new InvalidOperationException("Only the configured IPv4 loopback endpoint is allowed.");
        return BindRange(First,Last,SocketTransportOptions.CreateDefaultBoundListenSocket);
    }
    public static Socket BindRange(int first,int last,Func<EndPoint,Socket> create)
    {
        ArgumentOutOfRangeException.ThrowIfLessThan(first,1);ArgumentOutOfRangeException.ThrowIfGreaterThan(last,65535);ArgumentOutOfRangeException.ThrowIfLessThan(last,first);
        for(var port=first;;port++)
        {
            try{return create(new IPEndPoint(IPAddress.Loopback,port));}
            catch(SocketException error) when(port<last&&error.SocketErrorCode is SocketError.AddressAlreadyInUse or SocketError.AccessDenied){}
        }
    }
}
