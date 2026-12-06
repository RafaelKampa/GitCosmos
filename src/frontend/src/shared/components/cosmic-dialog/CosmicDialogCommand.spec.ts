import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { mount, flushPromises } from '@vue/test-utils';
import Command from './CosmicDialogCommand.vue';
beforeEach(() => setActivePinia(createPinia())); afterEach(() => vi.unstubAllGlobals());
it('holds copy feedback, prevents duplicate copies and releases it after success', async () => {
  let done!: () => void; const copy = vi.fn().mockReturnValue(new Promise<void>(resolve => { done = resolve; })); vi.stubGlobal('navigator', { clipboard: { writeText: copy } });
  const wrapper = mount(Command, { props: { command: 'git status', expanded: true } });
  await wrapper.get('button').trigger('click'); expect(wrapper.find('.cosmic-spinner-ring').exists()).toBe(true); expect(wrapper.get('button').attributes('disabled')).toBeDefined();
  wrapper.get('button').element.dispatchEvent(new MouseEvent('click', { bubbles: true })); expect(copy).toHaveBeenCalledOnce();
  done(); await flushPromises(); expect(wrapper.find('.cosmic-spinner-ring').exists()).toBe(false); expect(wrapper.text()).toContain('Copiado'); wrapper.unmount();
});
it('handles copy failure and disabled state without losing manual selection', async () => {
  const copy = vi.fn().mockRejectedValue(new Error('denied')); vi.stubGlobal('navigator', { clipboard: { writeText: copy } });
  const wrapper = mount(Command, { props: { command: 'git status', busy: true, label: 'Plan', available: true } });
  wrapper.get('button').element.dispatchEvent(new MouseEvent('click', { bubbles: true })); expect(copy).not.toHaveBeenCalled();
  await wrapper.setProps({ busy: false }); await wrapper.get('button').trigger('click'); await flushPromises(); expect(wrapper.text()).toContain('Ctrl+C'); expect(wrapper.get('pre').text()).toBe('git status'); wrapper.unmount();
});
it.each([false, true])('ignores an old copy result after the command changes (failure=%s)', async failure => {
  let finish!: () => void; let fail!: () => void;
  vi.stubGlobal('navigator', { clipboard: { writeText: vi.fn().mockReturnValue(new Promise<void>((resolve, reject) => { finish = resolve; fail = () => reject(new Error('denied')); })) } });
  const wrapper = mount(Command, { props: { command: 'git status' } }); await wrapper.get('button').trigger('click'); await wrapper.setProps({ command: 'git diff' });
  if (failure) fail(); else finish(); await flushPromises(); expect(wrapper.get('[role="status"]').text()).toBe(''); wrapper.unmount();
});
it('supports empty available plans, hiding unavailable commands and emitting details changes', async () => {
  const wrapper = mount(Command, { props: { command: '' } }); expect(wrapper.find('details').exists()).toBe(false); await wrapper.setProps({ available: true });
  const details = wrapper.get('details'); (details.element as HTMLDetailsElement).open = true; await details.trigger('toggle'); expect(wrapper.emitted('toggle')?.at(-1)).toEqual([true]); expect(wrapper.find('button').exists()).toBe(false); wrapper.unmount();
});
