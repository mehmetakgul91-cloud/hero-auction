import test from 'node:test';
import assert from 'node:assert/strict';
import {battleRoster,battleCard,simulateRosterBattle} from '../battle-roster.js';
import {prepareLiveArenaTeams} from '../commander-live-team-preparation.js';
import {calculateHeroRawDamage} from '../battle-damage-formula.js';
import {chooseBotBid} from '../bot-strategy.js';
import {TEAM_BONDS,BOND_IDS,heroBond,activeBonds,countBonds,applyTeamBonds,bondText,bondChipsMarkup,bondOfferMarkup} from '../public/team-bonds.js';
const unit=(id,extra={})=>({id,role:'fighter',attack:100,defense:100,speed:100,maxHp:200,hp:200,shield:0,...extra});
const of=(bond,n)=>battleRoster.filter(h=>heroBond(h.id)===bond).slice(0,n).map(h=>h.id);
const team=(bond,n)=>[...of(bond,n),...Array.from({length:5-n},(_,i)=>'none-'+i)].map(id=>unit(id));
const plain=()=>Array.from({length:5},(_,i)=>unit('foe-'+i));

test('every hero belongs to exactly one lineage and every lineage can be completed',()=>{
 for(const hero of battleRoster)assert.ok(BOND_IDS.includes(heroBond(hero.id)),hero.name);
 for(const id of BOND_IDS){const n=battleRoster.filter(h=>heroBond(h.id)===id).length;assert.ok(n>=5&&n<=9,id+n);assert.ok(TEAM_BONDS[id].rates[1]>TEAM_BONDS[id].rates[0]);}
});
test('two members start a bond, three complete it, more add nothing',()=>{
 for(const id of BOND_IDS)for(const [n,tier] of [[1,0],[2,1],[3,2],[4,2],[5,2]])assert.equal(activeBonds(team(id,n))[0]?.tier??0,tier,id+n);
});
test('each completed bond changes exactly its advertised stat, on the right side',()=>{
 const rate=id=>TEAM_BONDS[id].rates[1],expect={frost:[{},{attack:1-rate('frost')}],ember:[{attack:1+rate('ember')},{}],light:[{maxHp:1+rate('light'),hp:1+rate('light')},{}],sky:[{},{defense:1-rate('sky')}],steel:[{defense:1+rate('steel')},{}]};
 for(const [id,sides] of Object.entries(expect)){
  const teams=applyTeamBonds([team(id,3),plain()]);
  sides.forEach((change,side)=>teams[side].forEach(u=>{for(const key of ['attack','defense','speed','maxHp','hp','shield'])assert.equal(u[key],Math.round(unit('x')[key]*(change[key]||1)),id+' '+key);}));
 }
 const [shadow]=applyTeamBonds([team('shadow',3),plain()]);assert.deepEqual(shadow.map(u=>u.attack),[106,106,106,100,100]);assert.deepEqual(shadow.map(u=>u.speed),[106,106,106,100,100]);
 const [wild]=applyTeamBonds([team('wild',3),plain()]);assert.ok(wild.every(u=>u.shield===Math.round(200*rate('wild'))));
});
test('bonds are applied once and never to a saved battle again',()=>{
 const once=applyTeamBonds([team('ember',3),plain()]),saved=JSON.parse(JSON.stringify(once));applyTeamBonds(saved);assert.deepEqual(saved,once);
 const none=[plain(),plain()],before=structuredClone(none);assert.deepEqual(applyTeamBonds(none),before);
});
test('live preparation and the simulated battle start from identical bonded teams',()=>{
 for(const id of BOND_IDS){
  const rest=battleRoster.filter(h=>heroBond(h.id)!==id),a=[...of(id,3),rest[0].id,rest[20].id],b=[rest[5].id,rest[9].id,rest[14].id,rest[25].id,rest[30].id];
  const cards=ids=>ids.map((x,i)=>battleCard({id:x,power:75,lane:i<2?'front':'back'})),live=prepareLiveArenaTeams(cards(a),cards(b),{cardAdapter:'auction'}),sim=simulateRosterBattle(cards(a),cards(b),{seed:id,maxRounds:1});
  for(const s of [0,1])for(let i=0;i<5;i++)assert.equal(sim.teams[s][i].maxHp,live[s][i].maxHp,id);
  assert.deepEqual(sim.initialShields,live.map(t=>t.map(u=>u.shield)));assert.ok(live[0][0].teamBonds.some(x=>x.id===id&&x.tier===2));
 }
});
test('new assassins ignore rear cover; other roles and battles saved earlier keep it',()=>{
 const target={defense:100,hp:100,shield:0},raw=extra=>calculateHeroRawDamage({unit:{attack:100,role:'assassin',...extra},target,guarded:true});
 assert.equal(raw({rearStrike:true}),35);assert.equal(raw({}),29);assert.equal(raw({role:'fighter'}),29);
});
test('labels name the offer, both counts and the exact committed rate in both languages',()=>{
 const [a,b,c]=of('frost',3).map(id=>({id}));
 const html=bondOfferMarkup(c,[a,b],[]);assert.match(html,/Buz bağı/);assert.match(html,/Rakip saldırısı −%8/);assert.match(html,/Bağını tamamlar/);
 assert.match(bondOfferMarkup(c,[],[a,b]),/Rakibin bağını tamamlar/);assert.match(bondOfferMarkup(c,[a,b],[],{language:'en'}),/Enemy attack −8%.*Completes your bond/s);
 assert.match(bondChipsMarkup([a,b]),/2\/3/);assert.equal(bondChipsMarkup([]),'');assert.equal(bondOfferMarkup({id:'x'}),'');assert.deepEqual(countBonds([{id:'x'},null]),{});
 for(const id of BOND_IDS)for(const tier of [1,2])for(const lang of ['tr','en'])assert.doesNotMatch(bondText(id,tier,lang),/\{0\}|undefined|NaN/);
});
test('the hard bot pays more to complete its own bond',()=>{
 const [a,b,c]=of('sky',3),card={id:c,rarity:'rare'},human={credits:15,team:[]},highest=team=>{let bid=0;while(chooseBotBid({difficulty:'hard',card,bot:{credits:14,team},human,round:4,topBid:bid},()=>0))bid++;return bid;};
 assert.ok(highest([{id:a},{id:b}])>highest([{id:of('steel',1)[0]},{id:of('light',1)[0]}]));
});
test('auction snapshots without IDs resolve the same lineage by public hero name',()=>{
 for(const hero of battleRoster)assert.deepEqual(countBonds([{name:hero.name}]),{[heroBond(hero.id)]:1},hero.name);
});
