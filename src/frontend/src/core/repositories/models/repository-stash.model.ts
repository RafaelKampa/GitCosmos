export interface GitStash { reference: string; sha: string; message: string; createdAt: string; }
export interface GitStashList { entries: GitStash[]; hasMore: boolean; }
export interface GitStashFile { path: string; status: string; area: 'staged' | 'working' | 'untracked'; }
