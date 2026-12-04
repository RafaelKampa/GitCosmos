<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import { useLanguageStore } from '../../../core/i18n/language.store';
import MaterialIcon from '../../../shared/components/material-icon/MaterialIcon.vue';
import { highlightCodeLines } from '../diff-viewer/syntax-highlight';
import { chooseSide, chooseWhole, editMerge, mergeSource, mergeText, parseMerge, resolved, type MergeSide } from './merge-document';
const props = defineProps<{ text: string; ours?: string; theirs?: string; path?: string; disabled?: boolean }>();
const emit = defineEmits<{ change: [text: string, complete: boolean] }>();
const i18n = useLanguageStore(); const document = ref(parseMerge(props.text.replace(/\r\n/g, '\n'))); const active = ref(0); const root = ref<HTMLElement>(); const result = ref<HTMLTextAreaElement>();
const conflicts = computed(() => document.value.parts.map((part, index) => ({ part, index })).filter(item => item.part.conflict));
const completed = computed(() => conflicts.value.filter(item => resolved(item.part)).length);
const content = computed(() => mergeText(document.value));
const sides: MergeSide[] = ['ours', 'theirs'];
const sources = computed(() => Object.fromEntries(sides.map(side => {
  const segments = mergeSource(document.value, side, props[side]?.replace(/\r\n/g, '\n') ?? document.value.parts.map(part => part[side]).join(''));
  const lines = segments.map(segment => segment.text.replace(/\n$/, '').split('\n'));
  const highlighted = highlightCodeLines(lines.flat(), props.path ?? ''); let line = 0;
  return [side, segments.map((segment, index) => ({ ...segment, lines: lines[index]!.map(() => ({ number: line + 1, tokens: highlighted[line++]! })) }))];
})));
function publish() { emit('change', props.text.includes('\r\n') ? content.value.replace(/\n/g, '\r\n') : content.value, document.value.valid && completed.value === conflicts.value.length); }
watch(() => props.text, text => { document.value = parseMerge(text.replace(/\r\n/g, '\n')); active.value = conflicts.value[0]?.index ?? 0; publish(); }, { immediate: true });
function choose(index: number, side: MergeSide) { if (props.disabled) return; chooseSide(document.value.parts[index]!, side); active.value = index; publish(); }
function whole(side: MergeSide, event: Event) { if (props.disabled) return; chooseWhole(document.value, side, (event.target as HTMLInputElement).checked); publish(); }
function edit(event: Event) { if (props.disabled) return; editMerge(document.value, (event.target as HTMLTextAreaElement).value, active.value); publish(); }
async function navigate(direction: number) {
  const index = conflicts.value.findIndex(item => item.index === active.value);
  const target = conflicts.value[(index + direction + conflicts.value.length) % conflicts.value.length]; if (!target) return;
  active.value = target.index; await nextTick();
  root.value?.querySelectorAll<HTMLElement>(`[data-conflict="${target.index}"]`).forEach(element => { element.parentElement!.scrollTop = element.offsetTop; });
  const offset = document.value.parts.slice(0, target.index).reduce((sum, part) => sum + part.result.length, 0);
  if (result.value) { result.value.focus(); result.value.setSelectionRange(offset, offset + target.part.result.length); result.value.scrollTop = content.value.slice(0, offset).split('\n').length * 20 - 40; }
}
</script>
<template>
  <div ref="root" class="merge-editor">
    <div class="merge-toolbar"><span role="status" class="merge-count" :class="{ complete: document.valid && completed === conflicts.length }">{{ completed }}/{{ conflicts.length }} · {{ i18n.t('mergeResolved') }}</span><button type="button" :disabled="!conflicts.length" :aria-label="i18n.t('mergePrevious')" @click="navigate(-1)"><MaterialIcon name="chevron_left" /></button><button type="button" :disabled="!conflicts.length" :aria-label="i18n.t('mergeNext')" @click="navigate(1)"><MaterialIcon name="chevron_right" /></button></div>
    <p v-if="!document.valid" role="alert">{{ i18n.t('mergeInvalidMarkers') }}</p>
    <div class="merge-inputs">
      <section v-for="side in sides" :key="side" class="merge-side"><label class="merge-side-header"><input type="checkbox" :disabled="disabled || !document.valid || !conflicts.length" :checked="conflicts.length > 0 && conflicts.every(item => item.part.choices.includes(side))" @change="whole(side, $event)" />{{ i18n.t(side === 'ours' ? 'conflictOurs' : 'conflictTheirs') }}</label>
        <div class="merge-source"><div v-for="segment in sources[side]" :key="segment.index" :data-conflict="segment.conflict ? segment.index : undefined" :class="{ 'merge-block': segment.conflict, selected: segment.conflict && document.parts[segment.index]!.choices.includes(side), active: active === segment.index }"><pre><span v-for="line in segment.lines" :key="line.number" class="merge-code-line" :data-line="line.number"><span v-for="(token, index) in line.tokens" :key="index" :class="'syntax-' + token.kind">{{ token.text }}</span>{{ '\n' }}</span></pre><button v-if="segment.conflict" class="merge-pick" type="button" :aria-pressed="document.parts[segment.index]!.choices.includes(side)" :disabled="disabled" @click="choose(segment.index, side)">{{ i18n.t(side === 'ours' ? 'mergeSelectLeft' : 'mergeSelectRight') }}</button></div></div>
      </section>
    </div>
    <label class="merge-output"><span>{{ i18n.t('conflictResult') }} · {{ i18n.t('mergeEditingAllowed') }}</span><textarea ref="result" class="merge-result" :value="content" :disabled="disabled || !document.valid" spellcheck="false" maxlength="200000" :aria-label="i18n.t('conflictResult')" @input="edit" /></label>
  </div>
</template>
<style scoped>
.merge-editor { display: flex; flex-direction: column; min-height: 0; height: min(72vh, 900px); gap: .5rem; }
.merge-toolbar { display: flex; align-items: center; gap: .4rem; }.merge-count { margin-right: auto; color: var(--gc-danger); }.merge-count.complete { color: var(--gc-success); }
.merge-inputs { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); min-height: 0; flex: 1; gap: .5rem; }
.merge-side { display: flex; flex-direction: column; min-width: 0; min-height: 0; border: 1px solid var(--gc-border); border-radius: .4rem; overflow: hidden; }
.merge-side-header { display: flex; align-items: center; gap: .5rem; padding: .4rem .6rem; background: var(--gc-surface-raised); }
.merge-source { overflow: auto; position: relative; flex: 1; background: var(--gc-surface); }.merge-source pre { font: 12px/20px monospace; margin: 0; min-height: 20px; padding-inline: .6rem; color: var(--gc-text); }
.merge-block { position: relative; background: var(--gc-selection-bg); border-left: 3px solid var(--gc-warning); }.merge-block.selected { border-color: var(--gc-success); }.merge-block.active { outline: 1px solid var(--gc-violet); outline-offset: -1px; }
.merge-code-line::before { content: attr(data-line); display: inline-block; width: 3rem; margin-right: .6rem; text-align: right; color: var(--gc-text-muted); user-select: none; }
.syntax-keyword, .syntax-attribute { color: var(--gc-code-keyword); }.syntax-type, .syntax-tag { color: var(--gc-code-type); }.syntax-string { color: var(--gc-code-string); }.syntax-comment { color: var(--gc-code-comment); }.syntax-number { color: var(--gc-code-number); }.syntax-function { color: var(--gc-code-function); }
.merge-pick { position: absolute; right: .5rem; top: .1rem; opacity: 0; }.merge-block:hover .merge-pick, .merge-block:focus-within .merge-pick, .merge-pick[aria-pressed='true'] { opacity: 1; }
.merge-output { display: flex; flex-direction: column; flex: 1; min-height: 0; gap: .35rem; }.merge-result { width: 100%; flex: 1; resize: none; white-space: pre; overflow: auto; font: 12px/20px monospace; tab-size: 4; }
button { color: var(--gc-text); background: var(--gc-surface-raised); border: 1px solid var(--gc-border); border-radius: .3rem; padding: .25rem .5rem; }
</style>
