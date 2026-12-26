import test from 'node:test';
import assert from 'node:assert/strict';
import {commanderTimingReady,COMMANDER_NORMAL_STYLES,COMMANDER_MATCH,commanderStyleMatch,commanderStyleRule,recommendedCommanderStyle} from '../public/commander-timing.js';
import {commanderAbilityStats,commanderComebackEnergy} from '../public/commander-ability-rules.js';
import {applyLiveCommanderEffect} from '../commander-live-effects.js';
import {createLiveCommanderAbilities} from '../commander-live-abilities.js';
import {createLiveCommanderCombat,castLiveCommanderCombat,beginServerCombatRound} from '../commander-live-combat.js';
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
 assert.ok(blast.log[0].rawDamage>1.8*stun.log[0].rawDamage);
 assert.equal(stun.teams[1][2].commanderStunNextAction,true);assert.equal(blast.teams[1][2].commanderStunNextAction,undefined);
 assert.ok(Object.values(COMMANDER_NORMAL_STYLES).every(list=>list.length===3));
});
test('only known styles are accepted',()=>{
 for(const ok of [undefined,0,1,2])assert.ok(validateCommanderProfile(profile('attack',ok)));
 for(const bad of [3,-1,'1',null,true])assert.throws(()=>validateCommanderProfile(profile('attack',bad)));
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

test('team factor: base, own heroes, rival targets and cap; casualties never change it',()=>{
 const T=(...r)=>r.map((role,i)=>({id:String(i),role,hp:10}));
 assert.equal(commanderStyleMatch('attack',2,[],[]).factor,COMMANDER_MATCH.base);
 assert.equal(commanderStyleMatch('attack',2,T('fighter','assassin','support'),T('tank','tank','energy')).factor,1.19);
 assert.equal(commanderStyleMatch('attack',2,T('fighter','fighter','fighter','fighter','fighter'),T('tank','tank','tank','tank','tank')).factor,COMMANDER_MATCH.max);
 const dead=T('tank','tank');dead[0].hp=0;assert.deepEqual(commanderStyleMatch('attack',2,[],dead),commanderStyleMatch('attack',2,[],T('tank','tank')));
 assert.equal(recommendedCommanderStyle('attack',T('fighter'),T('tank','tank','tank')),2);assert.equal(recommendedCommanderStyle('defense',T('tank'),T('assassin','assassin','assassin')),1);
 for(const [id,list] of Object.entries(COMMANDER_NORMAL_STYLES))list.forEach((_,i)=>{assert.match(commanderStyleRule(id,i),/^Sende .* rakipte .* güçlenir\.$/);assert.doesNotMatch(commanderStyleRule(id,i,{english:true}),/[çğıöşüÇĞİÖŞÜ]/u);});
});
test('Armor Breaker lowers the sturdiest defense and only that hero is hit',()=>{
 const input=teams();input[1][0].defense=500;const out=cast('attack',{style:2,input});
 assert.ok(out.teams[1][0].defense<=420&&out.teams[1][0].defense>300);assert.ok(out.teams[1].slice(1).every(u=>u.hp===1000&&u.defense===200));
 assert.ok(out.log.at(-1).impacts.some(i=>i.kind==='sunder'&&i.value>0));
});
test('Thorn Shield stings every kind of attacker without ever defeating it',async()=>{
 const out=cast('defense',{style:2});assert.ok(out.teams[0].every(u=>u.commanderThorns===u.shield&&u.shield>0));
 const {applyHeroDamage,COMMANDER_THORNS_RATE}=await import('../battle-hp-damage.js');
 const attacker={id:'x',hp:100},target={id:'t',hp:500,maxHp:500,shield:100,commanderThorns:100};
 const hit=applyHeroDamage(target,100,{round:1,attacker});assert.equal(hit.thorns.value,Math.round(hit.absorbed*COMMANDER_THORNS_RATE));assert.equal(attacker.hp,100-hit.thorns.value);assert.equal(target.commanderThorns,100-hit.absorbed);
 const weak={id:'w',hp:2};assert.equal(applyHeroDamage({id:'t',hp:500,maxHp:500,shield:900,commanderThorns:900},800,{round:1,attacker:weak}).thorns.value,1);assert.equal(weak.hp,1);
 assert.equal(applyHeroDamage({id:'t',hp:500,maxHp:500,shield:100},100,{round:1,attacker}).thorns,undefined,'ordinary shields stay ordinary');
 // Every live attack path must hand over its attacker and publish the sting.
 const {stepParityBasicAttack}=await import('../commander-parity-basic-attack.js'),{stepParityDamageSpecial}=await import('../commander-parity-damage-special.js'),{stepParityEnergySplash}=await import('../commander-parity-energy-splash.js'),{stepParityShieldDrain}=await import('../commander-parity-shield-drain.js'),{stepParityStatSpecial}=await import('../commander-parity-stat-special.js'),{stepParityExecute}=await import('../commander-parity-execute.js');
 const {createBattleReplayHealth}=await import('../public/battle-replay-health.js');
 for(const [name,step,actor] of [['basic',stepParityBasicAttack,{}],['damage',stepParityDamageSpecial,{active:{effect:'burst',name:'x',power:1.2}}],['splash',stepParityDamageSpecial,{active:{effect:'splash',name:'x',power:1.2}}],['energy',stepParityEnergySplash,{role:'energy'}],['drain',stepParityShieldDrain,{active:{effect:'drain',name:'x',power:1.1}}],['stat',stepParityStatSpecial,{active:{effect:'sunder',name:'x',power:1.1}}],['execute',stepParityExecute,{active:{effect:'execute',name:'x',power:1.1}}]]){
  const t=teams();Object.assign(t[0][0],actor);for(const u of t[1])Object.assign(u,{shield:300,commanderThorns:300});
  const c=createLiveCommanderCombat({round:3,heroActionClockVersion:0,teams:t,abilities:createLiveCommanderAbilities({matchKey:'thorn',now:0}),commanders:[profile('attack'),profile('defense')]});
  const before=structuredClone(c.teams);step(c,{side:0,actorId:'0-0',critical:false});
  const stings=c.events.filter(e=>e.thorns);assert.ok(stings.length>0,name);
  const lost=stings.reduce((n,e)=>n+e.thorns.value,0),healed=c.events.filter(e=>e.action==='heal').reduce((n,e)=>n+e.value,0);
  assert.equal(c.teams[0][0].hp,1000-lost+healed,name+' '+JSON.stringify(c.events.map(e=>[e.action,e.value,e.thorns])));
  const replay=createBattleReplayHealth(before);let frame;for(const e of c.events)frame=replay.apply(e);assert.equal(frame[0][0],c.teams[0][0].hp,name+' replay');
 }
});
test('Mana Thief drains both rival pools, never a used ultimate, and feeds the caster in both engines',()=>{
 const make=used=>{const c=createLiveCommanderCombat({abilities:createLiveCommanderAbilities({matchKey:'mana',energy:[100,50],ultimateEnergy:[40,60],now:0}),teams:teams(),commanders:[profile('magic',2),profile('defense')]});c.abilities.ultimateUsed[1]=used;return c;};
 for(const used of [false,true]){
  const c=make(used),out=castLiveCommanderCombat(c,{side:0,ability:'normal',requestId:'mana-thief',matchKey:'mana',now:1000,targetIds:['1-2']}),steal=out.events.at(-1).energySteal;
  assert.ok(steal.normal>=13&&steal.normal<=21);assert.equal(c.abilities.energy[1],50-steal.normal);assert.equal(c.abilities.ultimateEnergy[1],used?60:60-steal.ultimate);
  assert.equal(c.abilities.ultimateEnergy[0],40+Math.floor(steal.normal/2));assert.equal(c.teams[1][2].commanderStunNextAction,undefined);
  const again=structuredClone(c.abilities.energy);castLiveCommanderCombat(c,{side:0,ability:'normal',requestId:'mana-thief',matchKey:'mana',now:1001,targetIds:['1-2']});assert.deepEqual(c.abilities.energy,again,'a repeated request never steals twice');
 }
 const row=list=>list.map((h,i)=>({id:h.id,power:80,lane:i<2?'front':'back'})),mages=battleRoster.filter(h=>h.role==='energy'),a=row(mages.slice(0,5)),b=row(battleRoster.filter(h=>h.role==='tank').slice(0,5)),opts={maxRounds:3,commanders:[profile('magic',2),profile('defense')]};
 const plain=simulateBattle(a.map(battleCard),b.map(battleCard),opts),stolen=simulateBattle(a.map(battleCard),b.map(battleCard),{...opts,commanderActions:[{side:0,round:3,ability:'normal',targetIds:[simulateBattle(a.map(battleCard),b.map(battleCard),{...opts,maxRounds:2}).teams[1].find(u=>u.hp>0).id]}]});
 assert.ok(stolen.commanderEnergy[1]<plain.commanderEnergy[1]&&stolen.log.some(e=>e.energySteal));
});
test('Wind Prayer heals one hero, speeds up and empowers the strongest attacker',()=>{
 const input=teams(600);input[0][1].attack=400;const out=cast('support',{style:2,input});
 assert.equal(out.teams[0][1].commanderHuntNextAttack,true);assert.ok(out.teams[0][1].speed>15);assert.equal(out.log.at(-1).impacts.filter(i=>i.kind==='heal').length,1);
});
