import test from 'node:test';
import assert from 'node:assert/strict';
import {createLiveArenaLifecycle} from '../commander-live-arena-lifecycle.js';
import {createLiveCommanderAbilities} from '../commander-live-abilities.js';
import {createLiveCommanderCombat} from '../commander-live-combat.js';
import {createUltimateTargetWindow} from '../commander-ultimate-target-window.js';

function fixture(commanders=['defense','attack']){
 let now=0,tick;
 const matchKey='target-test:1';
 const hero=(id,speed)=>({id,hp:1000,maxHp:1000,attack:10,defense:10,shield:0,lane:'front',position:0,speed});
 const teams=[[hero('a',20)],[hero('b',10)]];
 const lifecycle=createLiveArenaLifecycle({ultimateTargetWindows:true,intervalMs:1000,clock:()=>now,scheduler:fn=>{tick=fn;return 1},canceller:()=>{}});
 const combat=createLiveCommanderCombat({round:1,abilities:createLiveCommanderAbilities({matchKey,energy:[100,100],now}),teams,commanders:commanders.map(commanderId=>({commanderId}))});
 lifecycle.begin({matchKey,tokens:['seat-A','seat-B'],combat,options:{parity:true}});
 return {setNow:t=>{now=t},tick:()=>tick(),snapshot:(token='seat-A')=>lifecycle.snapshot({matchKey,token,now}),
  open:(requestId,token='seat-A')=>lifecycle.openUltimate({matchKey,token,requestId,now}),
  cast:opts=>lifecycle.cast({matchKey,token:'seat-A',ability:'ultimate',requestId:'cast_step_123',now,...opts})};
}
test('an authenticated target request pauses both sides and preserves the scheduled next action',()=>{
 const f=fixture();
 f.setNow(500);f.open('target_A1');
 const first=f.snapshot(),opponent=f.snapshot('seat-B');
 assert.equal(first.ultimateTargeting.deadline,3500);
 assert.equal(first.ultimateTargeting.id,'target_A1');
 assert.equal(opponent.ultimateTargeting.id,undefined);
 assert.equal(opponent.abilities[1].canUseNormal,false);
 assert.throws(()=>f.open('target_B1','seat-B'),/zaten/);
 f.setNow(1000);
 assert.equal(f.open('target_A1').duplicate,true);
 assert.equal(f.snapshot().ultimateTargeting.deadline,3500);
 assert.equal(f.tick().advanced,false);
 assert.throws(()=>f.cast({targetWindowId:'target_A1',targetIds:['b']}),/living friendly/i);
 assert.equal(f.snapshot().abilities[0].ultimateEnergy,100);
 f.setNow(2000);
 f.cast({targetWindowId:'target_A1',targetIds:['a']});
 assert.equal(f.snapshot().ultimateTargeting,null);
 assert.equal(f.snapshot().abilities[0].ultimateEnergy,15);
 f.setNow(2400);assert.equal(f.tick().advanced,false);
 f.setNow(2500);assert.equal(f.tick().advanced,true);
});
test('stale target selection cannot cast and third timeout locks only the correct seat',()=>{
 const f=fixture();
 assert.throws(()=>f.cast({targetIds:['a']}),/açık değil/);
 f.open('target_A1');
 f.setNow(3000);
 assert.throws(()=>f.cast({targetWindowId:'target_A1',targetIds:['a']}),/açık değil/);
 assert.equal(f.snapshot().abilities[0].ultimateTargetRetryMs,10000);
 assert.throws(()=>f.open('target_A2'),/bekle/);
 f.setNow(13000);assert.throws(()=>f.open('target_A1'),/sona erdi/);f.open('target_A2');
 f.setNow(26000);f.open('target_A3');
 f.setNow(29000);
 const own=f.snapshot().abilities[0];
 assert.equal(own.ultimateTargetMisses,3);assert.equal(own.ultimateTargetLocked,true);
 assert.equal(own.ultimateEnergy,100);assert.equal(own.canUseUltimate,false);
 assert.equal(own.canUseNormal,true);
 assert.throws(()=>f.open('target_A4'),/hakkın bitti/);
 assert.equal(f.snapshot('seat-B').abilities[1].ultimateTargetLocked,false);
 f.open('target_B1','seat-B');
});
test('target retries are measured in resumed play, not an opponent’s paused window',()=>{
 const w=createUltimateTargetWindow();
 w.open({side:0,id:'target_A1',now:1000});
 assert.equal(w.status(0,4000).ultimateTargetRetryMs,10000);
 w.open({side:1,id:'target_B1',now:6000});
 assert.equal(w.status(0,7000).ultimateTargetRetryMs,8000);
 assert.equal(w.status(0,9000).ultimateTargetRetryMs,8000);
 assert.equal(w.status(0,17000).ultimateTargetRetryMs,0);
});
test('support with no fallen ally cannot consume a pause; bots cannot cast through a player pause',()=>{
 const f=fixture(['support','defense']);
 assert.throws(()=>f.open('target_A1'),/uygun hedef yok/);
 f.open('target_B1','seat-B');
 assert.throws(()=>f.cast({trustedAutoTarget:true,targetIds:['a']}),/duraklatıldı/);
 assert.equal(f.snapshot().abilities[0].ultimateEnergy,100);
});

