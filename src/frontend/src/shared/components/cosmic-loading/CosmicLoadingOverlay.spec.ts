import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { mount, flushPromises, type VueWrapper } from '@vue/test-utils';
import { nextTick } from 'vue';
import Overlay from './CosmicLoadingOverlay.vue';
import { useLoadingStore } from '../../../core/loading/loading.store';
let wrapper: VueWrapper | undefined;
beforeEach(() => { setActivePinia(createPinia()); document.body.innerHTML = '<main id="surface"><button id="origin">Action</button></main>'; });
afterEach(() => { wrapper?.unmount(); wrapper = undefined; document.body.replaceChildren(); vi.restoreAllMocks(); });
it('blocks the real surface and new portals, intercepts shortcuts, preserves legitimate errors, and restores focus', async () => {
  const store = useLoadingStore(); const surface = document.getElementById('surface')!; surface.inert = false;
  const origin = document.getElementById('origin')!; origin.focus(); wrapper = mount(Overlay, { attachTo: document.body });
  const first = store.begin({ label: 'dashboardLoading', blocking: true }); await flushPromises();
  expect(surface.inert).toBe(true); const overlay = document.querySelector<HTMLElement>('.cosmic-loading-overlay')!;
  expect(document.activeElement).toBe(overlay); expect(overlay.textContent).toContain('Consultando');
  const shortcut = vi.fn(); document.addEventListener('keydown', shortcut);
  const event = new KeyboardEvent('keydown', { key: 's', ctrlKey: true, bubbles: true, cancelable: true }); overlay.dispatchEvent(event);
  expect(event.defaultPrevented).toBe(true); expect(shortcut).not.toHaveBeenCalled();
  const portal = document.createElement('div'); portal.className = 'p-dialog-mask'; portal.innerHTML = '<button>Underlying dialog</button>'; document.body.append(portal);
  const error = document.createElement('div'); error.className = 'p-dialog-mask'; error.innerHTML = '<button data-cosmic-loading-exempt>Error</button>'; document.body.append(error);
  await flushPromises(); expect(portal.inert).toBe(true); expect(error.inert).not.toBe(true);
  portal.innerHTML = '<button data-cosmic-loading-exempt>Recovery</button>'; await flushPromises(); expect(portal.inert).not.toBe(true);
  error.querySelector('button')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); expect(shortcut).toHaveBeenCalledOnce();
  const second = store.begin({ label: 'loadingOperation', blocking: true }); store.finish(first); await nextTick(); expect(surface.inert).toBe(true);
  store.finish(second); await flushPromises(); expect(surface.inert).toBe(false); expect(document.querySelector('.cosmic-loading-overlay')).toBeNull(); expect(document.activeElement).toBe(origin);
  document.removeEventListener('keydown', shortcut);
});
it('preserves existing inert state and error focus, and cleans up while active', async () => {
  const surface = document.getElementById('surface')!; surface.inert = true;
  const error = document.createElement('button'); error.setAttribute('data-cosmic-loading-exempt', ''); document.body.append(error); error.focus();
  const store = useLoadingStore(); store.begin({ label: 'loadingStartup', blocking: true }); wrapper = mount(Overlay, { attachTo: document.body }); await flushPromises();
  expect(document.querySelector('.cosmic-spinner--xxl')).not.toBeNull(); expect(document.activeElement).toBe(error);
  wrapper.unmount(); wrapper = undefined; expect(surface.inert).toBe(true); expect(document.activeElement).toBe(error);
});
it('does not leave inert content after a load finishes before its first render', async () => {
  wrapper = mount(Overlay, { attachTo: document.body }); const store = useLoadingStore();
  const id = store.begin({ label: 'loadingOperation', blocking: true }); store.finish(id); await flushPromises();
  expect(document.getElementById('surface')!.inert).not.toBe(true); expect(document.querySelector('.cosmic-loading-overlay')).toBeNull();
});
it('does not exempt an entire application merely because it contains an exempt descendant', async () => {
  document.getElementById('surface')!.innerHTML = '<span data-cosmic-loading-exempt>Nested notice</span>';
  wrapper = mount(Overlay, { attachTo: document.body }); const store = useLoadingStore(); store.begin({ label: 'loadingOperation', blocking: true }); await flushPromises();
  expect(document.getElementById('surface')!.inert).toBe(true);
});

it('handles a focused SVG helper without assuming it is an HTML focus target', async () => {
  const helper = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); helper.setAttribute('tabindex', '0'); document.body.append(helper); helper.focus();
  expect(document.activeElement).toBe(helper);
  wrapper = mount(Overlay, { attachTo: document.body }); const store = useLoadingStore();
  const id = store.begin({ label: 'loadingOperation', blocking: true }); await flushPromises();
  expect(document.activeElement).toBe(document.querySelector('.cosmic-loading-overlay'));
  expect(document.getElementById('surface')!.inert).toBe(true); expect(helper.hasAttribute('inert')).toBe(false);
  store.finish(id); await flushPromises(); expect(document.getElementById('surface')!.inert).not.toBe(true);
  expect(document.querySelector('.cosmic-loading-overlay')).toBeNull(); expect(document.activeElement).not.toBe(helper);
});

it('releases a page load that ends after its watcher starts but before the overlay takes focus', async () => {
  wrapper = mount(Overlay, { attachTo: document.body }); const store = useLoadingStore();
  const origin = document.getElementById('origin')!; origin.focus();
  const id = store.begin({ label: 'loadingOperation', blocking: true }); await Promise.resolve();
  expect(document.querySelector('.cosmic-loading-overlay')).not.toBeNull();
  store.finish(id); await flushPromises();
  expect(document.querySelector('.cosmic-loading-overlay')).toBeNull(); expect(document.getElementById('surface')!.inert).not.toBe(true); expect(document.activeElement).toBe(origin);
});
