<script setup lang="ts">
import branch from '../../assets/icons/git/git-branch-cosmic-violet.svg';
import advanced from '../../assets/icons/git/git-advanced-actions-cosmic-violet.svg';
import remote from '../../assets/icons/git/git-remotes-cosmic-violet.svg';
import tag from '../../assets/icons/git/git-tags-cosmic-violet.svg';
import stash from '../../assets/icons/git/git-stashes-cosmic-violet.svg';
import submodule from '../../assets/icons/git/git-submodules-cosmic-violet.svg';
import fetch from '../../assets/icons/git/git-fetch-cosmic-violet.svg';
import pull from '../../assets/icons/git/git-pull-cosmic-violet.svg';
import push from '../../assets/icons/git/git-push-cosmic-violet.svg';
import console from '../../assets/icons/git/git-console-cosmic-violet.svg';

defineProps<{ kind: 'advanced' | 'branch' | 'remote' | 'tag' | 'stash' | 'submodule' | 'fetch' | 'pull' | 'push' | 'console' }>();
const icons = { advanced, branch, remote, tag, stash, submodule, fetch, pull, push, console };
</script>

<template>
  <img class="git-icon" :class="kind + '-icon'" :data-git-icon="kind" :src="icons[kind]" alt="" aria-hidden="true" draggable="false" />
</template>

<style scoped>
.git-icon { display: inline-block; width: 1.2em; height: 1.2em; flex-shrink: 0; object-fit: contain; vertical-align: -.15em; }
</style>
