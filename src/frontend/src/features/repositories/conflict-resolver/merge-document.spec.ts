import { expect, it } from 'vitest';
import { chooseSide, chooseWhole, editMerge, mergeSource, mergeText, parseMerge, resolved } from './merge-document';
const text = 'start\r\n<<<<<<< HEAD\r\nleft\r\n||||||| base\r\nold\r\n=======\r\nright\r\n>>>>>>> branch\r\nend\r\n';
it('extracts diff3 conflicts without leaking markers or the common ancestor and keeps CRLF', () => {
  const doc = parseMerge(text); expect(doc.valid).toBe(true); expect(doc.parts).toHaveLength(3);
  expect(doc.parts[1]).toMatchObject({ ours: 'left\r\n', theirs: 'right\r\n', result: '', conflict: true });
  expect(mergeText(doc)).toBe('start\r\nend\r\n'); expect(resolved(doc.parts[1]!)).toBe(false);
});
it.each(['ours', 'theirs'] as const)('combines both sides in selection order, toggles them and resets manual status (%s first)', first => {
  const doc = parseMerge(text); const part = doc.parts[1]!; const other = first === 'ours' ? 'theirs' : 'ours';
  chooseSide(part, first); chooseSide(part, other); expect(part.result).toBe(part[first] + part[other]); expect(resolved(part)).toBe(true);
  chooseSide(part, first); expect(part.result).toBe(part[other]); chooseSide(part, other); expect(resolved(part)).toBe(false);
  part.manual = true; chooseSide(part, first); expect(part.manual).toBe(false);
});
it('selects all conflict regions without changing automatically merged common lines', () => {
  const doc = parseMerge(text + text); chooseWhole(doc, 'ours', true); chooseWhole(doc, 'ours', true);
  expect(mergeText(doc)).toBe('start\r\nleft\r\nend\r\n'.repeat(2)); chooseWhole(doc, 'theirs', true);
  expect(doc.parts.filter(p => p.conflict).every(p => p.choices.join() === 'ours,theirs')).toBe(true);
  chooseWhole(doc, 'ours', false); expect(mergeText(doc)).toBe('start\r\nright\r\nend\r\n'.repeat(2));
});
it.each(['<<<<<<< h\nx\n', '=======\n', '>>>>>>> h\n', '||||||| b\n', '<<<<<<< h\nx\n========\ny\n>>>>>>> h\n', '<<<<<<< h\n<<<<<<< nested\n', '<<<<<<< h\nx\n=======\ny\n||||||| late\n'])('rejects incomplete and malformed regions: %j', value => {
  expect(parseMerge(value)).toEqual({ parts: [], valid: false });
});
it('accepts custom marker lengths, empty sides, an empty document and already resolved files', () => {
  const doc = parseMerge('<<<<<<<<<< ours\n==========\n>>>>>>>>>> theirs'); expect(doc.valid).toBe(true); expect(doc.parts[0]!.ours).toBe('');
  chooseSide(doc.parts[0]!, 'ours'); expect(resolved(doc.parts[0]!)).toBe(true); expect(parseMerge('')).toEqual({ parts: [], valid: true });
  expect(mergeText(parseMerge('plain = text'))).toBe('plain = text');
});
it('keeps manual changes to common text while subsequently choosing a side', () => {
  const doc = parseMerge(text); editMerge(doc, 'changed\r\nend\r\n', 1); chooseSide(doc.parts[1]!, 'theirs');
  expect(mergeText(doc)).toBe('changed\r\nright\r\nend\r\n');
});
it('inserts into the active empty conflict and marks manual resolutions', () => {
  const doc = parseMerge(text); editMerge(doc, 'start\r\nmanual\r\nend\r\n', 1);
  expect(doc.parts[1]!.result).toBe('manual\r\n'); expect(resolved(doc.parts[1]!)).toBe(true);
  editMerge(doc, mergeText(doc), 1); expect(mergeText(doc)).toBe('start\r\nmanual\r\nend\r\n');
});
it('does not resolve an empty conflict merely because the following common line was edited', () => {
  const doc = parseMerge(text); editMerge(doc, 'start\r\nEnd\r\n', 1);
  expect(mergeText(doc)).toBe('start\r\nEnd\r\n'); expect(resolved(doc.parts[1]!)).toBe(false);
});
it('keeps edits to a resolved region and supports deleting a whole conflict', () => {
  const doc = parseMerge(text); chooseSide(doc.parts[1]!, 'ours'); editMerge(doc, 'start\r\ncustom\r\nend\r\n', 1);
  expect(doc.parts[1]!.choices).toEqual([]); expect(doc.parts[1]!.manual).toBe(true);
  editMerge(doc, 'start\r\nend\r\n', 1); expect(resolved(doc.parts[1]!)).toBe(true); expect(doc.parts[1]!.result).toBe('');
});
it('handles edits spanning multiple regions and appending to an empty or complete file', () => {
  const doc = parseMerge(text + text); chooseWhole(doc, 'ours', true); editMerge(doc, 'replacement', 1); expect(mergeText(doc)).toBe('replacement');
  const empty = parseMerge(''); editMerge(empty, 'new', 0); expect(mergeText(empty)).toBe('new');
  editMerge(empty, 'new suffix', 0); expect(mergeText(empty)).toBe('new suffix');
});
it('shows complete original source files, including changes automatically merged from only one side', () => {
  const doc = parseMerge(text); const original = 'original context\r\nleft\r\noriginal end\r\n';
  const segments = mergeSource(doc, 'ours', original); expect(segments.map(s => s.text).join('')).toBe(original);
  expect(segments.find(s => s.conflict)).toMatchObject({ index: 1, text: 'left\r\n' });
  expect(mergeSource(doc, 'ours', 'different source').map(s => s.text).join('')).toBe('different source');
  expect(mergeSource(parseMerge(''), 'ours', '')).toEqual([]);
  const empty = parseMerge('<<<<<<< HEAD\n=======\nx\n>>>>>>> branch\n'); expect(mergeSource(empty, 'ours', '')).toEqual([{ index: 0, text: '', conflict: true }]);
});
