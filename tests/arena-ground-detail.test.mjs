import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,statSync,existsSync} from 'node:fs';
import {GROUND_DETAIL,bakeArenaGround} from '../public/arena-ground-detail.js';

const publicFile=path=>new URL('../public'+path,import.meta.url);
const stage=readFileSync(new URL('../public/arena-stage.js',import.meta.url),'utf8');

// A 2D context that records what was drawn, enough to check the bake order.
function fakeDoc(){
 const log=[];
 const context=canvas=>new Proxy({canvas,globalAlpha:1,globalCompositeOperation:'source-over'},{
  get(target,key){
   if(key in target)return target[key];
   if(key==='createRadialGradient'||key==='createLinearGradient')return ()=>({addColorStop(){}});
   if(key==='createPattern')return ()=>({});
   return (...args)=>{log.push({op:key,mode:target.globalCompositeOperation,alpha:target.globalAlpha,canvas,args});};
  },
  set(target,key,value){target[key]=value;return true;}
 });
 const doc={createElement:()=>{const canvas={width:0,height:0};canvas.getContext=()=>context(canvas);return canvas;}};
 return {doc,log};
}

test('every arena theme is lit, and each detail map is small, CC0 and credited',()=>{
 const credits=readFileSync(publicFile('/images/arena-themes/detail/CREDITS.md'),'utf8');
 assert.match(credits,/CC0/);
 let total=0;
 for(const theme of ['ruins','savanna','fjord']){
  const spec=GROUND_DETAIL[theme];assert.ok(spec,theme);
  assert.ok(stage.includes(`${theme}:{src:`),'the stage paints '+theme);
  if(!spec.src)continue;
  const file=publicFile(spec.src);assert.ok(existsSync(file),spec.src);
  const bytes=statSync(file).size;total+=bytes;
  assert.ok(bytes<120_000,`${spec.src} stays light for phones (${bytes} B)`);
  const head=readFileSync(file).subarray(0,12);assert.equal(head.toString('ascii',0,4),'RIFF');assert.equal(head.toString('ascii',8,12),'WEBP');
  assert.ok(credits.includes(spec.src.split('/').pop()),'credited: '+spec.src);
  assert.ok(credits.includes(spec.asset),'source named: '+spec.asset);
 }
 assert.ok(total<360_000,`all detail maps together stay under 360 KB (${total} B)`);
 assert.ok(GROUND_DETAIL.ruins.src,'the forest ruins floor has its stone photo');
});

test('the bake keeps the painting, adds the detail with soft light, then lights the floor',()=>{
 const {doc,log}=fakeDoc(),image={naturalWidth:1024,naturalHeight:1536},detail={naturalWidth:768,naturalHeight:768};
 const out=bakeArenaGround({doc,image,detail,spec:GROUND_DETAIL.ruins});
 assert.deepEqual([out.width,out.height],[1024,1536]);
 const onOut=log.filter(x=>x.canvas===out);
 assert.equal(onOut[0].op,'drawImage');assert.equal(onOut[0].args[0],image,'painting first, unchanged');
 const detailDraw=onOut.find(x=>x.op==='drawImage'&&x.args[0]!==image);
 assert.equal(detailDraw.mode,'soft-light');assert.equal(detailDraw.alpha,GROUND_DETAIL.ruins.strength);
 assert.ok(onOut.some(x=>x.mode==='multiply'),'edges sink into shade');
 assert.ok(onOut.indexOf(detailDraw)<onOut.findIndex(x=>x.mode==='multiply'),'grain before light');
});

test('a missing detail map still gives a lit floor, and odd inputs fall back to the painting',()=>{
 const image={naturalWidth:800,naturalHeight:600};
 const {doc,log}=fakeDoc(),out=bakeArenaGround({doc,image,detail:null,spec:GROUND_DETAIL.fjord});
 assert.notEqual(out,image);assert.ok(!log.some(x=>x.mode==='soft-light'&&x.op==='drawImage'));
 assert.equal(bakeArenaGround({doc,image,spec:null}),image);
 assert.equal(bakeArenaGround({doc:{createElement:()=>({})},image,spec:GROUND_DETAIL.fjord}),image);
 assert.equal(bakeArenaGround({doc,image:{naturalWidth:0,naturalHeight:0},spec:GROUND_DETAIL.fjord}).naturalWidth,0);
});

test('the stage bakes the base and optional detail, never per frame, and a failed detail map does not stop the fight',()=>{
 assert.match(stage,/spec\?\.src\?loadImage\(spec\.src\)\.catch\(\(\)=>null\)/);
 const tick=stage.slice(stage.indexOf('function tick('),stage.indexOf('function clear('));
 assert.ok(!tick.includes('bakeArenaGround'),'no bake inside the frame loop');
 assert.match(stage,/image\.naturalWidth\|\|image\.width/,'drawWorld accepts the baked canvas');
});
