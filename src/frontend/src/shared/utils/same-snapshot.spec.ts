import { expect, it } from 'vitest';
import { sameSnapshot } from './same-snapshot';
it.each([
  [null, null, true], [undefined, undefined, true], ['same', 'same', true], [1, 1, true], [true, true, true],
  [null, {}, false], [{}, null, false], [undefined, {}, false], [{}, undefined, false], [1, {}, false], [{}, 1, false],
  ['1', 1, false], [false, true, false], [[], {}, false], [{}, [], false], [[1], [], false], [{ a: 1 }, {}, false],
  [{ a: 1 }, { b: 1 }, false], [{ a: 1 }, { a: 2 }, false], [[1, 2], [2, 1], false],
  [{ a: 1, b: [true, null, { sha: 'a' }] }, { b: [true, null, { sha: 'a' }], a: 1 }, true],
  [{ a: { sha: 'a' } }, { a: { sha: 'b' } }, false], [[], [], true], [{}, {}, true],
])('compares JSON snapshot values without depending on property order: %j and %j', (left, right, expected) => { expect(sameSnapshot(left, right)).toBe(expected); });
