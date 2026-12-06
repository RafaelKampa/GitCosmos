<script setup lang="ts">
import { computed, nextTick, onUnmounted, ref, watch } from 'vue';
import { useLoadingStore } from '../../../core/loading/loading.store';
import { useLanguageStore } from '../../../core/i18n/language.store';
import CosmicProgressSpinner from './CosmicProgressSpinner.vue';
const loading = useLoadingStore(); const i18n = useLanguageStore(); const overlay = ref<HTMLElement>();
const primary = computed(() => loading.blockers.find(item => item.label === 'loadingStartup') ?? loading.blockers.find(item => item.label !== 'loadingOperation') ?? loading.blockers[0]);
const title = computed(() => i18n.t(primary.value?.label ?? 'loadingOperation'));
let focus: HTMLElement | null = null; let observer: MutationObserver | undefined;
const blocked = new Map<HTMLElement, boolean>();
function exempt(element: Element) { return element.matches('[data-cosmic-loading-exempt]') || element.matches('.p-dialog-mask') && !!element.querySelector('[data-cosmic-loading-exempt]'); }
function block() {
  for (const element of Array.from(document.body.children)) {
    if (!(element instanceof HTMLElement)) continue;
    if (element === overlay.value || exempt(element)) {
      if (blocked.has(element)) { element.inert = blocked.get(element)!; blocked.delete(element); }
      continue;
    }
    if (!blocked.has(element)) blocked.set(element, element.inert);
    element.inert = true;
  }
}
function keyboard(event: KeyboardEvent) {
  if (!loading.blocking || (event.target instanceof Element && event.target.closest('[data-cosmic-loading-exempt]'))) return;
  event.stopImmediatePropagation(); event.preventDefault();
}
function release() {
  observer?.disconnect(); observer = undefined;
  for (const type of ['keydown', 'keyup', 'keypress']) window.removeEventListener(type, keyboard as EventListener, true);
  for (const [element, inert] of blocked) element.inert = inert;
  blocked.clear();
  // An error dialog may have taken focus while the page was loading.
  if (focus?.isConnected && (!document.activeElement || document.activeElement === document.body || document.activeElement === overlay.value)) focus.focus();
  focus = null;
}
watch(() => loading.blocking, async visible => {
  if (!visible) { release(); return; }
  focus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  await nextTick(); if (!loading.blocking) return;
  block(); if (!(document.activeElement instanceof Element && document.activeElement.closest('[data-cosmic-loading-exempt]'))) overlay.value?.focus();
  for (const type of ['keydown', 'keyup', 'keypress']) window.addEventListener(type, keyboard as EventListener, true);
  observer = new MutationObserver(block); observer.observe(document.body, { childList: true, subtree: true });
}, { immediate: true });
onUnmounted(release);
</script>
<template>
  <Teleport to="body"><section v-if="loading.blocking" ref="overlay" class="cosmic-loading-overlay" tabindex="-1" role="status" aria-live="polite" aria-busy="true" :aria-label="title"><div class="cosmic-loading-content"><CosmicProgressSpinner :size="loading.blockers.some(item => item.label === 'loadingStartup') ? 'xxl' : 'xl'" /><strong>{{ title }}</strong></div></section></Teleport>
</template>
<style scoped>
.cosmic-loading-overlay { position: fixed; inset: 0; display: grid; place-items: center; z-index: var(--cosmic-loading-z-index); background: var(--cosmic-loading-scrim); backdrop-filter: blur(4px); -webkit-backdrop-filter: blur(4px); cursor: wait; outline: none; color: var(--gc-text); }
.cosmic-loading-content { display: grid; justify-items: center; gap: 16px; padding: 24px; text-align: center; }
</style>
