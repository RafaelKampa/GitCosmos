<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, useId } from 'vue';
import type { BranchItem, BranchOperation } from '../../../core/repositories/models/repository-branch.model';
import { useLanguageStore } from '../../../core/i18n/language.store';
import { branchActionLabels } from './branch-action-labels';
const props = defineProps<{ branch: BranchItem; currentBranch: string; disabled: boolean }>();
const emit = defineEmits<{ select: [operation: BranchOperation | 'copy']; open: [] }>();
const i18n = useLanguageStore(); const opened = ref(false); const trigger = ref<HTMLElement>(); const menu = ref<HTMLElement>(); const menuId = useId();
const position = ref({ left: '0px', top: '0px', maxHeight: '0px' });
const entries = computed(() => props.branch.isRemote
  ? ['checkoutRemote', 'worktree', 'pull', 'merge', 'rebase', 'interactiveRebase', 'pullRequest', 'create', 'tag', 'remoteEdit', 'deleteRemote', 'copy'] as const
  : ['checkout', 'worktree', 'fastForward', 'push', 'pullRequest', 'merge', 'rebase', 'interactiveRebase', 'create', 'tag', 'setUpstream', 'unsetUpstream', 'rename', 'delete', 'copy'] as const);
function unavailable(operation: string) {
  if (props.disabled) return true;
  if (operation === 'checkout' || operation === 'delete') return props.branch.isCurrent;
  if (operation === 'worktree') return props.branch.isCheckedOut;
  if (operation === 'fastForward' || operation === 'unsetUpstream') return !props.branch.upstream;
  if (['merge', 'rebase', 'interactiveRebase', 'pull'].includes(operation)) return props.branch.isCurrent || !props.currentBranch;
  return false;
}
function label(operation: BranchOperation | 'copy') {
  const base = i18n.t(branchActionLabels[operation]);
  if (operation === 'fastForward' && props.branch.upstream) return base + ' · ' + props.branch.upstream.replace(/^refs\/remotes\//, '');
  return ['merge', 'rebase', 'interactiveRebase', 'pull'].includes(operation) ? base + ' · ' + props.currentBranch : base;
}
async function open(x: number, y: number) {
  const top = Math.max(8, Math.min(y, window.innerHeight - 470));
  position.value = { left: Math.max(8, Math.min(x, window.innerWidth - 312)) + 'px', top: top + 'px', maxHeight: Math.max(0, window.innerHeight - top - 8) + 'px' };
  opened.value = true; emit('open'); await nextTick(); menu.value?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus();
}
function context(event: MouseEvent) {
  event.preventDefault(); event.stopPropagation(); if (props.disabled) return;
  void open(event.clientX, event.clientY);
}
function targetKeydown(event: KeyboardEvent) {
  if (event.key !== 'ContextMenu' && !(event.key === 'F10' && event.shiftKey)) return;
  event.preventDefault(); event.stopPropagation(); if (props.disabled) return;
  const rect = trigger.value!.getBoundingClientRect(); void open(rect.left, rect.bottom);
}
function close() { opened.value = false; trigger.value?.querySelector<HTMLButtonElement>('button')?.focus(); }
function select(operation: BranchOperation | 'copy') { if (unavailable(operation)) return; close(); emit('select', operation); }
function outside(event: Event) { if (opened.value && (!(event.target instanceof Node) || !menu.value?.contains(event.target) && !trigger.value?.contains(event.target))) opened.value = false; }
function keydown(event: KeyboardEvent) {
  if (event.key === 'Escape') { event.preventDefault(); close(); return; }
  if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
  event.preventDefault(); const buttons = Array.from(menu.value!.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'));
  const current = buttons.indexOf(document.activeElement as HTMLButtonElement);
  const index = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 : (current + (event.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length;
  buttons[index]?.focus();
}
onMounted(() => { document.addEventListener('pointerdown', outside); document.addEventListener('focusin', outside); });
onUnmounted(() => { document.removeEventListener('pointerdown', outside); document.removeEventListener('focusin', outside); });
</script>
<template>
  <span ref="trigger" class="branch-context-target" @contextmenu="context" @keydown="targetKeydown" @click="opened = false"><slot :opened="opened" :menu-id="menuId" /></span>
  <Teleport to="body"><div v-if="opened" :id="menuId" ref="menu" class="branch-context-menu" role="menu" :aria-label="i18n.t('branchOptions') + ': ' + branch.name" :style="position" @keydown="keydown">
    <button v-for="operation in entries" :key="operation" type="button" role="menuitem" :data-operation="operation" :disabled="unavailable(operation)" @click="select(operation)">{{ label(operation) }}</button>
  </div></Teleport>
</template>
<style scoped>
.branch-context-target { display: block; min-width: 0; width: 100%; }
.branch-context-menu { position: fixed; z-index: 1200; width: min(19rem, calc(100vw - 16px)); max-height: min(29rem, calc(100vh - 16px)); overflow-y: auto; padding: .3rem; background: var(--gc-surface-raised); border: 1px solid var(--gc-border); border-radius: .4rem; }
.branch-context-menu button { display: block; width: 100%; padding: .5rem .65rem; border: 0; border-radius: .2rem; background: transparent; color: var(--gc-text); text-align: left; font-size: .8rem; }
.branch-context-menu button:hover:not(:disabled), .branch-context-menu button:focus-visible { background: var(--gc-selection-bg); }
</style>
