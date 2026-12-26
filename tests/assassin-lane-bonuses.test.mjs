import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {battleRoster} from '../battle-roster.js';
import {commanderOriginalRoster} from '../commander-original-roster.js';
import {prepareLiveArenaTeams} from '../commander-live-team-preparation.js';
import {preferredLane,buildDefaultFormation,validateFormation} from '../public/preparation-formation.js';
import {heroBond} from '../public/team-bonds.js';
import {selectBattleTarget} from '../battle-target-selection.js';
import portraits from '../image-asset-manifest.json' with {type:'json'};

// Approved swaps from main d6c04ccc51bf06e875a51529586a0b51ac48387b.
// Pin old values independently so reversing only these swaps reconstructs the
// complete baseline, including every other hero, ability and roster field.
const swaps={
 'original:expansion-02':{front:.04,back:-.03},
 'original:expansion-12':{front:.05,back:-.04},
 'original:expansion-19':{front:.06,back:-.05},
 'original:expansion-26':{front:.06,back:-.03},
 'original:expansion-30':{front:.04,back:.02},
 'original:expansion-32':{front:.05,back:-.04},
};
const unchanged={
 'original:05':{front:-.08,back:.07},
 'original:12':{front:-.07,back:.09},
 'original:expansion-18':{front:.03,back:.05},
 'original:expansion-20':{front:-.03,back:.06},
};
const expected={...unchanged,...Object.fromEntries(Object.entries(swaps).map(([id,{front,back}])=>[id,{front:back,back:front}]))};
const baselineHashes={
 'battle-roster.json':'278bd3aa11160801f30c6ee66f9965ff6983f22397555146b476224ac38361d7',
 'commander-original-roster.json':'4d2f30cd9d5014b1c8f4bd146d663b2197d0e34b5836524b72f6d8307f576bd7',
};

for(const [file,hash] of Object.entries(baselineHashes))test(`${file}: approved lane swaps, portraits and tank shields, with no unrelated roster changes`,()=>{
 const roster=JSON.parse(readFileSync(new URL('../'+file,import.meta.url),'utf8'));
 assert.equal(roster.characters.length,50);
 const assassins=roster.characters.filter(hero=>hero.role==='assassin');
 assert.deepEqual(assassins.map(hero=>hero.id).sort(),Object.keys(expected).sort());
 for(const hero of assassins)assert.deepEqual(hero.laneModifiers,expected[hero.id],hero.name);
 let reversed=0;
 for(const hero of roster.characters)if(swaps[hero.id]){hero.laneModifiers={...swaps[hero.id]};reversed++;}
 assert.equal(reversed,6);
 // Normalize only the nine verified portrait substitutions to their original
 // paths. Keep the independently pinned pre-optimization baseline hash intact.
 for(let i=1;i<=9;i++){
  const id='original:'+String(i).padStart(2,'0'),source='/images/original/hero-'+String(i).padStart(2,'0')+'.png';
  const hero=roster.characters.find(h=>h.id===id),asset=portraits.assets.find(a=>a.source===source);
  assert.equal(hero.portrait,asset.url,id+' must use its own optimized portrait');
  hero.portrait=source;
 }
 // Undo the December 2026 shield reduction, pinned per tank, before the older one.
 const formerShields={'original:01':[.39,.09],'original:02':[.25,.07],'original:03':[.32,.08],'original:04':[.34,.08],'original:06':[.39,.10],'original:10':[.29,.08],'original:11':[.40,.09],'original:expansion-06':[.30,.08],'original:expansion-10':[.30,.08],'original:expansion-25':[.33,.08]};
 for(const hero of roster.characters)if(hero.role==='tank')[hero.active.shieldRate,hero.active.frontShieldRate]=formerShields[hero.id];
 // Reverse the separately tested tank balance change to keep the historical baseline.
 for(const hero of roster.characters)if(hero.role==='tank'){
  hero.active.shieldRate={legendary:.45,rare:.42,advanced:.40}[hero.rarity];
  hero.active.frontShieldRate*=2;
  delete hero.active.singleSelfShield;
  hero.active.tankShieldRate=.20;
 }
 // Remove the hero signatures, which are pinned in the ability manifest and tested separately.
 for(const hero of roster.characters)delete hero.active.signature;
 assert.equal(createHash('sha256').update(JSON.stringify(roster)).digest('hex'),hash,
  'all other heroes, stats, abilities, powers, portraits and roster metadata must remain unchanged');
});

test('both roster adapters expose identical assassin metadata and all ten prefer the rear',()=>{
 const assassins=battleRoster.filter(hero=>hero.role==='assassin');
 assert.deepEqual(assassins,commanderOriginalRoster.filter(hero=>hero.role==='assassin'));
 for(const hero of assassins)assert.equal(preferredLane(hero),'back',hero.name);
 for(let start=0;start<assassins.length;start+=5){
  const team=assassins.slice(start,start+5),formation=buildDefaultFormation(team);
  assert.deepEqual(formation.positions,[0,1,2,3,4],'acquisition order is not changed');
  assert.deepEqual(formation.lanes,Array(5).fill('back'));
  assert.ok(validateFormation(formation,team),'existing five-back formation remains legal');
 }
});

for(const hero of battleRoster.filter(hero=>hero.role==='assassin')){
 test(`${hero.name}: actual live preparation applies the exact front/back stats in both adapters`,()=>{
  const teammates=['original:06','original:expansion-03','original:expansion-13',heroBond(hero.id)==='frost'?'original:expansion-15':'original:15'].map(id=>battleRoster.find(h=>h.id===id)); // no shared lineage, no team bond
  for(const cardAdapter of ['auction','original'])for(const lane of ['front','back']){
   const cards=[hero,...teammates].map(h=>({id:h.id,power:100,lane:h.id===hero.id?lane:preferredLane(h)}));
   const before=structuredClone(cards);
   const teams=prepareLiveArenaTeams(cards,cards,{cardAdapter});
   assert.deepEqual(cards,before,'preparation must not mutate submitted cards');
   const multiplier=1+expected[hero.id][lane];
   for(const team of teams){
    const actual=team[0],stat=Math.round(100*multiplier);
    assert.equal(actual.lane,lane);
    assert.equal(actual.role,'assassin');
    assert.equal(actual.compositionMultiplier,multiplier);
    assert.equal(actual.attack,Math.round(stat*1.27),'new-battle assassin attack bonus is applied after the lane calculation');
    assert.equal(actual.defense,stat);
    assert.equal(actual.maxHp,Math.round(200*multiplier));
    assert.equal(actual.hp,actual.maxHp);
    assert.equal(actual.speed,Math.round(stat*(1+hero.passive.value)));
    assert.deepEqual(actual.active,hero.active);
    assert.deepEqual(actual.passive,hero.passive);
   }
  }
 });
}

test('assassins keep enemy rear targeting regardless of their own lane',()=>{
 const enemies=[{id:'enemy-front',position:0,lane:'front',hp:100},{id:'enemy-back',position:1,lane:'back',hp:100}];
 for(const hero of battleRoster.filter(h=>h.role==='assassin'))for(const lane of ['front','back']){
  assert.equal(selectBattleTarget(enemies,{...hero,position:0,lane},1).id,'enemy-back');
 }
});
