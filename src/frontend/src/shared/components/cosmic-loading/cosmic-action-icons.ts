import { cosmicIconUrl, type CosmicIcon } from '../cosmic-dialog/cosmic-icons';

const coloredActions = import.meta.glob<string>('../../assets/icons/actions/*.svg', { eager: true, query: '?url', import: 'default' });
const whiteIcons = import.meta.glob<string>('../../assets/icons/white/*.svg', { eager: true, query: '?url', import: 'default' });
import chevronDown from '../../assets/icons/git/git-chevron-down.svg';

export type CosmicActionIcon = CosmicIcon | 'abort' | 'add' | 'checkout' | 'cherry-pick' | 'chevron-down' | 'close' | 'continue' | 'copy' | 'delete' | 'discard' | 'drop' | 'edit' | 'fast-forward' | 'fixup' | 'folder' | 'ignore' | 'move' | 'next' | 'previous' | 'rename' | 'reset' | 'revert' | 'save' | 'squash' | 'upstream-set' | 'upstream-unset' | 'profile' | 'profiles' | 'profile-add' | 'profile-remove' | 'profile-edit' | 'profile-check' | 'login' | 'logout';
export type CosmicIconTone = 'color' | 'white';
export function cosmicActionIconUrl(icon: CosmicActionIcon, tone: CosmicIconTone = 'color'): string {
  if (tone === 'white') return whiteIcons[`../../assets/icons/white/git-${icon}-cosmic-white.svg`]!;
  if (icon === 'chevron-down') return chevronDown;
  return cosmicIconUrl(icon as CosmicIcon) ?? coloredActions[`../../assets/icons/actions/git-${icon}-cosmic-violet.svg`]!;
}
