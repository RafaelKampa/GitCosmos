import {expect,it} from 'vitest';
import {historyRecords,branchLabels,repositoryColor,workspaceHistoryEdges} from './workspace-history-presentation';
import type {WorkspaceHistoryRow} from './workspace-activity.store';
const sources=[{id:1,name:'API'},{id:2,name:'Web'}];
const row=(repositoryId=1,sha='a',seconds=0):WorkspaceHistoryRow=>({repositoryId,name:repositoryId===1?'API':'Web',commit:{sha:sha.repeat(40),parents:[],author:'Author',email:'a@example.invalid',subject:'Subject',message:'Message',refs:'refs/heads/main, HEAD -> refs/heads/feature, refs/remotes/origin/main, tag: refs/tags/v1, stash@{0}',authoredAt:new Date(1800000000000+seconds*1000).toISOString()}});
it('preserves repository identity for shared SHAs and stable chronology for equal dates',()=>{
  const one=row(),two=row(2),older=row(1,'b',-60);const records=historyRecords([two,older,one],[],sources);
  expect(records.map(record=>record.key)).toEqual(['1:'+one.commit.sha,'2:'+two.commit.sha,'1:'+older.commit.sha]);expect(records[0]!.members).toEqual([one]);
  expect(branchLabels(one)).toEqual(['main','feature']);expect(branchLabels({...one,commit:{...one.commit,refs:''}})).toEqual([]);
  expect(repositoryColor(1,sources)).toBe('var(--gc-graph-1)');expect(repositoryColor(2,sources)).toBe('var(--gc-graph-2)');expect(repositoryColor(99,sources)).toBe('var(--gc-graph-1)');
});
it('deduplicates batches and includes missing page members only from the current workspace repository scope',()=>{
  const one=row(),two=row(2,'b',20),third=row(3,'c');const batch={batchCommitId:'batch',inferred:true,members:[{repositoryId:1,commit:one.commit},{repositoryId:2,commit:two.commit},{repositoryId:3,commit:third.commit}]};
  const record=historyRecords([one,two],[batch],sources)[0]!;expect(record.inferred).toBe(true);expect(record.members).toEqual([one,two]);expect(record.timestamp).toBe(Date.parse(two.commit.authoredAt));
  expect(historyRecords([one],[batch],sources)[0]!.members).toEqual([one,two]);expect(historyRecords([one],[batch],[sources[0]!])[0]!.members).toEqual([one]);
  expect(historyRecords([],[],sources)).toEqual([]);
});
it('draws parent edges only within the originating repository, including merges and expanded batch offsets',()=>{
  const newest=row(1,'a',30),parent=row(1,'b',20),other=row(2,'b',10),oldest=row(1,'c');newest.commit.parents=[parent.commit.sha,oldest.commit.sha,'unloaded'];
  const records=historyRecords([newest,parent,other,oldest],[],sources);const graph=workspaceHistoryEdges(records,sources,false,{});
  expect(graph.height).toBe(288);expect(graph.edges).toHaveLength(2);expect(graph.edges[0]!.path).toBe('M 18 36 L 18 108');expect(graph.edges[1]!.path).toContain('C 42 60');expect(graph.nodes.get('2:'+other.commit.sha)?.x).toBe(36);
  const parallel=workspaceHistoryEdges(records,sources,true,{});expect(parallel.nodes.get('1:'+newest.commit.sha)?.x).toBe(126);expect(parallel.nodes.get('2:'+other.commit.sha)?.x).toBe(216);
  const resized=workspaceHistoryEdges(records,sources,true,{},[200,130]);expect(resized.nodes.get('1:'+newest.commit.sha)?.x).toBe(170);expect(resized.nodes.get('2:'+other.commit.sha)?.x).toBe(342);
  const batch={...records[0]!,key:'batch',batchCommitId:'batch',members:[newest,other]};expect(workspaceHistoryEdges([batch,records[1]!],sources,true,{batch:true}).height).toBe(288);
  expect(workspaceHistoryEdges([batch],sources,true,{}).height).toBe(72);
});
