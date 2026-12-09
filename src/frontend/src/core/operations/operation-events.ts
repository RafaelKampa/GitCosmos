import { HubConnectionBuilder, LogLevel } from '@microsoft/signalr';

// Events contain only id/revision. Reconnection always rereads durable state.
export function operationEvents(changed:()=>void,connection:(connected:boolean)=>void) {
  const hub=new HubConnectionBuilder().withUrl('/hubs/operations').configureLogging(LogLevel.None).withAutomaticReconnect([0,2000,5000,10000]).build();
  hub.on('OperationChanged',changed);hub.onreconnected(()=>{connection(true);changed();});hub.onreconnecting(()=>connection(false));hub.onclose(()=>connection(false));
  return { async start(){await hub.start();connection(true);},async stop(){hub.off('OperationChanged',changed);await hub.stop();} };
}
