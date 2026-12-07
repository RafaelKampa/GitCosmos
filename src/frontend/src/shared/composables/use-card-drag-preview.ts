import { onUnmounted } from 'vue';

// A DOM clone keeps the real card's typography/theme without an interactive
// duplicate or the browser's translucent native drag bitmap.
export function useCardDragPreview() {
  let preview: HTMLElement | undefined; let nativeImage: HTMLCanvasElement | undefined;
  let offsetX = 0; let offsetY = 0;
  let collection: HTMLElement | null = null;
  let slots: { id: number; x: number; y: number }[] = [];
  function target(event: DragEvent): number | undefined {
    if (!collection || !slots.length) return undefined;
    const rect = collection.getBoundingClientRect(); const x = event.clientX - rect.left; const y = event.clientY - rect.top;
    let nearest = slots[0]!; let distance = Infinity;
    for (const slot of slots) {
      const next = (slot.x - x) ** 2 + (slot.y - y) ** 2;
      if (next < distance) { nearest = slot; distance = next; }
    }
    return nearest.id;
  }
  function follow(event: DragEvent) {
    preview!.style.transform = `translate3d(${event.clientX - offsetX}px, ${event.clientY - offsetY}px, 0)`;
  }
  function stop() {
    document.removeEventListener('dragover', follow, true);
    preview?.remove(); nativeImage?.remove(); preview = undefined; nativeImage = undefined;
    collection = null; slots = [];
  }
  function start(event: DragEvent) {
    stop();
    if (!(event.currentTarget instanceof HTMLElement)) return;
    const source = event.currentTarget; const rect = source.getBoundingClientRect();
    collection = source.parentElement;
    if (collection) {
      const origin = collection.getBoundingClientRect();
      slots = Array.from(collection.children).filter(node => node.hasAttribute('data-repository-id')).map(node => {
        const bounds = node.getBoundingClientRect();
        return { id: Number(node.getAttribute('data-repository-id')), x: bounds.left - origin.left + bounds.width / 2, y: bounds.top - origin.top + bounds.height / 2 };
      });
    }
    offsetX = event.clientX - rect.left; offsetY = event.clientY - rect.top;
    preview = document.createElement('ul'); preview.className = 'repository-collection cards repository-drag-preview';
    preview.setAttribute('aria-hidden', 'true'); preview.inert = true; preview.style.width = rect.width + 'px';
    const card = source.cloneNode(true) as HTMLElement;
    card.classList.remove('is-dragging', 'is-drop-target'); card.removeAttribute('tabindex'); card.draggable = false;
    preview.append(card); document.body.append(preview); follow(event);
    if (event.dataTransfer?.setDragImage) {
      nativeImage = document.createElement('canvas'); nativeImage.width = 1; nativeImage.height = 1;
      nativeImage.className = 'repository-native-drag-image'; document.body.append(nativeImage);
      event.dataTransfer.setDragImage(nativeImage, 0, 0);
    }
    document.addEventListener('dragover', follow, true);
  }
  onUnmounted(stop);
  return { start, stop, target };
}
