import { afterEach, expect, it, vi } from 'vitest';
import { flushPromises } from '@vue/test-utils';
import type { App } from 'vue';
let app: App | undefined;
vi.mock('../core/operations/operation-events',()=>({operationEvents:()=>({start:async()=>{},stop:async()=>{}})}));
afterEach(() => { app?.unmount(); app = undefined; vi.unstubAllGlobals(); localStorage.clear(); document.body.replaceChildren(); window.history.replaceState({}, '', '/'); });

it('boots Cosmic Explorer, preserves branding, switches themes and languages and loads each real route', async () => {
  localStorage.clear(); localStorage.setItem('gitcosmos.language', 'en'); localStorage.setItem('gitcosmos.theme', 'dark');
  window.history.replaceState({}, '', '/'); document.body.innerHTML = '<div id="app"></div>';
  const status = { branch: 'main', isDetached: false, hasCommits: true, changedFiles: 0, modified: 0, added: 0, deleted: 0, renamed: 0, untracked: 0, conflicted: 0, staged: 0, unstaged: 0 };
  const catalog = { workspaces: [{ id: 1, name: 'Team' }], repositories: [{ id: 2, name: 'Repo', localPath: 'C:/repo', workspaceIds: [1], state: 'clean', status, error: null }] };
  const fetchMock = vi.fn().mockImplementation(async (url: string) => {
    let result: unknown = catalog; let messages: string[] = [];
    if (url.includes('GetAllWorkspaces')) result = { items: [], page: 0, pageSize: 10, totalRows: 0, totalPages: 0 };
    if (url.includes('GetDashboard')) result = { workspaceId: 1, name: 'Team', checkedAt: '2026-11-22T12:00:00Z', repositories: [] };
    if (url.includes('GetChanges')) result = { id: 2, name: 'Repo details', localPath: 'C:/repo', status, files: [] };
    if (url.includes('/GitInstallation/Get')) result={selectedPath:'',active:{path:'C:/Git/cmd/git.exe',version:'git version 2.50',available:true},installations:[],restartRequired:false};
    if (url.includes('/GitProfile/GetAll')) result=[];
    if (url.includes('/Operations/List')) result=[];
    if (url.includes('/ApplicationSettings/Get')) result={identity:{name:'Global User',email:'global@example.com'},tools:{diff:null,merge:null,shell:null}};
    if (url.includes('/ApplicationSettings/GetPreferences')) result=null;
    if (url.includes('/RepositoryStatistics/Get')) result={totalCommits:0,sharedCommits:0,months:[],contributors:[],repositories:[]};
    if (url.includes('/GitProfile/GetEffective')) result={profileId:null,source:'machine',name:'machine',authorName:'',authorEmail:'',mode:'machine',fingerprint:''};
    if (url.includes('GetStatus')) { result = { name: 'GitCosmos' }; messages = ['Ready']; }
    return new Response(JSON.stringify({ success: true, errors: [], messages, result }));
  });
  vi.stubGlobal('fetch', fetchMock);
  app = (await import('../main')).app;
  expect(app.directive('tooltip')).toBeDefined();
  const { router } = await import('./router'); await router.isReady(); await flushPromises();
  expect(document.querySelector('h1')!.textContent).toBe('Nexus');
  expect(document.querySelector<HTMLImageElement>('img[alt="GitCosmos"]')!.src).toContain('Logo_GitCosmos.png');
  expect(document.documentElement.dataset.theme).toBe('cosmic-dark');
  document.querySelector<HTMLButtonElement>('.theme-switcher')!.click(); await flushPromises();
  expect(document.documentElement.dataset.theme).toBe('cosmic-light');
  expect(localStorage.getItem('gitcosmos.theme')).toBe('light');
  expect(document.querySelector('.app-header .language-switcher')).toBeNull();
  await router.push('/settings');await flushPromises();
  const selector = document.querySelector<HTMLElement>('.language-switcher [role="combobox"], .language-switcher[role="combobox"]')!;
  expect(document.querySelector('.language-switcher select')).toBeNull();selector.click();await flushPromises();
  const spanish = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find(option=>option.textContent?.trim()==='Español')!;
  expect(spanish).toBeDefined();spanish.dispatchEvent(new MouseEvent('mousedown', { bubbles:true, button:0 }));await flushPromises();
  expect(document.documentElement.lang).toBe('es');
  expect(localStorage.getItem('gitcosmos.language')).toBe('es');
  expect(selector.getAttribute('aria-label')).toBe('Idioma');
  expect(selector.textContent).toBe('Español');
  expect(document.querySelector('.explorer-sidebar')!.textContent).toContain('Sin workspace');
  await router.push('/workspaces'); await flushPromises(); expect(document.querySelector('h1')!.textContent).toBe('Workspaces');
  await router.push('/workspaces/1'); await flushPromises(); expect(document.querySelector('h1')!.textContent).toBe('Team');
  await router.push('/workspaces/1/repositories/2'); await flushPromises(); expect(document.querySelector('h1')!.textContent).toBe('Repo details');
  await router.push('/repositories'); await flushPromises(); expect(document.querySelector('h1')!.textContent).toBe('Todos los repositorios');
  await router.push('/repositories/2'); await flushPromises(); expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining('/api/RepositoryCatalog/GetChanges?'), expect.any(Object));
  await router.push('/settings'); await flushPromises(); expect(document.querySelector('h1')!.textContent).toBe('Configuración');
  expect(document.querySelector<HTMLInputElement>('.desktop-settings input[name="git-author-name"]')!.value).toBe('Global User');
  expect(document.querySelector<HTMLInputElement>('.desktop-settings input[name="git-author-email"]')!.value).toBe('global@example.com');
  expect(document.querySelector<HTMLInputElement>('[data-testid="show-navigation-tabs"]')!.checked).toBe(true);
  expect(document.querySelector<HTMLInputElement>('[data-testid="show-restore-tab"]')!.checked).toBe(false);
  expect(document.querySelector('.desktop-settings [role="alert"]')).toBeNull();
  for(const path of ['/repositories/2/statistics','/workspaces/1/statistics','/workspaces/1/repositories/2/statistics']){
    await router.push(path);await flushPromises();expect(document.querySelector('h1')!.textContent).toBe('Estadísticas y exploración');
    expect(document.querySelector('.statistics-summary [role="status"]')!.textContent).toBe('No se encontraron commits para los filtros.');
  }
  await router.push('/connection'); await flushPromises(); expect(document.body.textContent).toContain('Tu universo comienza aquí');
  expect(fetchMock).toHaveBeenCalledWith('/api/System/GetStatus', expect.objectContaining({ headers: { 'Accept-Language': 'es' } }));
}, 60_000);
