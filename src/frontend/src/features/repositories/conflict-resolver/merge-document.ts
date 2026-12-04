export type MergeSide = 'ours' | 'theirs';
export interface MergePart { ours: string; theirs: string; result: string; conflict: boolean; choices: MergeSide[]; manual: boolean; }
export interface MergeDocument { parts: MergePart[]; valid: boolean; }
const marker = /^(<{7,}|\|{7,}|={7,}|>{7,})(?:[^\r\n]*)\r?\n?$/;

/** Parse only complete Git conflict regions. Common, automatically merged text stays intact. */
export function parseMerge(text: string): MergeDocument {
  const parts: MergePart[] = []; let common = ''; let ours = ''; let theirs = ''; let state = 'common'; let width = 0;
  const addCommon = () => { if (common) { parts.push({ ours: common, theirs: common, result: common, conflict: false, choices: [], manual: false }); common = ''; } };
  for (const line of text.match(/[^\n]*\n|[^\n]+$/g) ?? []) {
    const match = marker.exec(line); const symbol = match?.[1]?.[0];
    if (!match) { if (state === 'common') common += line; else if (state === 'ours') ours += line; else if (state === 'theirs') theirs += line; continue; }
    if (symbol === '<' && state === 'common') { addCommon(); width = match[1]!.length; state = 'ours'; }
    else if (match[1]!.length !== width) return { parts: [], valid: false };
    else if (symbol === '|' && state === 'ours') state = 'base';
    else if (symbol === '=' && (state === 'ours' || state === 'base')) state = 'theirs';
    else if (symbol === '>' && state === 'theirs') { parts.push({ ours, theirs, result: '', conflict: true, choices: [], manual: false }); ours = ''; theirs = ''; state = 'common'; }
    else return { parts: [], valid: false };
  }
  if (state !== 'common') return { parts: [], valid: false };
  addCommon(); return { parts, valid: true };
}
export function mergeText(document: MergeDocument) { return document.parts.map(part => part.result).join(''); }
export function chooseSide(part: MergePart, side: MergeSide) {
  const selected = part.choices.includes(side);
  part.choices = selected ? part.choices.filter(value => value !== side) : [...part.choices, side];
  part.result = part.choices.map(value => part[value]).join(''); part.manual = false;
}
export function chooseWhole(document: MergeDocument, side: MergeSide, selected: boolean) {
  for (const part of document.parts.filter(part => part.conflict)) {
    if (part.choices.includes(side) !== selected) chooseSide(part, side);
  }
}
export function resolved(part: MergePart) { return part.choices.length > 0 || part.manual; }
export function mergeSource(document: MergeDocument, side: MergeSide, source: string) {
  const segments: { index: number; text: string; conflict: boolean }[] = []; let offset = 0;
  document.parts.forEach((part, index) => {
    if (!part.conflict) return;
    const found = source.indexOf(part[side], offset); const start = found < 0 ? offset : found;
    if (start > offset) segments.push({ index: -index - 1, text: source.slice(offset, start), conflict: false });
    const end = found < 0 ? start : start + part[side].length;
    segments.push({ index, text: source.slice(start, end), conflict: true }); offset = end;
  });
  if (offset < source.length) segments.push({ index: -document.parts.length - 1, text: source.slice(offset), conflict: false });
  return segments;
}
/** Apply a native textarea edit to its affected segments, preserving all other manual edits. */
export function editMerge(document: MergeDocument, next: string, active: number) {
  const previous = mergeText(document); if (next === previous) return;
  let start = 0; while (start < previous.length && start < next.length && previous[start] === next[start]) start++;
  let end = previous.length; let nextEnd = next.length;
  while (end > start && nextEnd > start && previous[end - 1] === next[nextEnd - 1]) { end--; nextEnd--; }
  let offset = 0; const ranges = document.parts.map(part => { const from = offset; offset += part.result.length; return { part, from, to: offset }; });
  const activeRange = ranges[active];
  // Empty unresolved regions share offsets; use the navigated region as the insertion target.
  const first = start === end && activeRange?.from === start && activeRange.to === start ? active : ranges.findIndex(range => range.to > start);
  const index = first < 0 ? ranges.length - 1 : first;
  if (index < 0) { document.parts.push({ ours: '', theirs: '', result: next, conflict: false, choices: [], manual: true }); return; }
  let inserted = false;
  for (let i = index; i < ranges.length; i++) {
    const range = ranges[i]!; if (i !== index && range.from >= end) break;
    const prefix = range.part.result.slice(0, Math.max(0, start - range.from));
    const suffix = range.part.result.slice(Math.max(0, end - range.from));
    range.part.result = prefix + (inserted ? '' : next.slice(start, nextEnd)) + suffix;
    inserted = true;
    if (range.part.conflict) { range.part.manual = true; range.part.choices = []; }
  }
}
