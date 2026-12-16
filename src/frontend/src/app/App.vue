<script setup lang="ts">
import GitErrorDialog from '../shared/components/git-error-dialog/GitErrorDialog.vue';
import CosmicLoadingOverlay from '../shared/components/cosmic-loading/CosmicLoadingOverlay.vue';
import CosmicOperationStatus from '../shared/components/cosmic-loading/CosmicOperationStatus.vue';
import {useApplicationSession} from '../core/application/application-session.store';
import ApplicationStopped from '../layout/app-header/ApplicationStopped.vue';
import CosmicSnackbar from '../shared/components/cosmic-snackbar/CosmicSnackbar.vue';
const session=useApplicationSession();
</script>
<template><ApplicationStopped v-if="session.stopped"/><template v-else><RouterView /><CosmicLoadingOverlay /><CosmicOperationStatus /><GitErrorDialog /><CosmicSnackbar /></template></template>
