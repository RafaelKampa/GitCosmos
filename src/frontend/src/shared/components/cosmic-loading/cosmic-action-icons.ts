import type { CosmicIcon } from '../cosmic-dialog/cosmic-icons';

const coloredActions = import.meta.glob<string>('../../assets/icons/actions/cosmic-violet/*.svg', { eager: true, query: '?url', import: 'default' });
const whiteIcons = import.meta.glob<string>('../../assets/icons/actions/white/*.svg', { eager: true, query: '?url', import: 'default' });
import chevronDown from '../../assets/icons/actions/cosmic-violet/git-chevron-down.svg';

export type CosmicActionIcon = CosmicIcon | 'abort' | 'add' | 'checkout' | 'cherry-pick' | 'chevron-down' | 'close' | 'continue' | 'copy' | 'delete' | 'discard' | 'drop' | 'edit' | 'fast-forward' | 'fixup' | 'folder' | 'ignore' | 'move' | 'next' | 'previous' | 'rename' | 'reset' | 'revert' | 'save' | 'squash' | 'upstream-set' | 'upstream-unset' | 'profile' | 'profiles' | 'profile-add' | 'profile-remove' | 'profile-edit' | 'profile-check' | 'login' | 'logout';
export type CosmicIconTone = 'color' | 'white';
export function cosmicActionIconUrl(icon: CosmicActionIcon, tone: CosmicIconTone = 'color'): string {
  if (tone === 'white') return whiteIcons[`../../assets/icons/actions/white/git-${icon}-cosmic-white.svg`]!;
  if (icon === 'chevron-down') return chevronDown;
  return coloredActions[`../../assets/icons/actions/cosmic-violet/git-${icon}-cosmic-violet.svg`]!;
}
