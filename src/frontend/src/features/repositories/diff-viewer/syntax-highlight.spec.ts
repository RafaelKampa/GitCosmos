import { expect, it } from 'vitest';
import { highlightCodeLine, highlightCodeLines, languageForPath } from './syntax-highlight';

it.each([
  ['src/File.cs', 'csharp'], ['view.tsx', 'javascript'], ['data.json', 'json'], ['index.html', 'markup'],
  ['theme.scss', 'css'], ['script.py', 'python'], ['run.ps1', 'shell'], ['query.sql', 'sql'], ['README', 'plain'],
] as const)('detects the language for %s', (path, language) => {
  expect(languageForPath(path)).toBe(language);
});

it('normalizes path separators and recognizes common extensionless files', () => {
  expect(languageForPath('src\\App.CS')).toBe('csharp');
  expect(languageForPath('Dockerfile')).toBe('shell');
  expect(languageForPath('Makefile')).toBe('shell');
  expect(languageForPath('.gitignore')).toBe('shell');
  expect(languageForPath('')).toBe('plain');
});

it('highlights C sharp keywords, types, strings, numbers, methods and line comments', () => {
  const { tokens } = highlightCodeLine('public class Widget { var count = 12; return Console.ReadLine(); } // note', 'csharp');
  expect(tokens.some(token => token.text === 'public' && token.kind === 'keyword')).toBe(true);
  expect(tokens.some(token => token.text === 'Widget' && token.kind === 'type')).toBe(true);
  expect(tokens.some(token => token.text === '12' && token.kind === 'number')).toBe(true);
  expect(tokens.some(token => token.text === 'ReadLine' && token.kind === 'function')).toBe(true);
  expect(tokens.at(-1)).toEqual({ text: '// note', kind: 'comment' });
});

it('handles escaped and verbatim strings and carries block comments between lines', () => {
  const first = highlightCodeLine('var text = "a\\\"b"; var path = @"C:\\tmp"; var quoted = @"Say ""hello"""; /* open', 'csharp');
  expect(first.tokens.filter(token => token.kind === 'string').map(token => token.text)).toEqual(['"a\\\"b"', '@"C:\\tmp"', '@"Say ""hello"""']);
  expect(first.inBlockComment).toBe(true);
  const continued = highlightCodeLine('still in comment', 'csharp', first.inBlockComment);
  expect(continued.tokens).toEqual([{ text: 'still in comment', kind: 'comment' }]);
  const second = highlightCodeLine('comment */ return true;', 'csharp', continued.inBlockComment);
  expect(second.tokens[0]).toEqual({ text: 'comment */', kind: 'comment' });
  expect(second.inBlockComment).toBe(false);
});

it('highlights markup tags, attributes, strings and multi-line comments', () => {
  const lines = highlightCodeLines(['<!-- comment', 'continued --> <button disabled="true">OK</button>'], 'src/view.vue');
  expect(lines[0]![0]).toMatchObject({ kind: 'comment' });
  expect(lines[1]!.some(token => token.kind === 'tag' && token.text === '<button')).toBe(true);
  expect(lines[1]!.some(token => token.kind === 'attribute' && token.text === 'disabled')).toBe(true);
  expect(lines[1]!.some(token => token.kind === 'string' && token.text === '"true"')).toBe(true);
  expect(highlightCodeLine('< 3', 'markup').tokens).toEqual([{ text: '< ', kind: 'plain' }, { text: '3', kind: 'number' }]);
});

it('highlights JSON values and keys and recognizes comments in supported languages', () => {
  const json = highlightCodeLine('{"enabled": true, "count": 5}', 'json').tokens;
  expect(json.some(token => token.text === '"enabled"' && token.kind === 'attribute')).toBe(true);
  expect(json.some(token => token.text === 'true' && token.kind === 'keyword')).toBe(true);
  expect(json.some(token => token.text === '5' && token.kind === 'number')).toBe(true);
  expect(highlightCodeLine('color: red;', 'css').tokens[0]).toMatchObject({ text: 'color', kind: 'attribute' });
  expect(highlightCodeLine('return value # note', 'python').tokens.at(-1)).toMatchObject({ kind: 'comment' });
  expect(highlightCodeLine('echo value # note', 'shell').tokens.at(-1)).toMatchObject({ kind: 'comment' });
  expect(highlightCodeLine('select * from items -- note', 'sql').tokens.at(-1)).toMatchObject({ kind: 'comment' });
});

it('keeps unsupported syntax as plain text and joins adjacent tokens of the same kind', () => {
  expect(highlightCodeLine('plain text', 'plain').tokens).toEqual([{ text: 'plain text', kind: 'plain' }]);
  expect(highlightCodeLine('/* first */', 'css').tokens).toEqual([{ text: '/* first */', kind: 'comment' }]);
});
