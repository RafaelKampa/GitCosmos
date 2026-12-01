<script setup lang="ts">
import { cosmicIconUrl, type CosmicIcon } from './cosmic-icons';
const iconMask = (icon: CosmicIcon) => `url(${JSON.stringify(cosmicIconUrl(icon))})`;
defineProps<{ titleId: string; title: string; icon: CosmicIcon; breadcrumb: string; description: string; compact: boolean }>();
</script>
<template><div class="cosmic-dialog-heading" :class="{ compact }"><small class="cosmic-dialog-breadcrumb">{{ breadcrumb }}</small><div class="cosmic-dialog-orbit" :class="{ error: icon === 'error' }"><span v-if="icon === 'error'" class="cosmic-error-symbol" :style="{ maskImage: iconMask(icon) }" aria-hidden="true"></span><img v-else :src="cosmicIconUrl(icon)" alt="" aria-hidden="true" draggable="false" /></div><div class="cosmic-dialog-title"><h2 :id="titleId">{{ title }}</h2><p v-if="description">{{ description }}</p></div></div></template>
