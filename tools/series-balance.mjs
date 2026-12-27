// Series balance report: star and bond effects in the real battle engine, and
// whole simulated series (length, choices). Usage: node tools/series-balance.mjs [trials]
import {simulateRosterBattle,battleRoster} from '../battle-roster.js';
import {countBonds} from '../public/team-bonds.js';
import {recordSeriesBattle,applySeriesChoices,submitSeriesChoice} from '../series-match.js';
import {chooseBotSeriesChoice,SERIES_LENGTHS} from '../public/series-rules.js';
import {buildDefaultFormation} from '../public/preparation-formation.js';

const trials=Number(process.argv[2]||4000);
const byId=new Map(battleRoster.map(h=>[h.id,h]));
const ids=battleRoster.map(h=>h.id),powerOf=id=>byId.get(id).proposedPower;
let state=12345;const rnd=()=>(state=(state*1664525+1013904223)%4294967296)/4294967296;
const randomInt=n=>Math.floor(rnd()*n);
const card=id=>({id,name:byId.get(id).name,power:powerOf(id)});
function arrange(team){
 const meta=team.map(c=>({...c,role:byId.get(c.id).role,laneModifiers:byId.get(c.id).laneModifiers}));
 const f=buildDefaultFormation(meta);
 return f.positions.map((index,slot)=>({...meta[index],lane:f.lanes[slot]}));
}
const battle=(a,b,seed,options={})=>simulateRosterBattle(arrange(a),arrange(b),{seed,remainingCredits:[0,0],...options}).winner;
const draw=()=>{const pool=[...ids];const pick=()=>Array.from({length:5},()=>card(pool.splice(randomInt(pool.length),1)[0]));return [pick(),pick()];};
const pct=x=>(x*100).toFixed(1)+'%';

// 1) One battle, same rosters, with and without the change.
function compare(name,change,filter=()=>true){
 let base=0,changed=0,n=0;
 for(let t=0;t<trials;t++){
  const [a,b]=draw();if(!filter(a,b))continue;n++;
  const seed='balance-'+name+'-'+t;
  if(battle(a,b,seed,change.baseOptions)===0)base++;
  const [a2,b2,options]=change.apply(structuredClone(a),structuredClone(b));
  if(battle(a2,b2,seed,options)===0)changed++;
 }
 console.log(`${name}: ${pct(base/n)} -> ${pct(changed/n)} (${n} rosters)`);
}
const best=team=>[...team].sort((x,y)=>y.power-x.power)[0];
compare('1 star on strongest hero',{apply:(a,b)=>{best(a).stars=1;return [a,b]}});
compare('2 stars on strongest hero',{apply:(a,b)=>{best(a).stars=2;return [a,b]}});
compare('1 star on weakest hero',{apply:(a,b)=>{[...a].sort((x,y)=>x.power-y.power)[0].stars=1;return [a,b]}});
const hasBond=team=>Object.values(countBonds(team)).some(n=>n>=2);
compare('active bond on (rival has none)',{baseOptions:{teamBonds:false},apply:(a,b)=>[a,b,{teamBonds:true}]},(a,b)=>hasBond(a)&&!hasBond(b));
const bigBond=team=>Object.values(countBonds(team)).some(n=>n>=3);
compare('bond of 3+ heroes on (rival has none)',{baseOptions:{teamBonds:false},apply:(a,b)=>[a,b,{teamBonds:true}]},(a,b)=>bigBond(a)&&!hasBond(b));

// 2) Whole series between two computer players.
function series(length,strategy){
 const [a,b]=draw();
 const room={code:'123',created:1,matchNumber:1,phase:'finished',mode:'bot',difficulty:'hard',seriesLength:length,players:[{team:a},{team:b}]};
 let guard=0;
 while(guard++<20){
  const winner=battle(room.players[0].team,room.players[1].team,'series-'+length+'-'+guard+'-'+rnd());
  const outcome=recordSeriesBattle(room,winner,{pool:ids,powerOf,randomInt});
  if(outcome.decided)return {winner:outcome.winner,battles:room.seriesState.battles};
  const state=room.seriesState;
  if(strategy==='smart')submitSeriesChoice(room,0,chooseBotSeriesChoice({team:room.players[0].team,offers:state.offers[0],difficulty:'hard',powerOf}));
  else if(strategy==='none')state.choices[0]={type:'skip'};
  // seat 0 'auto' leaves its choice empty: the timeout default applies.
  applySeriesChoices(room,{cardFor:card});
 }
 throw Error('series did not end');
}
for(const length of SERIES_LENGTHS){
 const n=Math.max(200,Math.floor(trials/4)),stats={};
 for(const strategy of ['smart','auto','none']){
  let wins=0,battles=0;
  for(let i=0;i<n;i++){const r=series(length,strategy);if(r.winner===0)wins++;battles+=r.battles;}
  stats[strategy]={wins:wins/n,battles:battles/n};
 }
 console.log(`${length} rounds: avg battles ${stats.smart.battles.toFixed(2)} | seat 0 win rate vs computer: bot logic ${pct(stats.smart.wins)}, timeout default ${pct(stats.auto.wins)}, never choose ${pct(stats.none.wins)}`);
}
