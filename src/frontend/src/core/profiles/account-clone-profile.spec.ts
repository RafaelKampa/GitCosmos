import { afterEach, expect, it } from 'vitest';
import { selectAlternative, profileHeaders, clearAlternative } from './profile-transport';
afterEach(() => clearAlternative({ repositoryId: 0, workspaceId: 0 }));
it('does not let a previous temporary profile override the profile explicitly chosen for an account clone', () => {
  selectAlternative({ repositoryId: 0, workspaceId: 0 }, 'machine');
  expect(profileHeaders('/api/RepositoryCatalog/CloneRepository', JSON.stringify({ profileId: 7, remoteUrl: 'https://example.com/repo.git' }))).toEqual({});
  expect(profileHeaders('/api/RepositoryCatalog/CloneRepository', JSON.stringify({ remoteUrl: 'https://example.com/repo.git' }))).toEqual({ 'X-GitCosmos-Profile': 'machine' });
});
