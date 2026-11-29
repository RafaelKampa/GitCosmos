<script setup lang="ts">
import { nextTick, onMounted, onUnmounted, ref } from 'vue';
defineProps<{ x: number; y: number; label: string }>(); const emit = defineEmits<{ close: [] }>(); const menu = ref<HTMLElement>();
function outside(event: Event) { if (!(event.target instanceof Node) || !menu.value?.contains(event.target)) emit('close'); }
function keydown(event: KeyboardEvent) {
  if (event.key === 'Escape') { event.preventDefault(); emit('close'); return; }
  if (!['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return; event.preventDefault(); const buttons = [...menu.value!.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')]; const index = buttons.indexOf(document.activeElement as HTMLButtonElement); buttons[event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 : (index + (event.key === 'ArrowUp' ? -1 : 1) + buttons.length) % buttons.length]?.focus();
}
const width = window.innerWidth; const height = window.innerHeight;
onMounted(async () => { await nextTick(); if (!menu.value) return; menu.value.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus(); document.addEventListener('pointerdown', outside); document.addEventListener('keydown', keydown); window.addEventListener('resize', outside); window.addEventListener('scroll', outside, true); });
onUnmounted(() => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', keydown); window.removeEventListener('resize', outside); window.removeEventListener('scroll', outside, true); });
</script>
<template><Teleport to="body"><div ref="menu" role="menu" class="resource-context-menu" :aria-label="label" :style="{ left: Math.max(8, Math.min(x, width - 288)) + 'px', top: Math.max(8, Math.min(y, height - 360)) + 'px', maxHeight: 'calc(100dvh - 16px)', overflowY: 'auto' }"><slot /></div></Teleport></template>
