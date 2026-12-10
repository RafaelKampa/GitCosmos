<script setup lang="ts">
import type { WorkspaceHistoryRow } from '../../../core/workspaces/workspace-activity.store';
import { branchLabels } from '../../../core/workspaces/workspace-history-presentation';
import { useLanguageStore } from '../../../core/i18n/language.store';
import AuthorAvatar from '../../../shared/components/author-avatar/AuthorAvatar.vue';
import GitIcon from '../../../shared/components/git-icon/GitIcon.vue';
import CosmicActionIcon from '../../../shared/components/cosmic-loading/CosmicActionIcon.vue';
const props=defineProps<{row:WorkspaceHistoryRow;selected?:boolean;color:string;batchLabel?:string}>();
const emit=defineEmits<{select:[row:WorkspaceHistoryRow];context:[row:WorkspaceHistoryRow,event:MouseEvent|KeyboardEvent]}>();
const i18n=useLanguageStore();
function copy(){void navigator.clipboard.writeText(props.row.commit.sha);}
</script>
<template>
  <div class="history-commit-entry" :style="{'--repository-color':color}">
    <button type="button" class="workspace-commit" :aria-pressed="!!selected" @click="emit('select',row)" @contextmenu="emit('context',row,$event)" @keydown="emit('context',row,$event)">
      <span class="history-commit-message"><strong>{{ row.commit.subject }}</strong><span class="history-refs"><small v-if="batchLabel" class="history-ref">{{ batchLabel }}</small><span v-for="ref in branchLabels(row)" :key="ref" class="history-ref"><GitIcon kind="branch" />{{ ref }}</span></span></span>
      <span class="history-commit-repository"><i class="repository-dot" />{{ row.name }}</span>
      <span class="history-author"><AuthorAvatar :name="row.commit.author" :email="row.commit.email" />{{ row.commit.author }}</span>
      <code>{{ row.commit.sha.slice(0,8) }}</code>
      <time :datetime="row.commit.authoredAt">{{ new Date(row.commit.authoredAt).toLocaleString(i18n.language) }}</time>
    </button>
    <button type="button" class="history-copy" :aria-label="i18n.t('whCopySha')" :title="i18n.t('whCopySha')" @click="copy"><CosmicActionIcon icon="copy" /></button>
  </div>
</template>
<style scoped>
.history-commit-entry{display:flex;min-width:0;min-height:4.5rem;border-bottom:1px solid var(--gc-border);background:var(--gc-surface)}
.workspace-commit{flex:1;min-width:0;display:grid;grid-template-columns:minmax(14rem,2fr) minmax(8rem,1fr) minmax(9rem,1fr) 5rem 11rem;gap:.7rem;align-items:center;text-align:left;border:0;background:transparent;color:var(--gc-text);font:inherit;font-size:.8rem;padding:.5rem .75rem;cursor:pointer}
.workspace-commit:hover{background:var(--gc-surface-raised)}.workspace-commit[aria-pressed=true]{background:var(--gc-selection-bg);outline:1px solid var(--gc-violet);outline-offset:-1px}
.history-commit-message{display:grid;gap:.3rem;overflow:hidden}.history-commit-message strong{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.history-refs{display:flex;gap:.3rem;flex-wrap:wrap}.history-ref{display:inline-flex;align-items:center;gap:.25rem;border:1px solid var(--gc-violet);background:var(--gc-selection-bg);border-radius:.25rem;padding:0 .3rem;font-size:.7rem}
.history-commit-repository{color:var(--repository-color);display:flex;align-items:center;gap:.4rem;overflow-wrap:anywhere}.repository-dot{width:.6rem;height:.6rem;border-radius:50%;background:var(--repository-color);flex-shrink:0}.history-author{display:flex;align-items:center;gap:.4rem}time,code{color:var(--gc-text-muted);font-size:.75rem}
.history-copy{align-self:center;margin-right:.5rem;display:grid;place-items:center;width:2rem;height:2rem;border:1px solid var(--gc-border);border-radius:.35rem;background:var(--gc-surface-raised);cursor:pointer}.history-copy:hover{border-color:var(--gc-violet)}
@media(max-width:1200px){.workspace-commit{grid-template-columns:minmax(12rem,2fr) minmax(7rem,1fr) 5rem}.history-author,time{display:none}}
</style>
