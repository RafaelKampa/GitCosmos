export const cosmicIcons = import.meta.glob<string>('../../assets/icons/dialogs/*.svg', { eager: true, query: '?url', import: 'default' });
export type CosmicIcon = 'branch' | 'commit' | 'console' | 'error' | 'fetch' | 'help' | 'merge' | 'orbit' | 'orbit-planet' | 'pull' | 'pull-request' | 'push' | 'rebase' | 'rebase-edit' | 'remotes' | 'search' | 'settings' | 'stashes' | 'submodules' | 'tags' | 'warning';
export function cosmicIconUrl(icon: CosmicIcon) { return cosmicIcons[`../../assets/icons/dialogs/git-${icon}-cosmic-violet.svg`]; }
