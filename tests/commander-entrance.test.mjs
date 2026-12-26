import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {COMMANDERS,COMMANDER_ACT,COMMANDER_SCALE,commanderFrame,commanderSpot,playCommander} from '../public/arena-stage-commander.js';
import {COMMANDER_ENTRANCE_MS} from '../public/commander-timing.js';
import {createUltimateTargetWindow} from '../commander-ultimate-target-window.js';
import {createLiveArenaRegistry} from '../commander-live-arena-registry.js';
import {createLiveArenaPacer} from '../commander-live-arena-pacer.js';
import {createReadableBattleClock} from '../readable-battle-clock.js';
import {createLiveCommanderAbilities} from '../commander-live-abilities.js';
import {createLiveCommanderCombat} from '../commander-live-combat.js';
const kinds=['attack','defense','magic','support'];
const hero=(x,y,side)=>({x,y,size:100,side});
function record(kind,side,options={}){
 const effects=[],runs=[],draws=[];
 const ctx=new Proxy({},{get:(t,k)=>k in t?t[k]:k==='drawImage'?(image,...a)=>draws.push(a):['createRadialGradient','createLinearGradient'].includes(k)?()=>({addColorStop(){}}):()=>{},set:(t,k,v)=>{t[k]=v;return true;}});
 const stage={width:378,height:526,glow:()=>({}),effect:(life,layer,draw,delay=0)=>effects.push({life,layer,draw,delay}),at:(delay,run)=>runs.push({delay,run}),spray(){},shake(){}};
 const target=options.target===undefined?hero(side?240:140,260,0):options.target,team=[hero(side?240:140,160,side),hero(side?240:140,300,side)];
 playCommander({stage,sheet:{sheet:{},cw:384,ch:384},kind,side,target,team:target&&kind==='defense'?[target,...team]:team,size:100,seconds:COMMANDER_ENTRANCE_MS/1000,reduced:!!options.reduced});
 for(const e of effects)for(const p of [0,.1,.3,.5,.75,.99])e.draw(ctx,p);
 for(const r of runs)r.run();
 return {effects,runs,draws};
}
test('every commander has painted frames, leaves within the server hold and draws on both sides',()=>{
 for(const kind of kinds)for(const side of [0,1])for(const reduced of [false,true])for(const target of [undefined,null]){
  assert.ok(fs.statSync(new URL('../public'+COMMANDERS[kind].src,import.meta.url)).size<520_000);
  const {effects,runs,draws}=record(kind,side,{reduced,target});assert.ok(draws.length>0);
  for(const e of effects)assert.ok(e.delay+e.life<=COMMANDER_ENTRANCE_MS/1000+.001,kind+' effect outlives the hold');
  for(const r of runs)assert.ok(r.delay<COMMANDER_ENTRANCE_MS/1000);
  if(reduced)assert.equal(runs.length,0,'no shake or sparks with reduced motion');
 }
});
test('the attack commander raises his sword first and points it at the target when the order lands',()=>{
 assert.equal(commanderFrame('attack',.2).cell,0);assert.equal(commanderFrame('attack',.7).cell,3);assert.equal(commanderFrame('attack',COMMANDER_ACT).cell,2);
 for(const kind of kinds)for(const [,cell] of COMMANDERS[kind].frames)assert.equal(COMMANDERS[kind].points[cell].length,2);
});
test('he stays inside the arena, slightly larger than a hero, faces his target and never stands on it',()=>{
 assert.ok(COMMANDER_SCALE>1.2&&COMMANDER_SCALE<1.6);
 for(const [width,height] of [[320,440],[378,526],[1100,600]])for(const kind of kinds)for(const side of [0,1])for(const tx of [.15,.35,.65,.85])for(const ty of [.3,.6,.95]){
  const target={x:width*tx,y:height*ty,size:90},spot=commanderSpot({kind,side,target,team:[target],width,height,size:90});
  assert.ok(spot.x-spot.size*.42>=-.01&&spot.x+spot.size*.42<=width+.01&&spot.y<=height&&spot.y-spot.size>=0);
  if(kind==='defense')assert.equal(spot.face,side?-1:1,'the defender looks at the enemy');
  else assert.equal(spot.face,target.x>=spot.x?1:-1);
 }
});
test('combat time freezes exactly for the entrance and then continues without a jump',()=>{
 const w=createUltimateTargetWindow();w.hold(1000,2200);
 assert.equal(w.activeTime(1000),1000);assert.equal(w.activeTime(2500),1000);assert.equal(w.activeTime(3200),1000);assert.equal(w.activeTime(3300),1100);
 assert.equal(w.holdRemaining(1500),1700);assert.equal(w.holdRemaining(3200),0);
});
test('server: no hero acts while a commander is on the field, normal abilities keep the pace',()=>{
 for(const ability of ['ultimate','normal']){
  const unit=(id,i)=>({id,role:'fighter',hp:5000,maxHp:5000,attack:50,defense:20,speed:50,shield:0,position:i,lane:i<2?'front':'back'});
  const teams=['a','b'].map(p=>Array.from({length:5},(_,i)=>unit(p+i,i))),profile={commanderId:'defense',levels:{attack:0,defense:0,magic:0,support:0}};
  const combat=createLiveCommanderCombat({teams,commanders:[profile,profile],abilities:createLiveCommanderAbilities({matchKey:'m',energy:[100,100],now:0})});
  const registry=createLiveArenaRegistry({ultimateTargetWindows:true}),timeline=createReadableBattleClock({now:0});
  registry.register({matchKey:'m',tokens:['l','r'],combat,timeline,options:{parity:true}});
  const pacer=createLiveArenaPacer({registry,matchKey:'m',token:'l',readablePacing:true,timeline,clock:()=>0});pacer.start(0);
  let now=0;while(!pacer.tick(now).advanced)now+=50;
  registry.cast({matchKey:'m',token:'l',ability,requestId:'request-01',trustedAutoTarget:true,now,...(ability==='ultimate'?{targetIds:['a0']}:{})});
  const cast=now;let next=null;for(;now<cast+9000&&next===null;now+=50)if(pacer.tick(now).advanced)next=now-cast;
  if(ability==='ultimate'){assert.ok(next>=2200,'waited '+next);assert.throws(()=>registry.cast({matchKey:'m',token:'r',ability:'normal',requestId:'request-02',now:cast+2100}),/efekti sürüyor/);}
  else assert.ok(next<2200,'unchanged '+next);
  assert.doesNotThrow(()=>registry.cast({matchKey:'m',token:'r',ability:'normal',requestId:'request-03',now:cast+(ability==='ultimate'?2200:4000)}));
 }
});
