<script setup lang="ts">
import MaterialIcon from '../../../shared/components/material-icon/MaterialIcon.vue';
import GitIcon from '../../../shared/components/git-icon/GitIcon.vue';
import { computed } from 'vue';
import {useContextPreferences} from '../../../shared/composables/use-context-preferences';
const display=useContextPreferences();
import { useLanguageStore } from '../../../core/i18n/language.store';
import { parseCommitReferences } from './history-presentation';
const props = defineProps<{ value: string; hideTags?:boolean }>();
const i18n = useLanguageStore();
const references = computed(() => parseCommitReferences(props.value).filter(ref=>!props.hideTags||ref.kind!=='tag'));
const labels = { branch: 'historyBranchRef', remote: 'historyRemoteRef', tag: 'historyTagRef', head: 'historyHeadRef', stash: 'repositoryStashes' } as const;
</script>

<template>
  <span class="commit-refs" :class="{compact:display.compactRefs}">
    <span v-for="reference in references" :key="reference.fullName" class="reference-pill" :class="[reference.kind, { current: reference.current }]" :title="i18n.t(labels[reference.kind]) + ': ' + reference.fullName">
      <GitIcon :kind="reference.kind === 'head' ? 'branch' : reference.kind" />
      <MaterialIcon v-if="reference.current" class="current-mark" name="check" />{{ display.branchSpaces?reference.label.replaceAll('_',' '):reference.label }}
    </span>
  </span>
</template>

<style scoped>
.commit-refs { display: inline-flex; align-items: center; gap: .3rem; min-width: 0; }
.reference-pill { display: inline-flex; align-items: center; gap: .2rem; flex-shrink: 0; border: 1px solid var(--gc-violet); border-radius: .25rem; padding: .05rem .3rem; font-size: .72rem; line-height: 1.2; color: var(--gc-text); background: var(--gc-selection-bg); white-space: nowrap; }
.remote { border-color: var(--gc-info); background: var(--gc-info-bg); }
.tag { border-color: var(--gc-warning); background: var(--gc-warning-bg); }
.current { font-weight: 700; border-color: var(--gc-primary); }
.current-mark { color: var(--gc-primary); }
.compact .reference-pill{font-size:.65rem;padding:0 .15rem}
</style>
