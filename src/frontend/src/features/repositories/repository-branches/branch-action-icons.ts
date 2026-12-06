import type { BranchOperation } from '../../../core/repositories/models/repository-branch.model';
import type { CosmicActionIcon } from '../../../shared/components/cosmic-loading/cosmic-action-icons';

export const branchActionIcons: Record<BranchOperation, CosmicActionIcon> = {
  fetch: 'fetch', pull: 'pull', push: 'push', tagPush: 'push', pullRequest: 'pull-request',
  merge: 'merge', rebase: 'rebase', commitRebase: 'rebase',
  interactiveRebase: 'rebase-edit', commitInteractiveRebase: 'rebase-edit',
  create: 'branch', commitCreate: 'branch', worktree: 'branch',
  tag: 'tags', commitTag: 'tags', tagDetails: 'tags',
  remoteDetails: 'remotes', remoteTest: 'remotes', addRemote: 'remotes',
  addSubmodule: 'submodules', initSubmodules: 'submodules', updateSubmodules: 'submodules',
  submoduleDetails: 'submodules', submoduleUpdate: 'submodules', stashApply: 'stashes',
  rename: 'rename', delete: 'delete', deleteRemote: 'delete', remoteDelete: 'delete',
  tagDelete: 'delete', submoduleDelete: 'delete', stashDelete: 'delete', stashRename: 'rename',
  checkout: 'checkout', checkoutRemote: 'checkout', commitCheckout: 'checkout',
  fastForward: 'fast-forward', setUpstream: 'upstream-set', unsetUpstream: 'upstream-unset',
  continue: 'continue', abort: 'abort', remoteEdit: 'save', submoduleMove: 'move',
  commitCherryPick: 'cherry-pick', commitRevert: 'revert', commitReset: 'reset',
  commitReword: 'edit', commitEdit: 'edit', commitSquash: 'squash', commitFixup: 'fixup', commitDrop: 'drop',
};
