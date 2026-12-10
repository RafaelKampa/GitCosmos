import type { WorkspaceHistoryRow,WorkspaceSource } from './workspace-activity.store';
import type { WorkspaceCommitBatch } from './workspace-history-api.service';
export interface WorkspaceHistoryRecord { key:string;batchCommitId?:string;inferred:boolean;members:WorkspaceHistoryRow[];timestamp:number;subject:string; }
export function historyRecords(rows:readonly WorkspaceHistoryRow[],batches:readonly WorkspaceCommitBatch[],sources:readonly WorkspaceSource[]):WorkspaceHistoryRecord[] {
  const membership=new Map<string,WorkspaceCommitBatch>();
  for(const batch of batches)for(const member of batch.members)membership.set(member.repositoryId+':'+member.commit.sha,batch);
  const records=new Map<string,WorkspaceHistoryRecord>();
  for(const row of rows) {
    const identity=row.repositoryId+':'+row.commit.sha;
    const batch=membership.get(identity);
    const key=batch?.batchCommitId??identity;
    if(records.has(key))continue;
    const members=batch?batch.members.flatMap(member=>{
      const source=sources.find(source=>source.id===member.repositoryId);
      if(!source)return[];
      const loaded=rows.find(value=>value.repositoryId===member.repositoryId&&value.commit.sha===member.commit.sha);
      return[loaded?{...loaded,name:source.name}:{repositoryId:source.id,name:source.name,commit:member.commit}];
    }):[{...row,name:sources.find(source=>source.id===row.repositoryId)?.name??row.name}];
    records.set(key,{key,batchCommitId:batch?.batchCommitId,inferred:batch?.inferred??false,members,timestamp:Math.max(...members.map(member=>Date.parse(member.commit.authoredAt))),subject:row.commit.subject});
  }
  return [...records.values()].sort((left,right)=>right.timestamp-left.timestamp||left.key.localeCompare(right.key));
}
export function branchLabels(row:WorkspaceHistoryRow):string[] {
  return row.commit.refs.split(',').map(ref=>ref.trim().replace(/^HEAD -> /,'').replace(/^refs\/heads\//,'')).filter(ref=>ref&&!ref.startsWith('refs/')&&!ref.startsWith('tag:')&&!ref.startsWith('stash@'));
}
export function repositoryColor(id:number,sources:readonly WorkspaceSource[]) { return `var(--gc-graph-${Math.max(0,sources.findIndex(source=>source.id===id))%8+1})`; }
export function workspaceHistoryEdges(records:readonly WorkspaceHistoryRecord[],sources:readonly WorkspaceSource[],parallel:boolean,expanded:Readonly<Record<string,boolean>>,widths:readonly number[]=[]) {
  const nodes=new Map<string,{x:number;y:number}>();let height=0;
  for(const record of records){for(const row of record.members){const lane=Math.max(0,sources.findIndex(source=>source.id===row.repositoryId));const offset=sources.slice(0,lane).reduce((total,_,index)=>total+(widths[index]??90),90);nodes.set(row.repositoryId+':'+row.commit.sha,{x:parallel?offset+(widths[lane]??90)*.4:18+lane*18,y:height+36});}height+=72+(record.batchCommitId&&expanded[record.key]?record.members.length*72:0);}
  const edges:{path:string;color:string}[]=[];
  for(const record of records)for(const row of record.members){const node=nodes.get(row.repositoryId+':'+row.commit.sha)!;row.commit.parents.forEach((sha,index)=>{const parent=nodes.get(row.repositoryId+':'+sha);if(!parent)return;edges.push({color:repositoryColor(row.repositoryId,sources),path:index===0?`M ${node.x} ${node.y} L ${parent.x} ${parent.y}`:`M ${node.x} ${node.y} C ${node.x+24} ${node.y+24}, ${parent.x+24} ${parent.y-24}, ${parent.x} ${parent.y}`});});}
  return{edges,nodes,height};
}
