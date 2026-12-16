import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {mount,type VueWrapper} from '@vue/test-utils';
import {createPinia,setActivePinia} from 'pinia';
import Snackbar from './CosmicSnackbar.vue';
import {useSnackbar} from '../../../core/notifications/snackbar.store';
import {useLanguageStore} from '../../../core/i18n/language.store';
let page:VueWrapper|undefined;
beforeEach(()=>{localStorage.clear();setActivePinia(createPinia());vi.useFakeTimers();});
afterEach(()=>{page?.unmount();page=undefined;vi.clearAllTimers();vi.useRealTimers();});
it.each(['success','info','error'] as const)('announces %s notifications and removes them after the appropriate duration',async tone=>{
 const store=useSnackbar();page=mount(Snackbar);expect(document.querySelector('.cosmic-snackbar')).toBeNull();store.show(tone,'Saved');await page.vm.$nextTick();const toast=document.querySelector<HTMLElement>('.cosmic-snackbar')!;expect(toast.textContent).toContain('Saved');expect(toast.getAttribute('role')).toBe(tone==='error'?'alert':'status');expect(toast.classList.contains(tone)).toBe(true);expect(toast.getAttribute('aria-atomic')).toBe('true');await vi.advanceTimersByTimeAsync(tone==='error'?8000:5000);expect(store.notice).toBeUndefined();expect(document.querySelector('.cosmic-snackbar')).toBeNull();
});
it.each(['pt-BR','en','es'] as const)('provides a localized keyboard-accessible close button (%s)',async language=>{
 useLanguageStore().setLanguage(language);page=mount(Snackbar);const store=useSnackbar();store.show('info','Discarded');await page.vm.$nextTick();const close=document.querySelector<HTMLButtonElement>('.cosmic-snackbar button')!;expect(close.type).toBe('button');expect(close.getAttribute('aria-label')).toBe(useLanguageStore().t('gitErrorClose'));close.click();await page.vm.$nextTick();expect(store.notice).toBeUndefined();
});
it('replaces the old timer and prevents a stale dismissal from clearing the newer message',async()=>{
 const store=useSnackbar();store.dismiss(1);store.dismiss();page=mount(Snackbar);store.show('success','first');await page.vm.$nextTick();const old=store.notice!.id;await vi.advanceTimersByTimeAsync(4000);store.show('error','second');await page.vm.$nextTick();store.dismiss(old);expect(store.notice!.text).toBe('second');await vi.advanceTimersByTimeAsync(1000);expect(store.notice!.text).toBe('second');page.unmount();page=undefined;expect(vi.getTimerCount()).toBe(0);await vi.advanceTimersByTimeAsync(10000);expect(store.notice!.text).toBe('second');
});
it('tolerates a close click while automatic dismissal is waiting for the DOM update',async()=>{
 const store=useSnackbar();page=mount(Snackbar);store.show('info','message');await page.vm.$nextTick();const close=document.querySelector<HTMLButtonElement>('.cosmic-snackbar button')!;store.dismiss(store.notice!.id);close.click();await page.vm.$nextTick();expect(store.notice).toBeUndefined();expect(document.querySelector('.cosmic-snackbar')).toBeNull();
});
