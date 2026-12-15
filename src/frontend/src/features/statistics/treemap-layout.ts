import type {TreeItem} from '../../core/statistics/statistics-api.service';
export interface TreeRectangle{item:TreeItem;x:number;y:number;width:number;height:number;}
/** Balanced area partitioning; zero-byte entries receive a one-byte visual minimum. */
export function treemapLayout(items:readonly TreeItem[]):TreeRectangle[]{
 const result:TreeRectangle[]=[];
 const sorted=[...items].sort((a,b)=>b.bytes-a.bytes||a.path.localeCompare(b.path));
 function place(nodes:TreeItem[],x:number,y:number,width:number,height:number){
  if(!nodes.length)return;
  if(nodes.length===1){result.push({item:nodes[0]!,x,y,width,height});return;}
  const total=nodes.reduce((sum,node)=>sum+Math.max(1,node.bytes),0);let weight=0,index=0;
  while(index<nodes.length-1&&weight<total/2)weight+=Math.max(1,nodes[index++]!.bytes);
  const fraction=weight/total;
  if(width>=height){place(nodes.slice(0,index),x,y,width*fraction,height);place(nodes.slice(index),x+width*fraction,y,width*(1-fraction),height);}
  else{place(nodes.slice(0,index),x,y,width,height*fraction);place(nodes.slice(index),x,y+height*fraction,width,height*(1-fraction));}
 }
 place(sorted,0,0,100,100);return result;
}
