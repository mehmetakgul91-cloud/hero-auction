import test from 'node:test';
import assert from 'node:assert/strict';
import {battleRoster,battleCard,simulateRosterBattle} from '../battle-roster.js';
import {prepareLiveArenaTeams} from '../commander-live-team-preparation.js';
import {calculateHeroRawDamage} from '../battle-damage-formula.js';
import {chooseBotBid} from '../bot-strategy.js';
import {bondRate,bondExtra,bondCountLabel,bondLadderText,bondTextAt,TEAM_BONDS,BOND_IDS,heroBond,activeBonds,countBonds,applyTeamBonds,bondText,bondChipsMarkup,bondOfferMarkup,bondSize,bondHeroNames,bondMatrixMarkup,bondInfoButtonMarkup,auctionBondTrackerMarkup,heroBondBadgeMarkup,bondChanges,bondChangeNotice,bondNews} from '../public/team-bonds.js';
const unit=(id,extra={})=>({id,role:'fighter',attack:100,defense:100,speed:100,maxHp:200,hp:200,shield:0,...extra});
const of=(bond,n)=>battleRoster.filter(h=>heroBond(h.id)===bond).slice(0,n).map(h=>h.id);
const team=(bond,n)=>[...of(bond,n),...Array.from({length:5-n},(_,i)=>'none-'+i)].map(id=>unit(id));
const plain=()=>Array.from({length:5},(_,i)=>unit('foe-'+i));

test('every hero belongs to exactly one lineage and every lineage can be completed',()=>{
 for(const hero of battleRoster)assert.ok(BOND_IDS.includes(heroBond(hero.id)),hero.name);
 for(const id of BOND_IDS){const n=battleRoster.filter(h=>heroBond(h.id)===id).length;assert.ok(n>=5&&n<=9,id+n);assert.equal(TEAM_BONDS[id].rates.length,4);for(let i=1;i<4;i++)assert.ok(TEAM_BONDS[id].rates[i]>TEAM_BONDS[id].rates[i-1],id+i);}
});
test('normal bonds are complete with two heroes; strong bonds start at two and complete at three',()=>{
 assert.deepEqual(BOND_IDS.filter(id=>bondSize(id)===3),['sky','wild','steel']);
 assert.deepEqual(BOND_IDS.filter(id=>bondSize(id)===2),['frost','ember','light','shadow']);
 for(const id of BOND_IDS){
  const steps=bondSize(id)===3?[[1,0],[2,1],[3,2],[4,2],[5,2]]:[[1,0],[2,2],[3,2],[4,2],[5,2]];
  for(const [n,tier] of steps){const bond=activeBonds(team(id,n))[0];assert.equal(bond?.tier??0,tier,id+n);if(bond)assert.equal(bond.rate,TEAM_BONDS[id].rates[n-2],id+n);}
 }
});
test('five heroes can hold two complete normal bonds at once',()=>{
 const five=[...of('frost',2),...of('ember',2),of('steel',1)[0]].map(id=>unit(id));
 assert.deepEqual(activeBonds(five).map(({id,tier})=>[id,tier]),[['frost',2],['ember',2]]);
});
test('each completed bond changes exactly its advertised stat, on the right side',()=>{
 const rate=id=>TEAM_BONDS[id].rates[1],expect={frost:[{},{attack:1-rate('frost')}],ember:[{attack:1+rate('ember')},{}],light:[{maxHp:1+rate('light'),hp:1+rate('light')},{}],sky:[{},{defense:1-rate('sky')}],steel:[{defense:1+rate('steel')},{}]};
 for(const [id,sides] of Object.entries(expect)){
  const teams=applyTeamBonds([team(id,3),plain()]);
  sides.forEach((change,side)=>teams[side].forEach(u=>{for(const key of ['attack','defense','speed','maxHp','hp','shield'])assert.equal(u[key],Math.round(unit('x')[key]*(change[key]||1)),id+' '+key);}));
 }
 const [shadow]=applyTeamBonds([team('shadow',3),plain()]);assert.deepEqual(shadow.map(u=>u.attack),[108,108,108,100,100]);assert.deepEqual(shadow.map(u=>u.speed),[108,108,108,100,100]);
 const [wild]=applyTeamBonds([team('wild',3),plain()]);assert.ok(wild.every(u=>u.shield===Math.round(200*rate('wild'))));
});
test('a normal bond applies its full bonus with only two heroes',()=>{
 const [ember]=applyTeamBonds([team('ember',2),plain()]);assert.ok(ember.every(u=>u.attack===Math.round(100*(1+TEAM_BONDS.ember.rates[0]))));
 const [shadow]=applyTeamBonds([team('shadow',2),plain()]);assert.deepEqual(shadow.map(u=>u.attack),[106,106,100,100,100]);
 const [steel]=applyTeamBonds([team('steel',2),plain()]);assert.ok(steel.every(u=>u.defense===Math.round(100*(1+TEAM_BONDS.steel.rates[0]))));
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
 const [a,b]=of('frost',2).map(id=>({id})),[x,y,z]=of('sky',3).map(id=>({id}));
 const html=bondOfferMarkup(b,[a],[]);assert.match(html,/Buz bağı/);assert.match(html,/2 kahraman: Rakip saldırısı −%8/);assert.match(html,/Bağını tamamlar/);
 assert.match(bondOfferMarkup(b,[],[a]),/Rakibin bağını tamamlar/);assert.match(bondOfferMarkup(b,[a],[],{language:'en'}),/Enemy attack −8%.*Completes your bond/s);
 assert.match(bondOfferMarkup(y,[x],[]),/3 kahraman.*Bu bağdan 2\. kahramanın olur/s);assert.match(bondOfferMarkup(z,[x,y],[]),/Bağını tamamlar/);
 assert.match(bondChipsMarkup([a]),/1\/2/);assert.match(bondChipsMarkup([x,y]),/2\/3/);assert.equal(bondChipsMarkup([]),'');assert.equal(bondOfferMarkup({id:'x'}),'');assert.deepEqual(countBonds([{id:'x'},null]),{});
 for(const id of BOND_IDS)for(const tier of [1,2])for(const lang of ['tr','en'])assert.doesNotMatch(bondText(id,tier,lang),/\{0\}|undefined|NaN/);
});
test('the hard bot pays more to complete its own bond',()=>{
 const [a,b,c]=of('sky',3),card={id:c,rarity:'rare'},human={credits:15,team:[]},highest=team=>{let bid=0;while(chooseBotBid({difficulty:'hard',card,bot:{credits:14,team},human,round:4,topBid:bid},()=>0))bid++;return bid;};
 assert.ok(highest([{id:a},{id:b}])>highest([{id:of('steel',1)[0]},{id:of('light',1)[0]}]));
});
test('auction snapshots without IDs resolve the same lineage by public hero name',()=>{
 for(const hero of battleRoster)assert.deepEqual(countBonds([{name:hero.name}]),{[heroBond(hero.id)]:1},hero.name);
});
test('the bond table lists every bond with its heroes, requirement, effect and owned heroes',()=>{
 for(const id of BOND_IDS){const names=bondHeroNames(id);assert.equal(names.length,battleRoster.filter(h=>heroBond(h.id)===id).length,id);for(const name of names)assert.equal(heroBond(battleRoster.find(h=>h.name===name)?.id),id,name);}
 const mine=battleRoster.find(h=>heroBond(h.id)==='frost'),theirs=battleRoster.find(h=>heroBond(h.id)==='steel'),card=battleRoster.find(h=>heroBond(h.id)==='sky');
 const html=bondMatrixMarkup([{name:mine.name}],[{name:theirs.name}],{card:{name:card.name}});
 assert.equal((html.match(/<tr data-bond=/g)||[]).length,BOND_IDS.length);
 assert.match(html,new RegExp('<li class="is-mine">'+mine.name+'</li>'));assert.match(html,new RegExp('<li class="is-rival">'+theirs.name+'</li>'));
 assert.match(html,/<tr data-bond="sky" data-tier="0" class="is-offered"/);assert.match(html,/Güçlü/);assert.match(html,/2: küçük · 3: tam/);assert.match(html,/Sen 1\/2/);
 assert.match(bondMatrixMarkup([],[],{language:'en'}),/2 heroes.*Strong/s);
 assert.match(bondInfoButtonMarkup({name:card.name}),/data-bond-info[^>]*>⚡ Gök · Bağlar</);assert.match(bondInfoButtonMarkup({id:'x'}),/>Bağlar</);
});
test('the auction row shows every started bond with its count and fills in as it grows',()=>{
 const byName=id=>battleRoster.filter(h=>heroBond(h.id)===id).map(h=>({name:h.name}));
 const [e1,e2]=byName('ember'),[s1,s2,s3]=byName('sky'),[f1]=byName('frost');
 assert.equal(auctionBondTrackerMarkup([]),'');
 const html=auctionBondTrackerMarkup([e1,s1,f1,e2,s2],{fresh:new Set(['ember']),commanderId:'attack'});
 assert.match(html,/^<button type="button" class="auction-bonds" data-bond-info/);
 assert.deepEqual([...html.matchAll(/data-bond="(\w+)" data-tier="(\d)"/g)].map(m=>m[1]+m[2]),['ember2','sky1','frost0'],'complete first, then strong bonds with the small bonus, then started ones');
 assert.match(html,/class="auction-bond is-new" data-bond="ember"/);assert.equal((html.match(/is-new/g)||[]).length,1);
 assert.match(html,/<b>%10<\/b>.*<b>2\/3<\/b>.*<b>1\/2<\/b>/s,'a working bond shows its bonus');
 assert.match(html,/Kor 2\/2: tamamlandı \(Takım saldırısı \+%10, sonraki kahramanla %13,8\)/,'the label carries the commander boost');
 assert.match(html,/Gök 2\/3: küçük bonus, tam bonus için 1 kahraman daha \(Rakip savunması −%4\)/);
 assert.match(html,/Buz 1\/2: 1 kahraman daha gerekli/);
 assert.match(auctionBondTrackerMarkup([s1,s2,s3],{language:'en'}),/Sky 3\/3: complete \(Enemy defense −16%, next hero: 21%\)/);
 assert.match(heroBondBadgeMarkup(e1,[e1]),/class="side-hero-bond" data-tier="0"[^>]*>🔥</);
 assert.match(heroBondBadgeMarkup(e1,[e1,e2]),/data-tier="2"/);assert.equal(heroBondBadgeMarkup({name:'Bilinmeyen'}),'');
});
test('a won card reports only the bonds that grew, and announces only bonds that start working',()=>{
 const byName=id=>battleRoster.filter(h=>heroBond(h.id)===id).map(h=>({name:h.name}));
 const [e1,e2]=byName('ember'),[s1,s2,s3]=byName('sky'),[f1,f2]=byName('frost');
 assert.deepEqual(bondChanges([e1],[e1,e2]),[{id:'ember',from:1,to:2,tierFrom:0,tierTo:2}]);
 assert.deepEqual(bondChanges([e1,e2],[e1,e2]),[]);
 assert.equal(bondChangeNotice(bondChanges([],[f1])[0]),'','a first hero is shown by the row, not a notice');
 assert.equal(bondChangeNotice(bondChanges([f1],[f1,f2])[0]),'❄️ Buz bağı tamamlandı! Rakip saldırısı −%8');
 assert.equal(bondChangeNotice(bondChanges([s1],[s1,s2])[0]),'⚡ Gök 2/3: küçük bonus, Rakip savunması −%4. Tam bonus için 1 kahraman daha.');
 assert.equal(bondChangeNotice(bondChanges([s1],[s1,s2])[0],{own:false}),'','the rival’s small bonus stays quiet');
 assert.equal(bondChangeNotice(bondChanges([s1,s2],[s1,s2,s3])[0],{own:false}),'Rakip ⚡ Gök bağını tamamladı: Rakip savunması −%16');
 assert.equal(bondChangeNotice(bondChanges([e1],[e1,e2])[0],{language:'en',boosted:true}),'🔥 Ember bond complete! Team attack +10%');
 const room=(mine,theirs,extra={})=>({code:'A',matchKey:'A:1',phase:'auction',me:1,players:[{team:theirs},{team:mine,commander:{commanderId:'attack'}}],...extra});
 const news=bondNews(room([e1],[s1,s2]),room([e1,e2],[s1,s2,s3]));
 assert.deepEqual(news.fresh.map(set=>[...set]),[['sky'],['ember']]);
 assert.deepEqual(news.messages,['Rakip ⚡ Gök bağını tamamladı: Rakip savunması −%16','🔥 Kor bağı tamamlandı! Takım saldırısı +%10']);
 for(const [before,after] of [[null,room([e1,e2],[])],[room([e1],[]),room([e1,e2],[],{matchKey:'A:2'})],[room([e1],[]),room([e1,e2],[],{phase:'calculation'})]])
  assert.deepEqual(bondNews(before,after).messages,[],'nothing is announced across matches, phases or a fresh load');
});

test('every extra hero of a lineage makes its bond stronger, up to five',()=>{
 for(const id of BOND_IDS){
  let last=0;
  for(let n=2;n<=5;n++){const rate=bondRate(id,n);assert.ok(rate>last,id+n);last=rate;}
  assert.equal(bondRate(id,1),0);assert.equal(bondRate(id,6),bondRate(id,5),'a sixth hero adds nothing');
 }
 const at=n=>applyTeamBonds([team('ember',n),plain()])[0][0].attack;
 assert.deepEqual([2,3,4,5].map(at),[108,111,114,117]);
 const sky=n=>applyTeamBonds([team('sky',n),plain()])[1][0].defense;
 assert.deepEqual([2,3,4,5].map(sky),[96,84,79,74]);
 assert.equal(bondExtra('ember',4),2);assert.equal(bondExtra('sky',3),0);
 assert.equal(bondCountLabel('ember',1),'1/2');assert.equal(bondCountLabel('ember',3),'%11');assert.equal(bondCountLabel('steel',4,'en'),'21%');
 assert.equal(bondLadderText('frost'),'2: %8 · 3: %11 · 4: %14 · 5: %17');
 assert.match(bondLadderText('wild',{count:3,markup:true}),/<b>3: %13<\/b>/);
 assert.match(bondTextAt('light',4),/\+%19/);
 const [e1,e2,e3]=battleRoster.filter(h=>heroBond(h.id)==='ember').map(h=>({name:h.name}));
 assert.equal(bondChangeNotice(bondChanges([e1,e2],[e1,e2,e3])[0]),'🔥 Kor bağı 3 kahramanla güçlendi: Takım saldırısı +%11');
 assert.equal(bondChangeNotice(bondChanges([e1,e2],[e1,e2,e3])[0],{own:false}),'','the rival’s growth stays quiet');
 assert.match(bondOfferMarkup(e3,[e1,e2],[]),/Bağını güçlendirir: %11/);
 assert.match(auctionBondTrackerMarkup([e1,e2,e3]),/Kor 3 kahraman: güçlendi \(Takım saldırısı \+%11, sonraki kahramanla %14\)/);
 assert.match(bondMatrixMarkup([e1,e2,e3]),/<b>3: %11<\/b>/);
 const live=applyTeamBonds([team('ember',4),plain()])[0];assert.deepEqual(live[0].teamBonds,[{id:'ember',tier:2,count:4}]);
});
