using Microsoft.AspNetCore.SignalR;
namespace GitCosmos.API.Hubs;

// Clients receive invalidations, then query the durable canonical snapshot.
public sealed class OperationsHub : Hub;
