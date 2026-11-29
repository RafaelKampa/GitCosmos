import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { h } from 'vue';
import { mount, type VueWrapper } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import BranchContextMenu from './BranchContextMenu.vue';
import type { BranchItem } from '../../../core/repositories/models/repository-branch.model';
const branch: BranchItem = { name: 'feature', sha: 'a'.repeat(40), upstream: 'refs/remotes/origin/feature', isCurrent: false, isCheckedOut: false, isRemote: false, remote: '', sourceBranch: 'feature' };
let view: VueWrapper | undefined;
beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()); });
afterEach(() => { view?.unmount(); view = undefined; });
function render(item = branch) {
  view = mount(BranchContextMenu, { props: { branch: item, currentBranch: 'main', disabled: false }, attachTo: document.body, global: { stubs: { Teleport: true } }, slots: { default: ({ opened, menuId }: { opened: boolean; menuId: string }) => h('button', { class: 'branch-target', 'aria-haspopup': 'menu', 'aria-expanded': opened, 'aria-controls': opened ? menuId : undefined }, item.name) } });
  return view;
}
async function open(page: VueWrapper, x = 20, y = 40) { await page.get('.branch-target').trigger('contextmenu', { clientX: x, clientY: y }); }
it('opens the existing local actions by right click, without an ellipsis button or opening on left click', async () => {
  const page = render(); expect(page.find('.branch-options').exists()).toBe(false);
  await page.get('.branch-target').trigger('click'); expect(page.find('[role="menu"]').exists()).toBe(false); expect(page.emitted('open')).toBeUndefined();
  await open(page); expect(page.emitted('open')).toHaveLength(1);
  expect(page.findAll('[role="menuitem"]').map(item => item.attributes('data-operation'))).toEqual(['checkout', 'worktree', 'fastForward', 'push', 'pullRequest', 'merge', 'rebase', 'interactiveRebase', 'create', 'tag', 'setUpstream', 'unsetUpstream', 'rename', 'delete', 'copy']);
  expect(page.get('[data-operation="merge"]').text()).toContain('main'); expect(page.get('[data-operation="fastForward"]').text()).toContain('origin/feature');
  expect(page.get('.branch-target').attributes('aria-controls')).toBe(page.get('[role="menu"]').attributes('id'));
  expect(page.get('[role="menu"]').attributes('style')).toContain('left: 20px'); expect(page.get('[role="menu"]').attributes('style')).toContain('top: 40px');
  await page.get('[role="menu"]').trigger('pointerdown'); expect(page.find('[role="menu"]').exists()).toBe(true);
  await page.get('.branch-target').trigger('pointerdown'); expect(page.find('[role="menu"]').exists()).toBe(true);
  await page.get('[data-operation="rename"]').trigger('click'); expect(page.emitted('select')![0]).toEqual(['rename']); expect(page.find('[role="menu"]').exists()).toBe(false); expect(document.activeElement).toBe(page.get('.branch-target').element);
  await open(page); await page.get('.branch-target').trigger('click'); expect(page.find('[role="menu"]').exists()).toBe(false);
});
it('supports the context-menu key, Shift+F10, navigation, Escape and focus restoration', async () => {
  const page = render(); await page.get('.branch-target').trigger('keydown', { key: 'F10' }); expect(page.find('[role="menu"]').exists()).toBe(false);
  await page.get('.branch-target').trigger('keydown', { key: 'F10', shiftKey: true });
  expect(page.find('[role="menu"]').exists()).toBe(true); expect(document.activeElement).toBe(page.get('[data-operation="checkout"]').element);
  await page.get('[role="menu"]').trigger('keydown', { key: 'End' }); expect(document.activeElement).toBe(page.get('[data-operation="copy"]').element);
  await page.get('[role="menu"]').trigger('keydown', { key: 'Home' }); expect(document.activeElement).toBe(page.get('[data-operation="checkout"]').element);
  await page.get('[role="menu"]').trigger('keydown', { key: 'ArrowDown' }); await page.get('[role="menu"]').trigger('keydown', { key: 'ArrowUp' });
  await page.get('[role="menu"]').trigger('keydown', { key: 'Tab' });
  await page.get('[role="menu"]').trigger('keydown', { key: 'Escape' }); expect(document.activeElement).toBe(page.get('.branch-target').element);
  await page.get('.branch-target').trigger('keydown', { key: 'ContextMenu' }); expect(page.find('[role="menu"]').exists()).toBe(true);
});
it('positions the popup inside the viewport and closes on outside pointer or focus', async () => {
  const page = render(); await open(page, 100000, 100000);
  const style = (page.get('[role="menu"]').element as HTMLElement).style;
  expect(parseFloat(style.left)).toBeLessThanOrEqual(window.innerWidth - 312); expect(parseFloat(style.top) + parseFloat(style.maxHeight)).toBeLessThanOrEqual(window.innerHeight - 8);
  document.body.dispatchEvent(new Event('pointerdown', { bubbles: true })); await page.vm.$nextTick(); expect(page.find('[role="menu"]').exists()).toBe(false);
  document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
  await open(page); document.body.dispatchEvent(new Event('focusin', { bubbles: true })); await page.vm.$nextTick(); expect(page.find('[role="menu"]').exists()).toBe(false);
});
it('preserves remote actions and disables invalid or busy operations', async () => {
  const page = render({ ...branch, isRemote: true, name: 'origin/feature', remote: 'origin' }); await open(page);
  expect(page.findAll('[role="menuitem"]').map(item => item.attributes('data-operation'))).toEqual(['checkoutRemote', 'worktree', 'pull', 'merge', 'rebase', 'interactiveRebase', 'pullRequest', 'create', 'tag', 'remoteEdit', 'deleteRemote', 'copy']);
  await page.setProps({ branch: { ...branch, isCurrent: true, isCheckedOut: true, upstream: null }, currentBranch: '' });
  for (const operation of ['checkout', 'worktree', 'fastForward', 'merge', 'unsetUpstream', 'delete']) expect(page.get('[data-operation="' + operation + '"]').attributes('disabled')).toBeDefined();
  page.get('[data-operation="checkout"]').element.dispatchEvent(new MouseEvent('click', { bubbles: true })); expect(page.emitted('select')).toBeUndefined();
  await page.setProps({ disabled: true }); expect(page.findAll('[role="menuitem"]').every(item => item.attributes('disabled') !== undefined)).toBe(true);
  await page.get('[role="menu"]').trigger('keydown', { key: 'ArrowDown' }); await page.get('[role="menu"]').trigger('keydown', { key: 'Escape' });
  const count = page.emitted('open')!.length; await open(page); await page.get('.branch-target').trigger('keydown', { key: 'ContextMenu' }); await page.get('.branch-target').trigger('keydown', { key: 'F10', shiftKey: true });
  expect(page.find('[role="menu"]').exists()).toBe(false); expect(page.emitted('open')!).toHaveLength(count);
});
it('removes document listeners on unmount', async () => {
  const remove = vi.spyOn(document, 'removeEventListener'); const page = render(); await open(page); page.unmount(); view = undefined;
  expect(remove).toHaveBeenCalledWith('pointerdown', expect.any(Function)); expect(remove).toHaveBeenCalledWith('focusin', expect.any(Function));
});
