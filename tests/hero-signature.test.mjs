import test from 'node:test';
import assert from 'node:assert/strict';
import {applyHeroSignature,validateHeroSignature,SIGNATURE_KINDS,SIGNATURE_SPECS} from '../public/hero-signature.js';
import {battleRoster,simulateRosterBattle} from '../battle-roster.js';
import {abilityImpact} from '../public/hero-ability-text.js';

const unit=(id,extra={})=>({id,hp:1000,maxHp:1000,attack:100,defense:100,speed:100,shield:0,lane:'front',...extra});
function cast(kind,value,{allies=[],enemies=[],targetId=null,actor={}}={}){
 const hero=unit('hero',{active:{effect:'burst',name:'x',signature:{kind,value}},...actor});
 const team=[hero,...allies],foes=enemies.length?enemies:[unit('e1'),unit('e2',{lane:'back'})];
 const events=applyHeroSignature({actor:hero,allies:team,enemies:foes,targetId,round:3,side:0});
 return {hero,team,foes,events};
}

test('every signature kind has a valid range and rejects values outside it',()=>{
 assert.equal(SIGNATURE_KINDS.length,14);
 for(const kind of SIGNATURE_KINDS){
  const {min,max,integer}=SIGNATURE_SPECS[kind];
  assert.doesNotThrow(()=>validateHeroSignature({kind,value:max},'fighter'));
  assert.throws(()=>validateHeroSignature({kind,value:max+(integer?1:.01)},'fighter'));
  assert.throws(()=>validateHeroSignature({kind,value:min/2},'fighter'));
 }
 assert.throws(()=>validateHeroSignature({kind:'selfHaste',value:2.5},'fighter'));
 assert.throws(()=>validateHeroSignature({kind:'targetWeaken',value:.05},'support'),/Target signature/);
 assert.throws(()=>validateHeroSignature({kind:'selfShield',value:.1,power:9},'tank'));
});

test('a fallen hero or a hero without a signature adds nothing',()=>{
 assert.deepEqual(cast('selfShield',.1,{actor:{hp:0}}).events,[]);
 assert.deepEqual(applyHeroSignature({actor:unit('a',{active:{effect:'burst',name:'x'}}),allies:[],enemies:[],round:1,side:0}),[]);
});

test('shields scale with the hero’s own defense and land on the right allies',()=>{
 const self=cast('selfShield',.12,{actor:{defense:150}});
 assert.deepEqual(self.events.map(e=>[e.action,e.target,e.value,e.signature]),[['shield','hero',18,'selfShield']]);
 const ally=cast('allyShield',.08,{allies:[unit('a1',{hp:400}),unit('a2',{hp:300,maxHp:500})]});
 assert.deepEqual(ally.events.map(e=>[e.target,e.value]),[['a1',8]]);
 const front=cast('frontShield',.06,{allies:[unit('f1'),unit('b1',{lane:'back'}),unit('dead',{hp:0})]});
 assert.deepEqual(front.events.map(e=>e.target),['f1']);
});

test('heals never exceed missing health and skip healthy allies',()=>{
 const self=cast('selfHeal',.08,{actor:{hp:990}});
 assert.deepEqual(self.events.map(e=>[e.target,e.value]),[['hero',10]]);assert.equal(self.hero.hp,1000);
 assert.deepEqual(cast('selfHeal',.08).events,[]);
 const ally=cast('allyHeal',.1,{allies:[unit('a1',{hp:900}),unit('a2',{hp:500})]});
 assert.deepEqual(ally.events.map(e=>[e.target,e.value]),[['a2',10]]);
 assert.equal(ally.hero.healing,10);
 const team=cast('teamHeal',.02,{actor:{hp:500},allies:[unit('a1',{hp:995}),unit('a2')]});
 assert.deepEqual(team.events.map(e=>[e.target,e.value]),[['a1',5],['hero',20]]);
});

test('enemy reductions pick their own targets and keep the 5-point floor',()=>{
 const target=cast('targetSunder',.1,{targetId:'e2'});
 assert.deepEqual(target.events.map(e=>[e.action,e.target]),[['armor-break','e2']]);assert.equal(target.foes[1].defense,90);
 assert.deepEqual(cast('targetWeaken',.1,{targetId:'gone'}).events,[]);
 const front=cast('frontSunder',.05);assert.deepEqual(front.events.map(e=>e.target),['e1']);
 const allBack=cast('frontSunder',.05,{enemies:[unit('b1',{lane:'back'}),unit('b2',{lane:'back'})]});assert.equal(allBack.events.length,2);
 const all=cast('allWeaken',.02,{enemies:[unit('e1'),unit('e2'),unit('dead',{hp:0})]});assert.deepEqual(all.events.map(e=>e.target),['e1','e2']);
 const strongest=cast('strongestWeaken',.1,{enemies:[unit('e1',{attack:90}),unit('e2',{attack:140})]});assert.deepEqual(strongest.events.map(e=>e.target),['e2']);assert.equal(strongest.foes[1].attack,126);
 const weakest=cast('weakestSunder',.1,{enemies:[unit('e1',{hp:800}),unit('e2',{hp:100,maxHp:500})]});assert.deepEqual(weakest.events.map(e=>e.target),['e2']);
 const floor=cast('targetWeaken',.1,{targetId:'e1',enemies:[unit('e1',{attack:5})]});assert.equal(floor.foes[0].attack,5);
});

test('speed gains respect the 150 cap and report the real gain',()=>{
 const self=cast('selfHaste',8,{actor:{speed:147}});assert.equal(self.hero.speed,150);assert.equal(self.events[0].value,3);
 const capped=cast('selfHaste',8,{actor:{speed:160}});assert.equal(capped.hero.speed,160);assert.equal(capped.events[0].value,0);
 const team=cast('teamHaste',3,{allies:[unit('a1'),unit('dead',{hp:0})]});assert.deepEqual(team.events.map(e=>[e.target,e.value]),[['a1',3],['hero',3]]);
});

test('the automatic battle records every hero’s signature on its special action',()=>{
 const seen=new Set();
 for(let start=0;start<battleRoster.length;start+=5){
  const ids=battleRoster.slice(start,start+5).map(h=>h.id);
  const foes=battleRoster.slice((start+25)%50,(start+25)%50+5).map(h=>h.id);
  for(let seed=0;seed<6;seed++){
   const result=simulateRosterBattle(ids.map((id,i)=>({id,power:80,lane:i<2?'front':'back'})),foes.map((id,i)=>({id,power:80,lane:i<2?'front':'back'})),{seed:'signature-'+start+'-'+seed});
   for(const event of result.log.filter(e=>e.signature)){
    const hero=battleRoster.find(h=>h.id===event.actor);
    assert.equal(event.signature,hero.active.signature.kind);
    assert.ok(Array.isArray(event.shieldSnapshot));
    assert.equal(event.heroSpecial,true);
    seen.add(event.actor);
   }
  }
 }
 assert.ok(seen.size>=45,`only ${seen.size} heroes showed their signature`);
});

test('every hero card names its signature in both languages and both lengths',()=>{
 for(const hero of battleRoster)for(const compact of [false,true]){
  assert.match(abilityImpact(hero.active,{compact}),/; İmza: /,hero.name);
  assert.match(abilityImpact(hero.active,{compact,english:true}),/; Signature: /,hero.name);
 }
});
