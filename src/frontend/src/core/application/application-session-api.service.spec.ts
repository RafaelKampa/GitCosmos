import {expect,it,vi} from 'vitest';
import {ApplicationSessionApiService} from './application-session-api.service';
it('uses same-origin control endpoints and sends the current instance token only in the POST body',async()=>{
 const fetch=vi.fn().mockImplementation(async()=>new Response(JSON.stringify({success:true,result:true,errors:[],messages:[]})));vi.stubGlobal('fetch',fetch);
 try{const api=new ApplicationSessionApiService(()=>'en',()=>''),controller=new AbortController(),session={instanceId:'one',token:'transient',canShutdown:true};await api.getSession(controller.signal);await api.shutdown(session,controller.signal);expect(fetch.mock.calls.map(call=>call[0])).toEqual(['/api/ApplicationSession/Get','/api/ApplicationSession/Shutdown']);expect(JSON.parse(fetch.mock.calls[1]![1].body)).toEqual({instanceId:'one',token:'transient'});expect(fetch.mock.calls[1]![1].method).toBe('POST');const signal=fetch.mock.calls[1]![1].signal as AbortSignal;controller.abort();expect(signal.aborted).toBe(true);expect(localStorage.getItem('transient')).toBeNull();}finally{vi.unstubAllGlobals();}
});
