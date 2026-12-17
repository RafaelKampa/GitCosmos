import advanced from '../../assets/icons/actions/cosmic-violet/git-advanced-actions-cosmic-violet.svg';
export const cosmicIcons = import.meta.glob<string>('../../assets/icons/actions/cosmic-violet/*.svg', { eager: true, query: '?url', import: 'default' });
export type CosmicIcon = 'advanced' | 'branch' | 'commit' | 'console' | 'error' | 'fetch' | 'help' | 'merge' | 'orbit' | 'orbit-planet' | 'pull' | 'pull-request' | 'push' | 'rebase' | 'rebase-edit' | 'remotes' | 'search' | 'settings' | 'stashes' | 'submodules' | 'tags' | 'warning';
export function cosmicIconUrl(icon: CosmicIcon) { return icon === 'advanced' ? advanced : cosmicIcons[`../../assets/icons/actions/cosmic-violet/git-${icon}-cosmic-violet.svg`]; }
