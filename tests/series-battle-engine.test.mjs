// Series choices must reach the real battle engine: a star raises the stats a
// battle starts with, and a replacement changes the team's active bonds.
import test from 'node:test';
import assert from 'node:assert/strict';
import {fighterFromCard} from '../battle-engine.js';
import {simulateRosterBattle,battleRoster} from '../battle-roster.js';
import {prepareLiveArenaTeams} from '../commander-live-team-preparation.js';
import {auctionRoomToBattleState,prepareBattleTeams} from '../battle-match.js';
import {applySeriesChoices,recordSeriesBattle} from '../series-match.js';
import {countBonds,heroBond} from '../public/team-bonds.js';

const powerOf=id=>battleRoster.find(hero=>hero.id===id).proposedPower;
const card=(id,extra={})=>({id,name:battleRoster.find(hero=>hero.id===id).name,power:powerOf(id),...extra});
// One hero from five different bonds: no bond is active.
const NO_BOND=['original:01','original:02','original:04','original:05','original:06'];
// A rival with no bond either, so only our side's bonds change.
const RIVAL=['original:08','original:10','original:11','original:12','original:14'];
const lanes=['front','front','back','back','back'];
const ordered=(ids,starsById={})=>ids.map((id,slot)=>{const hero=battleRoster.find(h=>h.id===id);return {...card(id),...(starsById[id]?{stars:starsById[id]}:{}),lane:lanes[slot],role:hero.role,laneModifiers:hero.laneModifiers};});
const room=(teamA,teamB)=>({code:'123',created:1,matchNumber:1,phase:'finished',mode:'friend',entryPaid:true,seriesLength:5,players:[{name:'A',accountId:'a',credits:0,team:teamA.map(id=>card(id))},{name:'B',accountId:'b',credits:0,team:teamB.map(id=>card(id))}]});
const live=(a,b)=>prepareLiveArenaTeams(a,b,{remainingCredits:[0,0],commanders:[null,null],cardAdapter:'auction'});
const unitOf=(team,id)=>team.find(unit=>unit.id===id);

test('a star adds 15% per star to every base stat the engine uses',()=>{
 const base=fighterFromCard({id:'x',power:80,role:'fighter'},0);
 const one=fighterFromCard({id:'x',power:80,role:'fighter',stars:1},0);
 const two=fighterFromCard({id:'x',power:80,role:'fighter',stars:2},0);
 assert.deepEqual([base.attack,base.defense,base.maxHp,base.speed],[80,80,160,80]);
 assert.deepEqual([one.attack,one.defense,one.maxHp,one.speed],[92,92,184,92]);
 assert.deepEqual([two.attack,two.defense,two.maxHp,two.speed],[104,104,208,104]);
 assert.equal(one.power,80,'card power stays the auction value');
});

test('a strengthened hero keeps its star through the server match adapter into live combat stats',()=>{
 const r=room(NO_BOND,RIVAL);
 recordSeriesBattle(r,1,{pool:battleRoster.map(h=>h.id),powerOf,randomInt:n=>0});
 r.seriesState.choices=[{type:'strengthen',heroId:'original:05'},{type:'skip'}];
 applySeriesChoices(r,{cardFor:id=>card(id)});
 const [teamA]=prepareBattleTeams(auctionRoomToBattleState(r));
 assert.equal(teamA.find(c=>c.id==='original:05').stars,1);
 const before=live(ordered(NO_BOND),ordered(RIVAL)),after=live(ordered(NO_BOND,{'original:05':1}),ordered(RIVAL));
 const a=unitOf(before[0],'original:05'),b=unitOf(after[0],'original:05');
 for(const stat of ['attack','defense','maxHp','speed'])assert.ok(Math.abs(b[stat]/a[stat]-1.15)<.02,stat+': '+a[stat]+' -> '+b[stat]);
 // Teammates and the rival are untouched.
 assert.equal(unitOf(after[0],'original:01').attack,unitOf(before[0],'original:01').attack);
 assert.deepEqual(after[1].map(u=>u.attack),before[1].map(u=>u.attack));
 // The old battle engine reads the same star.
 const sim=simulateRosterBattle(ordered(NO_BOND,{'original:05':2}),ordered(RIVAL),{seed:'stars',remainingCredits:[0,0]});
 const plain=simulateRosterBattle(ordered(NO_BOND),ordered(RIVAL),{seed:'stars',remainingCredits:[0,0]});
 assert.ok(unitOf(sim.teams[0],'original:05').maxHp>unitOf(plain.teams[0],'original:05').maxHp);
});

test('a replacement that completes a bond activates it in combat, and losing a member removes it',()=>{
 assert.equal(Object.values(countBonds(NO_BOND.map(id=>({id})))).some(n=>n>=2),false);
 const r=room(NO_BOND,RIVAL);
 recordSeriesBattle(r,1,{pool:battleRoster.map(h=>h.id),powerOf,randomInt:n=>0});
 // Ember: original:01 is already on the team, original:03 completes the pair (2/2).
 r.seriesState.offers[0]=['original:03'];
 r.seriesState.choices=[{type:'replace',offerId:'original:03',outId:'original:06'},{type:'skip'}];
 applySeriesChoices(r,{cardFor:id=>card(id)});
 const ids=r.players[0].team.map(c=>c.id);
 assert.deepEqual(ids,['original:01','original:02','original:04','original:05','original:03']);
 const before=live(ordered(NO_BOND),ordered(RIVAL)),after=live(ordered(ids),ordered(RIVAL));
 assert.equal(before[0].some(u=>u.teamBonds),false,'no bond before');
 assert.ok(after[0].every(u=>u.teamBonds?.some(b=>b.id==='ember'&&b.tier===2)),'ember active after');
 // Ember full bonus: team attack +8% for heroes that stayed.
 for(const id of ['original:01','original:02','original:04','original:05']){
  const a=unitOf(before[0],id).attack,b=unitOf(after[0],id).attack;
  assert.ok(Math.abs(b/a-1.08)<.02,id+' attack '+a+' -> '+b);
 }
 // Swapping an ember member out again drops the bonus.
 const broken=['original:06','original:02','original:04','original:05','original:03'];
 const dropped=live(ordered(broken),ordered(RIVAL));
 assert.equal(dropped[0].some(u=>u.teamBonds),false);
 assert.equal(heroBond('original:06'),'light');
});

// Same random rosters played twice: once plain, once with the change.
function winRate(variant,trials,offset=0){
 const ids=battleRoster.map(h=>h.id);let base=0,changed=0,used=0;
 for(let t=0;t<trials;t++){
  let x=(t+offset)*2654435761%4294967296;const rnd=()=>(x=(x*1664525+1013904223)%4294967296)/4294967296;
  const pool=[...ids];const pickTeam=()=>Array.from({length:5},()=>pool.splice(Math.floor(rnd()*pool.length),1)[0]);
  const a=pickTeam(),b=pickTeam();
  const plan=variant(a,b,pool);if(!plan)continue;used++;
  const seed='series-balance-'+t;
  if(simulateRosterBattle(ordered(plan.before[0],plan.before[2]),ordered(plan.before[1]),{seed,remainingCredits:[0,0],teamBonds:plan.bonds?.[0]??true}).winner===0)base++;
  if(simulateRosterBattle(ordered(plan.after[0],plan.after[2]),ordered(plan.after[1]),{seed,remainingCredits:[0,0],teamBonds:plan.bonds?.[1]??true}).winner===0)changed++;
 }
 return {base:base/used,changed:changed/used,trials:used};
}
const starVariant=(a,b)=>{const best=[...a].sort((x,y)=>powerOf(y)-powerOf(x))[0];return {before:[a,b,{}],after:[a,b,{[best]:1}]};};

test('simulated battles: one star and an active bond each raise the win rate',()=>{
 const star=winRate(starVariant,500);
 assert.ok(star.changed>star.base+.02,'star '+JSON.stringify(star));
 const twoStars=winRate((a,b)=>{const best=[...a].sort((x,y)=>powerOf(y)-powerOf(x))[0];return {before:[a,b,{}],after:[a,b,{[best]:2}]};},500);
 assert.ok(twoStars.changed>star.changed,'two stars '+JSON.stringify(twoStars));
 // Bonds: only rosters where our side has a bond and the rival has none.
 const bond=winRate((a,b)=>{const ours=Object.values(countBonds(a.map(id=>({id})))).some(n=>n>=2),theirs=Object.values(countBonds(b.map(id=>({id})))).some(n=>n>=2);return ours&&!theirs?{before:[a,b,{}],after:[a,b,{}],bonds:[false,true]}:null;},1500);
 assert.ok(bond.changed>bond.base,'bond '+JSON.stringify(bond));
});
