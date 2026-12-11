import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {resolve,join} from 'node:path';
import crypto from 'node:crypto';
import {syncBuiltinESMExports} from 'node:module';
import assert from 'node:assert/strict';
const baseline=process.argv[2];
if(!baseline)throw Error('Pass the unmodified worktree as the first argument.');
const root=process.cwd();
const heroes=JSON.parse(readFileSync(join(root,'battle-roster.json'),'utf8')).characters;
const specs=[
 {label:'3 efsanevi, 1 nadir, 1 gelişmiş',
  heal:['Kaya Titanı','Seraphine','Işık Serafı','Ruh Dokuyucu','Fener Şifacısı'],
  guard:['Obsidyen Muhafız','Drogar','Altın Muhafız','Demir Sur','Ay Rahibesi']},
 {label:'2 efsanevi, 2 nadir, 1 gelişmiş',
  heal:['Altın Muhafız','Seraphine','Ay Rahibesi','Kristal Şifacı','Fener Şifacısı'],
  guard:['Obsidyen Muhafız','Kaya Titanı','Buz Kalesi','Demir Sur','Ruh Dokuyucu']},
 {label:'1 efsanevi, 3 nadir, 1 gelişmiş',
  heal:['Kaya Titanı','Ruh Dokuyucu','Şafak Azizesi','Kök Dervişi','Fener Şifacısı'],
  guard:['Drogar','Buz Kalesi','Kadim Meşe','Demir Sur','Kristal Şifacı']}
];
let rng=1;const originalRandom=crypto.randomInt;
crypto.randomInt=(a,b)=>{if(b===undefined){b=a;a=0;}rng=(Math.imul(rng,1664525)+1013904223)>>>0;return a+(rng%(b-a));};
syncBuiltinESMExports();
async function load(dir){
 const files=['commander-live-team-preparation.js','commander-live-abilities.js','commander-live-combat.js','commander-live-arena-session.js','commander-basic-turn-session.js','battle-result.js','auction-card-pool.js'];
 return Object.assign({},...await Promise.all(files.map(p=>import(pathToFileURL(join(resolve(dir),p))))));
}
const engines=await Promise.all([load(baseline),load(root)]);
function team(names){return names.map((name,i)=>{const h=heroes.find(x=>x.name===name);return {...h,power:h.proposedPower||70,lane:i<2?'front':'back'};});}
const profile=k=>({commanderId:k,levels:{attack:0,defense:0,support:0,magic:0,[k]:15}});
const options={parity:true,specialHealing:true,energySplash:true,shieldDrain:true,statSpecial:true,executeSpecial:true,thornsPassive:true,roundPassives:true,damageSpecial:true};
function duel(e,rosters,profiles,healSeat,seed,ultimates=false){
 rng=seed;
 const teams=e.prepareLiveArenaTeams(...rosters,{remainingCredits:[0,0],commanders:profiles,cardAdapter:'auction'});
 const normalPower=teams[healSeat].filter(h=>h.role==='support').reduce((a,h)=>a+h.attack*(h.active?.healRate??.52),0);
 const c=e.createLiveCommanderCombat({teams,commanders:profiles,abilities:e.createLiveCommanderAbilities({matchKey:'audit',now:0})});
 const s=e.createLiveArenaSession(c,options);
 let now=0,usedNorm=[0,0],usedUlt=[false,false];
 const start=healSeat;
 while(!c.finished&&c.round<=15){
  // Cast at identical decision points, once per eligible round. Never force a healthy/invalid target.
  for(const side of [start,1-start]){
   const k=profiles[side].commanderId,allies=c.teams[side],v=e.viewLiveCommanderAbilities(c.abilities,side,now);
   const candidate=k==='support'?allies.find(h=>h.hp<=0):allies.filter(h=>h.hp>0).sort((a,b)=>a.hp/a.maxHp-b.hp/b.maxHp)[0];
   const useUlt=ultimates&&!usedUlt[side]&&candidate&&v.canUseUltimate;
   const useNormal=!useUlt&&c.round>=2&&v.canUseNormal&&usedNorm[side]!==c.round&&(k!=='support'||allies.some(h=>h.hp>0&&h.hp<h.maxHp));
   if(!useUlt&&!useNormal)continue;
   const ability=useUlt?'ultimate':'normal';
   e.castDuringLiveArena(s,{side,ability,requestId:'audit_'+ability+'_'+side+'_'+c.round,matchKey:'audit',now,...(useUlt?{targetIds:[candidate.id]}:{})});
   if(useUlt)usedUlt[side]=true;else usedNorm[side]=c.round;
   now+=2100;
  }
  if(e.peekBasicTurn(s.turns)){e.stepLiveArenaHero(s);now+=750;}
  else if(c.round<15)e.advanceLiveArenaRound(s);else break;
 }
 const normal=c.events.filter(x=>x.action==='commander-support-normal'&&x.side===healSeat);
 return {winner:e.battleOutcome(c.teams).winner,rounds:c.round,normalPower,heal:normal.reduce((a,e)=>a+e.value,0),casts:normal.length,peak:Math.max(0,...normal.map(e=>e.value))};
}
try{
 for(const spec of specs){
 const h=team(spec.heal),d=team(spec.guard);
 assert.deepEqual(h.map(x=>x.rarity).sort(),d.map(x=>x.rarity).sort());
 for(const includeUlt of [false,true]){
  let output=[0,1].map(()=>({w:0,d:0,r:0,limit:0,heal:0,casts:0,peak:0,normalPower:null}));
  const runs=80;
  for(let i=0;i<runs;i++){
   const seat=i%2,rosters=seat?[d,h]:[h,d],profiles=seat?[profile('defense'),profile('support')]:[profile('support'),profile('defense')];
   for(const [j,e] of engines.entries()){
    const a=output[j],v=duel(e,rosters,profiles,seat,(Math.floor(i/2)+1)*7919,includeUlt);
    a.w+=v.winner===seat;a.d+=v.winner===null;a.r+=v.rounds;a.limit+=v.rounds===15;a.heal+=v.heal;a.casts+=v.casts;a.peak=Math.max(a.peak,v.peak);a.normalPower=v.normalPower;
   }
  }
  console.log(JSON.stringify({label:spec.label,includeUlt,runs,heal:spec.heal,guard:spec.guard,variants:output.map(a=>({...a,avgRounds:a.r/runs,avgHeal:a.casts?a.heal/a.casts:0}))}));
 }
 }
}finally{crypto.randomInt=originalRandom;syncBuiltinESMExports();}
