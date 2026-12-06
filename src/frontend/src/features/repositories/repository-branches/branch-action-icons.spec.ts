import { expect, it } from 'vitest';
import { branchActionIcons } from './branch-action-icons';
import { cosmicActionIconUrl } from '../../../shared/components/cosmic-loading/cosmic-action-icons';

it('uses only existing Cosmic artwork for the supported Git actions', () => {
  expect(branchActionIcons).toMatchObject({ fetch: 'fetch', pull: 'pull', push: 'push', merge: 'merge', rebase: 'rebase', interactiveRebase: 'rebase-edit', create: 'branch', tag: 'tags', stashApply: 'stashes', addSubmodule: 'submodules', remoteTest: 'remotes' });
  for (const icon of Object.values(branchActionIcons)) expect(cosmicActionIconUrl(icon)).toBeTruthy();
});
it('uses the supplied complementary artwork for recovery, editing and destructive actions', () => {
  expect(branchActionIcons).toMatchObject({ delete: 'delete', rename: 'rename', commitReset: 'reset', abort: 'abort', continue: 'continue', commitCherryPick: 'cherry-pick', commitRevert: 'revert', commitSquash: 'squash', commitFixup: 'fixup', commitDrop: 'drop', checkout: 'checkout', fastForward: 'fast-forward', setUpstream: 'upstream-set', unsetUpstream: 'upstream-unset' });
  for (const icon of Object.values(branchActionIcons)) expect(cosmicActionIconUrl(icon, 'white')).toBeTruthy();
});
