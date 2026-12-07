import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { useRepositoryOrder } from './repository-order.store';

const key = 'gitcosmos.repositoryOrder';
beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()); });
afterEach(() => vi.restoreAllMocks());
it('persists independent context orders, preserves hidden slots and appends newly registered repositories', () => {
  const order = useRepositoryOrder();
  expect(order.ordered('workspace:1', [1, 2, 3, 4])).toEqual([1, 2, 3, 4]);
  expect(order.move('workspace:1', [1, 2, 3, 4], [1, 3, 4], 3, 1)).toBe(true);
  expect(order.ordered('workspace:1', [1, 2, 3, 4])).toEqual([3, 2, 1, 4]);
  expect(order.ordered('all', [1, 2, 3, 4])).toEqual([1, 2, 3, 4]);
  expect(order.move('all', [1, 2, 3], [1, 2, 3], 1, 3)).toBe(true);
  setActivePinia(createPinia());
  const restored = useRepositoryOrder();
  expect(restored.ordered('workspace:1', [5, 4, 2, 1])).toEqual([2, 1, 4, 5]);
  expect(restored.ordered('all', [1, 2, 3])).toEqual([2, 3, 1]);
  expect(restored.ordered('workspace:2', [4, 1])).toEqual([4, 1]);
});
it.each(['broken', 'null', '[]', '42', '{"all":false}', '{"all":[3,3,"2",0,-1,null,1]}'])('sanitizes saved browser data: %s', saved => {
  localStorage.setItem(key, saved);
  expect(useRepositoryOrder().ordered('all', [1, 2, 3])).toEqual(saved.includes('[3,3') ? [3, 1, 2] : [1, 2, 3]);
});
it.each([[9, 1], [1, 9], [1, 1], [2, 1]])('ignores invalid or hidden drag endpoints (%s → %s)', (source, target) => {
  const order = useRepositoryOrder();
  expect(order.move('all', [1, 2, 3], [1, 3], source, target)).toBe(false);
  expect(localStorage.getItem(key)).toBeNull();
});
it('handles storage read/write failures and retains the new session order without corrupting other contexts', () => {
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('denied'); });
  const order = useRepositoryOrder();
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('quota'); });
  expect(order.move('all', [1, 1, -1, 2], [1, 2], 2, 1)).toBe(true);
  expect(order.ordered('all', [1, 2])).toEqual([2, 1]);
  expect(order.ordered('workspace:1', [1, 2])).toEqual([1, 2]);
});
