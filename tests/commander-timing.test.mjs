import test from 'node:test';
import assert from 'node:assert/strict';
import {commanderTimingReady,COMMANDER_NORMAL_STYLES} from '../public/commander-timing.js';
import {commanderAbilityStats,commanderComebackEnergy} from '../public/commander-ability-rules.js';
import {applyLiveCommanderEffect} from '../commander-live-effects.js';
import {createLiveCommanderAbilities} from '../commander-live-abilities.js';
import {createLiveCommanderCombat,beginServerCombatRound} from '../commander-live-combat.js';
import {createLiveArenaRegistry} from '../commander-live-arena-registry.js';
import {validateCommanderProfile} from '../arena-commanders.js';
import {prepareLiveArenaTeams} from '../commander-live-team-preparation.js';
import {battleRoster,battleCard} from '../battle-roster.js';
import {simulateBattle} from '../battle-engine.js';
import {heroBond,COMMANDER_BONDS} from '../public/team-bonds.js';
const roles=['fighter','assassin','tank','support','energy'];
const teams=(hp=1000)=>[0,1].map(side=>roles.map((role,i)=>({id:side+'-'+i,role,hp,maxHp:1000,attack:200,defense:200,shield:0,position:i,lane:i<2?'front':'back'})));
const profile=(commanderId,normalStyle,level=0)=>({commanderId,levels:{attack:0,defense:0,magic:0,support:0,[commanderId]:level},...(normalStyle===undefined?{}:{normalStyle})});
const cast=(id,{style,round=2,input=teams(600)}={})=>applyLiveCommanderEffect(input,{side:0,ability:'normal',commanderId:id,commanderProfile:profile(id,style),round,targetIds:id==='magic'?['1-2']:undefined});
const amount=out=>out.log.at(-1).impacts.filter(i=>['damage','shield','heal'].includes(i.kind)).reduce((n,i)=>n+i.value,0);

test('defense and magic double when a rival special is coming, and never after the rival has acted',()=>{
 for(const id of ['defense','magic']){
  const early=cast(id,{round:2}),right=cast(id,{round:3});
  assert.equal(early.log.at(-1).timing,undefined);assert.equal(right.log.at(-1).timing,true);
  assert.ok(Math.abs(amount(right)-2*amount(early))<=5,id);
  const acted=teams(600);for(const u of acted[1])u.lastActionRound=3;
  assert.equal(commanderTimingReady({commanderId:id,teams:acted,side:0,round:3}),false);
 }
});
test('attack and support react to a low-health enemy or ally on either seat',()=>{
 for(const side of [0,1])for(const [id,where] of [['attack',1-side],['support',side]]){
  const t=teams();assert.equal(commanderTimingReady({commanderId:id,teams:t,side,round:2}),false);
  t[where][3].hp=0;assert.equal(commanderTimingReady({commanderId:id,teams:t,side,round:2}),false,'the dead do not count');
  t[where][2].hp=349;assert.equal(commanderTimingReady({commanderId:id,teams:t,side,round:2}),true);
 }
});
test('focused styles touch one hero; Arcane Blast hits harder but never stuns',()=>{
 for(const id of ['attack','defense','support']){
  const input=teams(600);input[0][4].hp=input[1][4].hp=500;
  const impacts=cast(id,{style:1,input}).log.at(-1).impacts;
  assert.ok(impacts.length>=1&&impacts.every(i=>i.target.endsWith('-4')),id);
 }
 const stun=cast('magic'),blast=cast('magic',{style:1});
 assert.ok(blast.log[0].rawDamage>2*stun.log[0].rawDamage);
 assert.equal(stun.teams[1][2].commanderStunNextAction,true);assert.equal(blast.teams[1][2].commanderStunNextAction,undefined);
 assert.ok(Object.values(COMMANDER_NORMAL_STYLES).every(list=>list.length===2));
});
test('only known styles are accepted',()=>{
 for(const ok of [undefined,0,1])assert.ok(validateCommanderProfile(profile('attack',ok)));
 for(const bad of [2,'1',null,true])assert.throws(()=>validateCommanderProfile(profile('attack',bad)));
});
test('a side two heroes behind gains five extra energy in both pools; one behind gains none',()=>{
 for(const [dead,extra] of [[0,0],[1,0],[2,5],[3,5]]){
  const t=teams();for(let i=0;i<dead;i++)t[1][i].hp=0;
  assert.equal(commanderComebackEnergy(t,1),extra);assert.equal(commanderComebackEnergy(t,0),0);
  const c=createLiveCommanderCombat({abilities:createLiveCommanderAbilities({matchKey:'back',now:0}),teams:t,commanders:[profile('attack'),profile('support')]});
  beginServerCombatRound(c,2);
  assert.deepEqual(c.abilities.energy,[45,45+extra]);assert.deepEqual(c.abilities.ultimateEnergy,[45,45+extra]);
 }
});
test('levels help without deciding: at most +16 base and +5 energy at level 40',()=>{
 for(const id of ['attack','defense','magic','support']){const s=commanderAbilityStats(profile(id,undefined,40));assert.equal(s.normalBase,16);assert.equal(s.energyPerRound,20);}
});
test('rival warning is coarse and rival energy stays hidden',()=>{
 for(const [energy,expected] of [[30,'charging'],[64,'near'],[85,'ready']]){
  const c=createLiveCommanderCombat({abilities:createLiveCommanderAbilities({matchKey:'warn',energy:[30,energy],now:0}),teams:teams(),commanders:[profile('attack'),profile('defense')]});
  const registry=createLiveArenaRegistry();registry.register({matchKey:'warn',tokens:['left','right'],combat:c});
  const view=registry.snapshot({matchKey:'warn',token:'left',now:1});assert.equal(view.rivalUltimate,expected);assert.equal(view.abilities[1].ultimateEnergy,null);
  c.abilities.ultimateUsed[1]=true;assert.equal(registry.snapshot({matchKey:'warn',token:'left',now:1}).rivalUltimate,'used');
 }
});
test('a commander strengthens its own lineage identically in both engines',()=>{
 for(const [id,bond] of Object.entries(COMMANDER_BONDS)){
  const own=battleRoster.filter(h=>heroBond(h.id)===bond).slice(0,3),rest=battleRoster.filter(h=>!own.includes(h)&&heroBond(h.id)!==bond),row=list=>list.map((h,i)=>({id:h.id,power:80,lane:i<2?'front':'back'}));
  const a=row([...own,...rest.slice(0,2)]),b=row(rest.slice(5,10)),foe=profile(id==='attack'?'defense':'attack');
  const make=c=>prepareLiveArenaTeams(a,b,{commanders:[profile(c),foe],cardAdapter:'auction'});
  const other=id==='support'?'magic':'support',boosted=make(id),plain=make(other);
  assert.notDeepEqual(boosted.map(t=>t.map(u=>[u.attack,u.defense,u.maxHp])),plain.map(t=>t.map(u=>[u.attack,u.defense,u.maxHp])),id);
  const legacy=simulateBattle(a.map(battleCard),b.map(battleCard),{commanders:[profile(id),foe],maxRounds:1});
  assert.deepEqual(legacy.teams.map(t=>t.map(u=>u.maxHp)),boosted.map(t=>t.map(u=>u.maxHp)),id);
 }
});
