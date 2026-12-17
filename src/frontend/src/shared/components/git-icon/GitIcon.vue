<script setup lang="ts">
import branch from '../../assets/icons/actions/cosmic-violet/git-branch-cosmic-violet.svg';
import advanced from '../../assets/icons/actions/cosmic-violet/git-advanced-actions-cosmic-violet.svg';
import remote from '../../assets/icons/actions/cosmic-violet/git-remotes-cosmic-violet.svg';
import tag from '../../assets/icons/actions/cosmic-violet/git-tags-cosmic-violet.svg';
import stash from '../../assets/icons/actions/cosmic-violet/git-stashes-cosmic-violet.svg';
import submodule from '../../assets/icons/actions/cosmic-violet/git-submodules-cosmic-violet.svg';
import fetch from '../../assets/icons/actions/cosmic-violet/git-fetch-cosmic-violet.svg';
import pull from '../../assets/icons/actions/cosmic-violet/git-pull-cosmic-violet.svg';
import push from '../../assets/icons/actions/cosmic-violet/git-push-cosmic-violet.svg';
import console from '../../assets/icons/actions/cosmic-violet/git-console-cosmic-violet.svg';

defineProps<{ kind: 'advanced' | 'branch' | 'remote' | 'tag' | 'stash' | 'submodule' | 'fetch' | 'pull' | 'push' | 'console' }>();
const icons = { advanced, branch, remote, tag, stash, submodule, fetch, pull, push, console };
</script>

<template>
  <img class="git-icon" :class="kind + '-icon'" :data-git-icon="kind" :src="icons[kind]" alt="" aria-hidden="true" draggable="false" />
</template>

<style scoped>
.git-icon { display: inline-block; width: 1.2em; height: 1.2em; flex-shrink: 0; object-fit: contain; vertical-align: -.15em; }
</style>
