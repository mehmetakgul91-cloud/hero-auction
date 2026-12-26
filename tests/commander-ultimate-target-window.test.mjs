import test from 'node:test';
import assert from 'node:assert/strict';
import {createLiveCommanderAbilities} from '../commander-live-abilities.js';
import {createLiveCommanderCombat} from '../commander-live-combat.js';
import {createLiveArenaRegistry} from '../commander-live-arena-registry.js';
import {createLiveArenaPacer} from '../commander-live-arena-pacer.js';
import {createReadableBattleClock} from '../readable-battle-clock.js';

function setup(kind='defense') {
 const matchKey='targeting',token='left',other='right';
 const timeline=createReadableBattleClock({now:0});
 const registry=createLiveArenaRegistry({ultimateTargetWindows:true});
 const teams=['a','b'].map(prefix=>Array.from({length:5},(_,i)=>({id:prefix+i,role:'fighter',hp:900,maxHp:1000,attack:100,defense:40,shield:0,speed:2,lane:i<2?'front':'back',position:i})));
 if(kind==='support')teams[0][4].hp=0;
 const combat=createLiveCommanderCombat({teams,commanders:[{commanderId:kind},{commanderId:'attack'}],abilities:createLiveCommanderAbilities({matchKey,energy:[100,100],now:0})});
 registry.register({matchKey,tokens:[token,other],combat,timeline});
 const read=(now,t=token)=>registry.snapshot({matchKey,token:t,now});
 const open=(now,requestId,t=token)=>registry.openUltimate({matchKey,token:t,requestId,now});
 const cast=(now,targetWindowId,targetIds,t=token,requestId='cast_ulti01')=>registry.cast({matchKey,token:t,ability:'ultimate',requestId,targetIds,targetWindowId,now});
 return {matchKey,registry,timeline,token,other,read,open,cast};
}

test('authoritative pauses freeze both seats and the combat clock, without delaying beyond a valid tap',()=>{
 const {registry,matchKey,token,timeline,other,read,open,cast}=setup();
 const pacer=createLiveArenaPacer({registry,matchKey,token,timeline,intervalMs:900});
 pacer.start(0);
 open(750,'selection01');
 assert.equal(read(1500).ultimateTargeting.deadline,3750);
 assert.equal(read(1500,other).ultimateTargeting.id,undefined);
 assert.equal(read(1500,other).ultimateTargeting.side,0);
 assert.equal(read(1500,other).abilities[1].canUseNormal,false);
 assert.equal(read(1500).combatTime,read(750).combatTime);
 assert.equal(pacer.tick(1510).advanced,false);
 assert.throws(()=>open(1600,'selection02',other),/zaten/);
 assert.equal(open(1700,'selection01').duplicate,true);
 assert.equal(read(1700).ultimateTargeting.deadline,3750);
 assert.throws(()=>cast(2000,'selection01',['b0'],other),/açık değil/);
 assert.throws(()=>cast(2000,'selection01',['b0']),/living friendly hero/);
 assert.equal(read(2100).abilities[0].ultimateEnergy,100);
 const result=cast(2250,'selection01',['a0']);
 assert.equal(result.duplicate,false);
 assert.equal(read(2250).ultimateTargeting,null);
 assert.equal(read(2250).abilities[0].ultimateEnergy,15);
 assert.equal(cast(2251,'selection01',['a0']).duplicate,true);
 // The commander then stands on the field for 2200 ms of frozen combat time.
 assert.equal(pacer.tick(4599).advanced,false);
 assert.equal(pacer.tick(4600).advanced,true);
});

test('three timeouts enforce ten seconds of resumed play, keep energy, and lock only the requesting seat',()=>{
 const {read,open,cast,other}=setup('attack');
 assert.throws(()=>cast(899,'selection01',['b0']),/açık değil/);
 open(1000,'selection01');
 assert.equal(read(3999).abilities[0].ultimateTargetMisses,0);
 assert.equal(read(4000).abilities[0].ultimateTargetMisses,1);
 assert.equal(read(4000).abilities[0].ultimateTargetRetryMs,10000);
 assert.equal(read(4000).abilities[0].ultimateEnergy,100);
 assert.throws(()=>cast(4000,'selection01',['b0']),/süresi doldu/);
 assert.throws(()=>open(13999,'selection02'),/bekle/);
 assert.throws(()=>open(14000,'selection01'),/sona erdi/);
 open(14000,'selection02');
 assert.equal(read(17000).abilities[0].ultimateTargetMisses,2);
 assert.throws(()=>open(26999,'selection03'),/bekle/);
 open(27000,'selection03');
 const own=read(30000).abilities[0];
 assert.equal(own.ultimateTargetMisses,3);
 assert.equal(own.ultimateTargetLocked,true);
 assert.equal(own.canUseUltimate,false);
 assert.equal(own.canUseNormal,true);
 assert.equal(own.ultimateEnergy,100);
 assert.equal(read(30000,other).abilities[1].canUseUltimate,true);
 assert.throws(()=>open(50000,'selection04'),/hakkın bitti/);
 open(50000,'selection05',other);
 assert.equal(read(50001,other).ultimateTargeting.side,1);
 assert.equal(setup('attack').read(50000).abilities[0].ultimateTargetMisses,0);
});

test('support can open and revive a fallen ally; invalid selection leaves the window intact',()=>{
 const {read,open,cast}=setup('support');
 open(1000,'selection01');
 assert.throws(()=>cast(1500,'selection01',['a0']),/fallen friendly hero/);
 assert.equal(read(1500).ultimateTargeting.id,'selection01');
 cast(2000,'selection01',['a4']);
 assert.equal(read(2000).teams[0][4].hp,550);
 assert.deepEqual(read(2000).ultimateUsed,[true,false]);
});
