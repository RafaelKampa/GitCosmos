<script setup lang="ts">
import GitErrorDialog from '../shared/components/git-error-dialog/GitErrorDialog.vue';
import CosmicLoadingOverlay from '../shared/components/cosmic-loading/CosmicLoadingOverlay.vue';
import CosmicOperationStatus from '../shared/components/cosmic-loading/CosmicOperationStatus.vue';
</script>
<template><RouterView /><CosmicLoadingOverlay /><CosmicOperationStatus /><GitErrorDialog /></template>
