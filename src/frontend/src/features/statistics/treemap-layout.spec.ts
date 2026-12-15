import {expect,it} from 'vitest';
import {treemapLayout} from './treemap-layout';
import type {TreeItem} from '../../core/statistics/statistics-api.service';
const item=(path:string,bytes:number):TreeItem=>({path,bytes,files:1,kind:'file'});
it('handles empty and single-file trees without altering source order',()=>{
 expect(treemapLayout([])).toEqual([]);const file=item('one',5);expect(treemapLayout([file])).toEqual([{item:file,x:0,y:0,width:100,height:100}]);
});
it('partitions the whole area proportionally without overlap for varied files and empty blobs',()=>{
 const files=[item('empty',0),item('large',80),item('small',19),item('same-a',5),item('same-b',5)];const before=[...files];const rectangles=treemapLayout(files);expect(files).toEqual(before);expect(rectangles).toHaveLength(files.length);
 const total=files.reduce((sum,file)=>sum+Math.max(1,file.bytes),0);
 for(const rect of rectangles){expect(rect.width*rect.height).toBeCloseTo(10000*Math.max(1,rect.item.bytes)/total);expect(rect.x).toBeGreaterThanOrEqual(0);expect(rect.y).toBeGreaterThanOrEqual(0);expect(rect.x+rect.width).toBeLessThanOrEqual(100.00001);expect(rect.y+rect.height).toBeLessThanOrEqual(100.00001);}
 for(let a=0;a<rectangles.length;a++)for(let b=a+1;b<rectangles.length;b++){const left=rectangles[a]!,right=rectangles[b]!;const area=Math.max(0,Math.min(left.x+left.width,right.x+right.width)-Math.max(left.x,right.x))*Math.max(0,Math.min(left.y+left.height,right.y+right.height)-Math.max(left.y,right.y));expect(area).toBeCloseTo(0);}
 expect(rectangles.reduce((sum,rect)=>sum+rect.width*rect.height,0)).toBeCloseTo(10000);
});
it('lays out many files with stable identity and a minimal area for zero-byte entries',()=>{
 const files=Array.from({length:200},(_,id)=>item('file-'+id,id%11));expect(treemapLayout(files)).toHaveLength(200);expect(treemapLayout([item('a',0),item('b',0)]).map(rect=>rect.width*rect.height)).toEqual([5000,5000]);
});
