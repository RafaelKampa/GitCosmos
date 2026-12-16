import {it,expect,vi} from 'vitest';
import {GitInstallationApiService} from './git-installation-api.service';
it('uses dedicated installation endpoints, path payloads and cancellation',async()=>{
 const fetch=vi.fn().mockImplementation(async()=>new Response(JSON.stringify({success:true,result:true,errors:[],messages:[]})));vi.stubGlobal('fetch',fetch);
 try{const api=new GitInstallationApiService(()=>'en',()=>''),controller=new AbortController();await api.getSettings(controller.signal);await api.validate('C:/Git/cmd/git.exe',controller.signal);await api.save('',controller.signal);expect(fetch.mock.calls.map(call=>call[0])).toEqual(['/api/GitInstallation/Get','/api/GitInstallation/Validate','/api/GitInstallation/Save']);expect(JSON.parse(fetch.mock.calls[1]![1].body)).toEqual({path:'C:/Git/cmd/git.exe'});expect(JSON.parse(fetch.mock.calls[2]![1].body)).toEqual({path:''});const signal=fetch.mock.calls[2]![1].signal as AbortSignal;expect(signal.aborted).toBe(false);controller.abort();expect(signal.aborted).toBe(true);}finally{vi.unstubAllGlobals();}
});
