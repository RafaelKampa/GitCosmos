import { afterEach, expect, it, vi } from 'vitest';
import { mount, type VueWrapper } from '@vue/test-utils';
import { defineComponent, h } from 'vue';
import { useCardDragPreview } from './use-card-drag-preview';

let page: VueWrapper | undefined;
afterEach(() => { page?.unmount(); page = undefined; vi.restoreAllMocks(); });
function setup() {
  let preview!: ReturnType<typeof useCardDragPreview>;
  page = mount(defineComponent({ setup() { preview = useCardDragPreview(); return () => h('ul', [h('li', { class: 'repository-entry is-dragging', tabindex: 0, 'data-repository-id': 1 }, 'Repository'), h('li', { 'data-repository-id': 2 }), h('li', { 'data-repository-id': 3 })]); } }));
  const source = page.get('.repository-entry').element as HTMLElement;
  const sourceBounds = vi.spyOn(source, 'getBoundingClientRect').mockReturnValue({ left: 10, top: 20, width: 300, height: 100 } as DOMRect);
  const second = page.get('[data-repository-id="2"]').element;
  const secondBounds = vi.spyOn(second, 'getBoundingClientRect').mockReturnValue({ left: 330, top: 20, width: 300, height: 100 } as DOMRect);
  vi.spyOn(page.get('[data-repository-id="3"]').element, 'getBoundingClientRect').mockReturnValue({ left: 10, top: 140, width: 300, height: 100 } as DOMRect);
  const collectionBounds = vi.spyOn(page.element, 'getBoundingClientRect').mockReturnValue({ left: 10, top: 20, width: 620, height: 220 } as DOMRect);
  function event(transfer?: unknown) {
    const drag = new MouseEvent('dragstart', { clientX: 40, clientY: 60 }) as DragEvent;
    Object.defineProperties(drag, { currentTarget: { value: source }, dataTransfer: { value: transfer } });
    return drag;
  }
  return { preview, event, source, second, sourceBounds, secondBounds, collectionBounds };
}
it('uses an inert opaque card clone, suppresses the native bitmap and follows the pointer without intercepting drops', () => {
  const f = setup(); const setDragImage = vi.fn();
  f.preview.start(f.event({ setDragImage }));
  const floating = document.body.querySelector<HTMLElement>('.repository-drag-preview')!;
  expect(floating.textContent).toBe('Repository'); expect(floating.inert).toBe(true); expect(floating.getAttribute('aria-hidden')).toBe('true');
  expect(floating.style.width).toBe('300px'); expect(floating.style.transform).toBe('translate3d(10px, 20px, 0)');
  expect(floating.firstElementChild?.classList.contains('is-dragging')).toBe(false);
  expect(floating.firstElementChild?.hasAttribute('tabindex')).toBe(false);
  expect(setDragImage).toHaveBeenCalledWith(expect.any(HTMLCanvasElement), 0, 0);
  expect(document.body.querySelector('.repository-native-drag-image')).not.toBeNull();
  const move = new MouseEvent('dragover', { clientX: 140, clientY: 160, cancelable: true });
  document.dispatchEvent(move); expect(floating.style.transform).toBe('translate3d(110px, 120px, 0)'); expect(move.defaultPrevented).toBe(false);
  f.preview.stop(); expect(document.body.querySelector('.repository-drag-preview')).toBeNull();
  expect(document.body.querySelector('.repository-native-drag-image')).toBeNull();
  document.dispatchEvent(new MouseEvent('dragover', { clientX: 0, clientY: 0 })); expect(floating.style.transform).toBe('translate3d(110px, 120px, 0)');
});
it('supports transfers without a custom-image API and removes previews on restart, invalid starts and unmount', () => {
  const f = setup(); f.preview.start(f.event());
  const first = document.body.querySelector('.repository-drag-preview')!;
  f.preview.start(f.event({})); expect(first.isConnected).toBe(false);
  expect(document.body.querySelectorAll('.repository-drag-preview')).toHaveLength(1);
  f.preview.start(new MouseEvent('dragstart') as DragEvent); expect(document.body.querySelector('.repository-drag-preview')).toBeNull();
  f.preview.start(f.event()); page!.unmount(); page = undefined;
  expect(document.body.querySelector('.repository-drag-preview')).toBeNull();
});
it('keeps a pointer in the same original grid slot while cards animate or the container scrolls', () => {
  const f = setup(); const pointer = (x: number, y: number) => new MouseEvent('dragover', { clientX: x, clientY: y }) as DragEvent;
  expect(f.preview.target(pointer(500, 60))).toBeUndefined(); f.preview.start(f.event());
  expect(f.preview.target(pointer(500, 60))).toBe(2);
  f.source.parentElement!.insertBefore(f.second, f.source);
  f.sourceBounds.mockReturnValue({ left: 330, top: 20, width: 300, height: 100 } as DOMRect);
  f.secondBounds.mockReturnValue({ left: 10, top: 20, width: 300, height: 100 } as DOMRect);
  for (let frame = 0; frame < 10; frame++) expect(f.preview.target(pointer(500, 60))).toBe(2);
  expect(f.preview.target(pointer(40, 60))).toBe(1); expect(f.preview.target(pointer(40, 180))).toBe(3);
  f.collectionBounds.mockReturnValue({ left: 10, top: -80, width: 620, height: 220 } as DOMRect);
  expect(f.preview.target(pointer(500, -40))).toBe(2);
  f.preview.stop(); expect(f.preview.target(pointer(500, 60))).toBeUndefined();
});
it('does not select a slot from an empty or detached collection', () => {
  const f = setup(); page!.findAll('[data-repository-id]').forEach(node => node.element.removeAttribute('data-repository-id'));
  f.preview.start(f.event()); expect(f.preview.target(f.event())).toBeUndefined();
  f.source.remove(); f.preview.start(f.event()); expect(f.preview.target(f.event())).toBeUndefined();
});
