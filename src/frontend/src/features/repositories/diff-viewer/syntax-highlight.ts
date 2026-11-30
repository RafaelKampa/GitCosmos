export interface SyntaxToken {
  text: string;
  kind: 'plain' | 'keyword' | 'type' | 'string' | 'comment' | 'number' | 'function' | 'tag' | 'attribute';
}

type Language = 'csharp' | 'javascript' | 'json' | 'markup' | 'css' | 'python' | 'shell' | 'sql' | 'plain';

const keywords: Record<Exclude<Language, 'plain'>, ReadonlySet<string>> = {
  csharp: new Set('abstract as async await bool break byte case catch char checked class const continue decimal default delegate do double else enum event explicit extern false finally fixed float for foreach goto if implicit in int interface internal is lock long namespace new null object operator out override params private protected public readonly ref return sbyte sealed short sizeof stackalloc static string struct switch this throw true try typeof uint ulong unchecked unsafe ushort using var virtual void volatile while record required init get set value when yield task'.split(' ')),
  javascript: new Set('as async await break case catch class const continue debugger default delete do else export extends false finally for from function get if import in instanceof let new null of return set static super switch this throw true try typeof var void while with yield interface type enum implements declare public private protected readonly abstract'.split(' ')),
  json: new Set(['true', 'false', 'null']),
  markup: new Set('async await const export false function if import let new null return this throw true try var while'.split(' ')),
  css: new Set(['important', 'inherit', 'initial', 'unset', 'revert']),
  python: new Set('and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield False None True'.split(' ')),
  shell: new Set('if then else elif fi for while in do done case esac function select time coproc until'.split(' ')),
  sql: new Set('add all alter and any as asc begin between by case cast check column constraint create cross current_date current_time database default delete desc distinct drop else end exists false fetch for foreign from full grant group having in index inner insert into is join key left like limit not null offset on or order outer primary references right rollback row select set table then true union unique update values view when where'.split(' ')),
};

const languageByExtension: Record<string, Language> = {
  cs: 'csharp', csx: 'csharp',
  js: 'javascript', jsx: 'javascript', mjs: 'javascript', cjs: 'javascript', ts: 'javascript', tsx: 'javascript', vue: 'markup',
  json: 'json', jsonc: 'json',
  html: 'markup', htm: 'markup', xml: 'markup', svg: 'markup', md: 'markup',
  css: 'css', scss: 'css', sass: 'css', less: 'css',
  py: 'python', pyw: 'python',
  sh: 'shell', bash: 'shell', zsh: 'shell', ps1: 'shell', psm1: 'shell',
  sql: 'sql',
};

export function languageForPath(path: string): Language {
  const name = path.replace(/\\/g, '/').split('/').at(-1)!.toLowerCase();
  if (name === 'dockerfile' || name === 'makefile' || name === '.gitignore') return 'shell';
  const extension = name.includes('.') ? name.slice(name.lastIndexOf('.') + 1) : '';
  return languageByExtension[extension] ?? 'plain';
}

function tokenKind(value: string, language: Language, next: string): SyntaxToken['kind'] {
  if (keywords[language as keyof typeof keywords]?.has(value)) return 'keyword';
  if (/^(?:0[xX][\da-fA-F]+|\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)[a-zA-Z]*$/.test(value)) return 'number';
  if (next === '(') return 'function';
  if (/^[A-Z][A-Za-z\d_]*$/.test(value)) return 'type';
  return 'plain';
}

function push(tokens: SyntaxToken[], text: string, kind: SyntaxToken['kind']) {
  const last = tokens.at(-1);
  if (last?.kind === kind) last.text += text;
  else tokens.push({ text, kind });
}

export function highlightCodeLine(source: string, language: Language, inBlockComment = false): { tokens: SyntaxToken[]; inBlockComment: boolean } {
  const tokens: SyntaxToken[] = [];
  let index = 0;
  while (index < source.length) {
    const rest = source.slice(index);
    if (inBlockComment) {
      const closer = language === 'markup' ? '-->' : '*/'; const end = rest.indexOf(closer);
      if (end < 0) { push(tokens, rest, 'comment'); break; }
      push(tokens, rest.slice(0, end + closer.length), 'comment'); index += end + closer.length; inBlockComment = false; continue;
    }
    if ((language === 'markup' && rest.startsWith('<!--')) || rest.startsWith('/*')) {
      const opener = language === 'markup' ? '<!--' : '/*'; const closer = language === 'markup' ? '-->' : '*/'; const end = rest.indexOf(closer, opener.length);
      if (end < 0) { push(tokens, rest, 'comment'); inBlockComment = true; break; }
      push(tokens, rest.slice(0, end + closer.length), 'comment'); index += end + closer.length; continue;
    }
    if (rest.startsWith('//') || ((language === 'python' || language === 'shell') && rest.startsWith('#')) || (language === 'sql' && rest.startsWith('--'))) {
      push(tokens, rest, 'comment'); break;
    }
    const stringStart = language === 'csharp' && rest.startsWith('@"') ? 1 : 0;
    const quote = rest[stringStart];
    if (quote === '"' || quote === "'" || quote === '`') {
      let end = stringStart + 1;
      while (end < rest.length) {
        if (rest[end] === '\\') { end += 2; continue; }
        if (rest[end] === quote) { end++; if (language === 'csharp' && stringStart === 1 && rest[end] === '"') { end++; continue; } break; }
        end++;
      }
      const kind = language === 'json' && rest.slice(end).trimStart().startsWith(':') ? 'attribute' : 'string';
      push(tokens, rest.slice(0, end), kind); index += end; continue;
    }
    if (language === 'markup' && rest[0] === '<') {
      const tag = /^<\/?[A-Za-z][\w:.-]*/.exec(rest);
      if (tag) { push(tokens, tag[0], 'tag'); index += tag[0].length; continue; }
    }
    if (language === 'markup' && /^[A-Za-z_:][\w:.-]*(?=\s*=)/.test(rest)) {
      const attribute = /^[A-Za-z_:][\w:.-]*/.exec(rest)![0]; push(tokens, attribute, 'attribute'); index += attribute.length; continue;
    }
    const word = /^(?:[A-Za-z_$][\w$]*|(?:0[xX][\da-fA-F]+|\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)[a-zA-Z]*)/.exec(rest);
    if (word) {
      const value = word[0]; const next = rest.slice(value.length).trimStart()[0] ?? '';
      const kind = ((language === 'json' || language === 'css') && next === ':') ? 'attribute' : tokenKind(value, language, next);
      push(tokens, value, kind); index += value.length; continue;
    }
    push(tokens, source[index]!, 'plain'); index++;
  }
  return { tokens, inBlockComment };
}

export function highlightCodeLines(lines: readonly string[], path: string): SyntaxToken[][] {
  const language = languageForPath(path); let inBlockComment = false;
  return lines.map(line => {
    const result = highlightCodeLine(line, language, inBlockComment); inBlockComment = result.inBlockComment; return result.tokens;
  });
}
