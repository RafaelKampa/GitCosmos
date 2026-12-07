// jsdom does not implement matchMedia. PrimeVue Select subscribes to orientation
// changes even when its overlay is closed, so every component test needs this API.
const matchMedia = (media: string): MediaQueryList => Object.assign(new EventTarget(), {
  media,
  matches: false,
  onchange: null,
  addListener() {},
  removeListener() {},
}) as MediaQueryList;

Object.defineProperty(globalThis, 'matchMedia', { configurable: true, writable: true, value: matchMedia });
Object.defineProperty(window, 'matchMedia', { configurable: true, writable: true, value: matchMedia });
