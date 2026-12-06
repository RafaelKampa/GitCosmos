<script setup lang="ts">
import { useId } from 'vue';
withDefaults(defineProps<{ variant?: 'planet' | 'ring'; size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | 'xxl'; label?: string; visible?: boolean; onPrimary?: boolean }>(), { variant: 'planet', size: 'lg', visible: true, label: '', onPrimary: false });
const gradient = 'cosmic-gradient-' + useId();
</script>
<template>
  <span v-if="visible" class="cosmic-spinner" :class="['cosmic-spinner--' + size, { 'cosmic-spinner--on-primary': onPrimary }]" :role="label ? 'status' : undefined" :aria-label="label || undefined" :aria-hidden="label ? undefined : true">
    <span v-if="variant === 'ring'" class="cosmic-spinner-ring" />
    <svg v-else viewBox="0 0 100 100" aria-hidden="true">
      <defs><linearGradient :id="gradient" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="var(--cosmic-spinner-orange)" /><stop offset="30%" stop-color="var(--cosmic-spinner-blue)" /><stop offset="65%" stop-color="var(--cosmic-spinner-violet)" /><stop offset="100%" stop-color="var(--cosmic-spinner-violet)" /></linearGradient></defs>
      <g class="cosmic-spinner-outer"><circle cx="50" cy="50" r="37" fill="none" stroke="var(--cosmic-spinner-track)" stroke-width="1.5" /><circle cx="50" cy="13" r="6" fill="var(--cosmic-spinner-orange)" /><circle cx="82.04" cy="68.5" r="6" fill="var(--cosmic-spinner-violet)" /><circle cx="17.96" cy="68.5" r="6" fill="var(--cosmic-spinner-blue)" /></g>
      <g class="cosmic-spinner-inner"><circle cx="50" cy="50" r="23" fill="none" :stroke="'url(#' + gradient + ')'" stroke-width="2" stroke-dasharray="36 12.17" /></g>
    </svg>
  </span>
</template>
<style scoped>
.cosmic-spinner { --cosmic-spinner-size: 48px; width: var(--cosmic-spinner-size); height: var(--cosmic-spinner-size); display: inline-flex; flex: 0 0 auto; vertical-align: middle; }
.cosmic-spinner--xs { --cosmic-spinner-size: 14px; }.cosmic-spinner--sm { --cosmic-spinner-size: 20px; }.cosmic-spinner--md { --cosmic-spinner-size: 32px; }.cosmic-spinner--xl { --cosmic-spinner-size: 72px; }.cosmic-spinner--xxl { --cosmic-spinner-size: 96px; }
svg { width: 100%; height: 100%; }.cosmic-spinner-outer, .cosmic-spinner-inner { transform-box: view-box; transform-origin: 50% 50%; }
.cosmic-spinner-outer { animation: cosmic-spin 3s linear infinite; }.cosmic-spinner-inner { animation: cosmic-spin 10s linear infinite; }
.cosmic-spinner-ring { width: 100%; height: 100%; box-sizing: border-box; border: 2px solid var(--cosmic-spinner-track); border-top-color: var(--cosmic-spinner-blue); border-right-color: var(--cosmic-spinner-violet); border-bottom-color: var(--cosmic-spinner-orange); border-radius: 50%; animation: cosmic-spin .9s linear infinite; }
.cosmic-spinner--on-primary .cosmic-spinner-ring { border-color: var(--cosmic-spinner-primary-track); border-top-color: var(--gc-white); }
@keyframes cosmic-spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) { .cosmic-spinner-outer, .cosmic-spinner-inner, .cosmic-spinner-ring { animation: none; } }
</style>
