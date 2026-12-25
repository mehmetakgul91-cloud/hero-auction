import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {arenaImpactReaction,impactVector} from '../public/arena-motion.js';
const box=(left,top)=>({left,top,width:40,height:40});
function fixture({dead=false}={}){
 const calls=[],nodes=[],body={name:'body'},portrait={name:'portrait'};
 const target={classList:{contains:c=>dead&&c==='dead'},getBoundingClientRect:()=>box(100,0),ownerDocument:{createElement:()=>({setAttribute(){}})},querySelector:s=>s==='.arena-silhouette-body'?body:portrait};
 return {calls,nodes,body,args:{actor:{getBoundingClientRect:()=>box(0,0)},target,arena:{name:'arena'},effects:{animate:(el,frames,options)=>calls.push({el,frames,options}),node:(...a)=>nodes.push(a)}}};
}
test('a struck hero recoils away from the attacker and settles at home',()=>{
 const f=fixture();assert.deepEqual(impactVector(f.args.actor,f.args.target),{x:1,y:0});arenaImpactReaction(f.args);
 assert.equal(f.calls.length,1);assert.equal(f.calls[0].el,f.body);assert.match(f.calls[0].frames[1].translate,/^9\.0px/);assert.equal(f.calls[0].frames.at(-1).translate,'0px 0px');assert.equal(f.nodes.length,1);
});
test('only strong direct hits shake the arena; a defeated hero keeps its fall',()=>{
 const strong=fixture();arenaImpactReaction({...strong.args,strong:true});assert.equal(strong.calls.at(-1).el.name,'arena');
 const splash=fixture();arenaImpactReaction({...splash.args,strong:true,splash:true});assert.equal(splash.calls.length,1);assert.equal(splash.nodes.length,0);
 const dead=fixture({dead:true});arenaImpactReaction(dead.args);assert.ok(dead.calls[0].frames.every(x=>!('translate' in x)));
 assert.doesNotThrow(()=>arenaImpactReaction({target:null,effects:null}));
});
test('all repeating arena motion respects reduced motion',()=>{
 const css=readFileSync(new URL('../public/arena-motion.css',import.meta.url),'utf8');
 const outside=css.replace(/@media\(prefers-reduced-motion:no-preference\)\{[\s\S]*?\n\}/g,'');assert.doesNotMatch(outside,/infinite/);
});
import {finaleFrames,createArenaFinale,arenaImpactMark,ARENA_MARK_IDS} from '../public/arena-motion.js';
import {createArenaSfx,ARENA_SOUND_IDS} from '../public/arena-sfx.js';
import {heroAttackSignature} from '../public/hero-attack-effects.js';
test('finale zoom stays inside the arena box and always returns to normal scale',()=>{
 const width=378,height=668;
 for(const [x,y] of [[40,300],[340,640],[190,20]]){
  const frames=finaleFrames({width,height,x,y});assert.equal(Number(frames.at(-1).scale),1);assert.equal(frames.at(-1).offset,1);
  for(const f of frames){const s=Number(f.scale),[t,r,b,l]=f.clipPath.match(/-?[\d.]+px/g).map(parseFloat);
   assert.ok(Math.abs(x+(l-x)*s)<.3);assert.ok(Math.abs(y+(t-y)*s)<.3);assert.ok(Math.abs(x+(width-r-x)*s-width)<.3);assert.ok(Math.abs(y+(height-b-y)*s-height)<.3);}
 }
});
test('finale marks only the committed winner and clears every timer and class',()=>{
 const classes=new Set(),timers=new Map();let id=0;
 const arena={isConnected:true,style:{},classList:{add:c=>classes.add(c),remove:(...c)=>c.forEach(x=>classes.delete(x))},getBoundingClientRect:()=>({left:0,top:0,width:300,height:500})};
 const finale=createArenaFinale({arena,setTimer:f=>(timers.set(++id,f),id),clearTimer:n=>timers.delete(n)});
 assert.equal(finale.play({fallen:null,winner:1}),true);assert.equal(finale.play({fallen:null,winner:0}),false);
 for(const f of timers.values())f();assert.deepEqual([...classes],['arena-win-red']);finale.clear();assert.equal(classes.size,0);assert.equal(timers.size,0);
 finale.play({fallen:null,winner:null});for(const f of timers.values())f();assert.equal(classes.size,0,'a draw has no celebrating side');finale.clear();
});
test('every attack signature has a trace and a sound; unknown marks are ignored',()=>{
 for(const [role,kind] of [['tank','strike'],['fighter','strike'],['assassin','strike'],['support','strike'],['energy','magic'],['energy','lightning']]){
  const id=heroAttackSignature({role},kind);assert.ok(ARENA_MARK_IDS.includes(id),id);assert.ok(ARENA_SOUND_IDS.includes(id),id);
 }
 for(const id of ['heal','shield','arrow'])assert.ok(ARENA_SOUND_IDS.includes(id));
 assert.doesNotThrow(()=>arenaImpactMark({target:{querySelector:()=>({})},effects:{},signature:'__proto__x'}));
});
test('sound never creates audio while muted and stays optional without Web Audio',()=>{
 let made=0;class Context{constructor(){made++;}}
 const muted=createArenaSfx({canPlay:()=>false,Context});muted.unlock();assert.equal(muted.play('blade'),false);assert.equal(made,0);
 const none=createArenaSfx({Context:null});none.unlock();assert.equal(none.play('blade'),false);assert.doesNotThrow(()=>none.silence());
});
