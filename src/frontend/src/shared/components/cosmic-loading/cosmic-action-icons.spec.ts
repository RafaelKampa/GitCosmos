import { expect, it } from 'vitest';
import { cosmicActionIconUrl, type CosmicActionIcon } from './cosmic-action-icons';

const existing: CosmicActionIcon[] = ['branch', 'commit', 'console', 'error', 'fetch', 'help', 'merge', 'orbit', 'orbit-planet', 'pull', 'pull-request', 'push', 'rebase', 'rebase-edit', 'remotes', 'search', 'settings', 'stashes', 'submodules', 'tags', 'warning', 'chevron-down'];
const additions: CosmicActionIcon[] = ['abort', 'add', 'checkout', 'cherry-pick', 'close', 'continue', 'copy', 'delete', 'discard', 'drop', 'edit', 'fast-forward', 'fixup', 'folder', 'ignore', 'move', 'next', 'previous', 'rename', 'reset', 'revert', 'save', 'squash', 'upstream-set', 'upstream-unset'];
const profileIcons: CosmicActionIcon[] = ['profile', 'profiles', 'profile-add', 'profile-remove', 'profile-edit', 'profile-check', 'login', 'logout'];
const whiteSources = import.meta.glob<string>('../../assets/icons/actions/white/*.svg', { eager: true, query: '?raw', import: 'default' });
const newSources = import.meta.glob<string>('../../assets/icons/actions/cosmic-violet/*.svg', { eager: true, query: '?raw', import: 'default' });
import originalChevron from '../../assets/icons/actions/cosmic-violet/git-chevron-down.svg?raw';

it.each([...existing, ...additions, ...profileIcons])('resolves real colored and white assets for %s without modifying their geometry', icon => {
  const color = cosmicActionIconUrl(icon); const white = cosmicActionIconUrl(icon, 'white');
  expect(color).toBeTruthy(); expect(white).toBeTruthy(); expect(white).not.toBe(color);
  const source = whiteSources[`../../assets/icons/actions/white/git-${icon}-cosmic-white.svg`]!;
  const svg = new DOMParser().parseFromString(source, 'image/svg+xml');
  expect(svg.querySelector('parsererror, linearGradient, script, foreignObject, image')).toBeNull();
  expect([...svg.querySelectorAll('[stroke]')].every(element => ['#FFFFFF', 'none'].includes(element.getAttribute('stroke')!))).toBe(true);
});
it('stores all 57 white icons and preserves the original Cosmic gradients, including future profile assets', () => {
  expect(Object.keys(whiteSources)).toHaveLength(57);
  for (const icon of [...additions, ...profileIcons]) {
    const source = newSources[`../../assets/icons/actions/cosmic-violet/git-${icon}-cosmic-violet.svg`]!;
    expect(source).toBeTruthy(); const svg = new DOMParser().parseFromString(source, 'image/svg+xml');
    expect(svg.querySelector('parsererror, script, foreignObject, image')).toBeNull();
    expect([...svg.querySelectorAll('stop')].map(stop => stop.getAttribute('stop-color'))).toEqual(['#EA580C', '#3B82F6', '#8B5CF6', '#8B5CF6']);
  }
});
it('matches the original chevron path, viewBox and stroke width exactly in white', () => {
  const parser = new DOMParser(); const original = parser.parseFromString(originalChevron, 'image/svg+xml');
  const white = parser.parseFromString(whiteSources['../../assets/icons/actions/white/git-chevron-down-cosmic-white.svg']!, 'image/svg+xml');
  expect(white.documentElement.getAttribute('viewBox')).toBe(original.documentElement.getAttribute('viewBox'));
  expect(white.querySelector('path')!.getAttribute('d')).toBe(original.querySelector('path')!.getAttribute('d'));
  expect(white.querySelector('path')!.getAttribute('stroke-width')).toBe(original.querySelector('path')!.getAttribute('stroke-width'));
  expect(white.querySelector('path')!.getAttribute('stroke')).toBe('#FFFFFF');
});
