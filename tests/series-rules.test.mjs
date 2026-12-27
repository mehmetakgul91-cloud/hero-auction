import test from 'node:test';
import assert from 'node:assert/strict';
import {
 SERIES_LENGTHS,normalizeSeriesLength,seriesWinsNeeded,seriesOutcome,seriesGold,seriesBonusGold,rollSeriesChance,
 seriesOffers,chooseBotSeriesChoice,defaultSeriesChoice,validateSeriesChoice,bondProgress
} from '../public/series-rules.js';
import {battleRoundKey,stripBattleRound,recordSeriesBattle,applySeriesChoices,submitSeriesChoice,seriesChoicesDue,carriedFormation,seriesView,roomSeriesLength} from '../series-match.js';
import {planSeriesRewards} from '../series-rewards.js';
import {settleLiveBattle} from '../live-battle-settlement.js';
import {battleRoster} from '../battle-roster.js';
import {heroBond,countBonds} from '../public/team-bonds.js';

const powerOf=id=>battleRoster.find(h=>h.id===id).proposedPower;
const card=id=>({id,name:battleRoster.find(h=>h.id===id).name,power:powerOf(id)});
const pool=battleRoster.map(h=>h.id);
const counter=()=>{let n=0;return max=>(n++*7)%max;};
const room=(extra={})=>({code:'123',created:5,matchNumber:2,phase:'finished',mode:'friend',entryPaid:true,seriesLength:5,
 players:[{name:'A',accountId:'a',team:['original:01','original:02','original:04','original:05','original:06'].map(card)},{name:'B',accountId:'b',team:['original:08','original:10','original:11','original:12','original:14'].map(card)}],...extra});

test('series lengths, wins needed and outcomes',()=>{
 assert.deepEqual(SERIES_LENGTHS,[1,3,5,7]);
 assert.deepEqual(SERIES_LENGTHS.map(seriesWinsNeeded),[1,2,3,4]);
 assert.equal(normalizeSeriesLength('5'),5);assert.equal(normalizeSeriesLength(4),3);assert.equal(normalizeSeriesLength(undefined,1),1);
 assert.equal(seriesOutcome({length:5,wins:[2,2],battles:4}),undefined);
 assert.equal(seriesOutcome({length:5,wins:[3,1],battles:4}),0);
 assert.equal(seriesOutcome({length:3,wins:[1,1],battles:5}),null,'drawn battles cap the series');
 assert.equal(seriesOutcome({length:1,wins:[0,1],battles:1}),1);
});

test('rewards scale with length and keep the existing one-battle amounts',()=>{
 assert.deepEqual(['easy','medium','hard','online'].map(kind=>seriesGold(1,kind)),[100,125,175,120]);
 assert.deepEqual([1,3,5,7].map(n=>seriesGold(n,'easy')),[100,200,300,400]);
 assert.deepEqual([1,3,5,7].map(n=>seriesGold(n,'online')),[120,240,360,480]);
 assert.deepEqual([1,3,5,7].map(n=>seriesBonusGold(n,'hard')),[0,175,350,525]);
 const always=()=>0,never=max=>max-1;
 assert.deepEqual(rollSeriesChance(1,always),{magicDust:0,diamonds:0});
 assert.deepEqual(rollSeriesChance(3,always),{magicDust:5,diamonds:0});
 assert.deepEqual(rollSeriesChance(7,always),{magicDust:5,diamonds:1});
 assert.deepEqual(rollSeriesChance(7,never),{magicDust:0,diamonds:0});
 // Over every dust roll value, 30% / 50% / 75% hit.
 for(const [length,rate] of [[5,.1],[7,.2],[3,0]]){let hits=0;for(let i=0;i<10000;i++){let k=0;const r=rollSeriesChance(length,max=>[9999,0,i][k++]);if(r.diamonds)hits++;}assert.equal(hits/10000,rate,'diamond chance '+length);}
 for(const [length,rate] of [[3,.3],[5,.5],[7,.75]]){let hits=0;for(let i=0;i<10000;i++){let k=0;const r=rollSeriesChance(length,max=>[i,0,9999][k++]);if(r.magicDust)hits++;}assert.equal(hits/10000,rate);}
});

test('offers are disjoint, unowned and include a bond step when one exists',()=>{
 const teams=room().players.map(p=>p.team);
 const offers=seriesOffers({pool,teams,counts:[3,4],randomInt:counter()});
 assert.equal(offers[0].length,3);assert.equal(offers[1].length,4);
 const owned=new Set(teams.flat().map(c=>c.id));
 assert.ok(offers.flat().every(id=>!owned.has(id)));
 assert.equal(new Set(offers.flat()).size,7);
 for(const seat of [0,1]){const counts=countBonds(teams[seat]);assert.ok(offers[seat].some(id=>counts[heroBond(id)]>=1),'seat '+seat+' gets a bond-building offer');}
 assert.deepEqual(bondProgress(teams[0],'original:03'),{bond:'ember',count:2,size:2,completes:true,strengthens:false});
 assert.deepEqual(bondProgress([...teams[0],{id:'original:03'}],'original:07'),{bond:'ember',count:3,size:2,completes:false,strengthens:true});
});

test('bot completes a bond when it can, otherwise strengthens',()=>{
 const team=room().players[0].team;
 const choice=chooseBotSeriesChoice({team,offers:['original:03','original:13'],difficulty:'hard',powerOf});
 assert.equal(choice.type,'replace');assert.equal(choice.offerId,'original:03');
 assert.notEqual(heroBond(choice.outId),'ember');
 const strengthen=chooseBotSeriesChoice({team,offers:['original:13'],difficulty:'medium',powerOf});
 assert.equal(strengthen.type,'strengthen');
 assert.deepEqual(defaultSeriesChoice(team),{type:'strengthen',heroId:'original:06'},'strongest hero (91)');
 const maxed=team.map(c=>({...c,stars:2}));
 assert.equal(defaultSeriesChoice(maxed),null);
 assert.equal(validateSeriesChoice({type:'strengthen',heroId:maxed[0].id},maxed,[]),false);
});

test('series state: keys, choices, timeout default and carried formation',()=>{
 const r=room();
 assert.equal(battleRoundKey(r),'2:5');assert.equal(roomSeriesLength(r),5);assert.equal(roomSeriesLength({...r,commanderCampaign:{stage:1}}),1);
 assert.deepEqual(recordSeriesBattle(r,0,{pool,powerOf,randomInt:counter(),now:1000}),{decided:false,winner:null});
 assert.equal(r.seriesState.phase,'choice');assert.equal(r.seriesState.offers[0].length,3);assert.equal(r.seriesState.offers[1].length,4,'battle loser sees four offers');
 assert.equal(r.seriesState.deadline,1000+8000+30000);
 assert.equal(seriesChoicesDue(r,1000),false);assert.equal(seriesChoicesDue(r,r.seriesState.deadline),true);
 assert.throws(()=>submitSeriesChoice(r,0,{type:'replace',offerId:r.seriesState.offers[1][0],outId:'original:01'}),/Geçersiz/);
 submitSeriesChoice(r,0,{type:'replace',offerId:r.seriesState.offers[0][0],outId:'original:02'});
 assert.throws(()=>submitSeriesChoice(r,0,{type:'strengthen',heroId:'original:01'}),/zaten/);
 const view=seriesView(r,1,{heroInfo:id=>({id})});
 assert.equal(view.opponentChosen,true);assert.equal(view.offers.length,4);assert.equal(view.chosen,null);
 const formation={positions:[4,3,2,1,0],lanes:['front','front','back','back','back'],roles:[]};
 const offered=r.seriesState.offers[0][0];
 const applied=applySeriesChoices(r,{cardFor:card,previousFormations:[formation,null]});
 assert.equal(applied[0].type,'replace');
 assert.equal(applied[1].type,'strengthen');assert.equal(applied[1].auto,true,'no answer in time: strongest hero gets a star');
 assert.equal(r.players[0].team[1].id,offered);assert.equal(r.players[0].team[1].cost,0);
 assert.equal(r.players[1].team.find(c=>c.id===applied[1].heroId).stars,1);
 assert.equal(r.seriesState.round,2);assert.equal(battleRoundKey(r),'2:5:r2');assert.equal(stripBattleRound(battleRoundKey(r)),'2:5');
 const carried=carriedFormation(r,0,r.players[0].team.map(c=>({...c,role:battleRoster.find(h=>h.id===c.id).role})));
 assert.deepEqual(carried.positions,formation.positions);
 assert.equal(recordSeriesBattle(r,0,{pool,powerOf,randomInt:counter()}).decided,false);
 assert.equal(recordSeriesBattle(r,0,{pool,powerOf,randomInt:counter()}).replayed,true,'the same battle is counted once');
});

test('a live battle settles the match only once the series is decided',()=>{
 const r=room({seriesLength:3});
 const snapshot=winner=>({finished:true,round:4,teams:[[{hp:winner===0?10:0}],[{hp:winner===1?10:0}]],events:[],summary:{}});
 let settled=0;
 const settle=(roomArg,winner)=>{const outcome=recordSeriesBattle(roomArg,winner,{pool,powerOf,randomInt:counter()});if(outcome.decided){settled++;roomArg.matchSettled=true;return true}return false};
 const start=()=>{r.battleSync={key:battleRoundKey(r),result:{live:true}};r.battleSettlementPending=true;};
 start();assert.equal(settleLiveBattle(r,'123:'+battleRoundKey(r),snapshot(0),settle),true);
 assert.equal(settled,0);assert.equal(r.battleSettlementPending,true,'series continues');
 r.seriesState.choices=[{type:'skip'},{type:'skip'}];applySeriesChoices(r,{cardFor:card});
 start();assert.equal(settleLiveBattle(r,'123:2:5',snapshot(0),settle),false,'an old battle key is ignored');
 assert.equal(settleLiveBattle(r,'123:'+battleRoundKey(r),snapshot(0),settle),true);
 assert.equal(settled,1);assert.equal(r.battleSettlementPending,false);assert.equal(r.seriesState.winner,0);
});

test('reward plan: winner bonus, loser round gold, chance only when currencies are on',()=>{
 const r=room({seriesLength:5});
 r.seriesState={length:5,wins:[3,2]};
 const plan=planSeriesRewards(r,0,{matchId:'123:2:5',currencyEnabled:true,randomInt:()=>0});
 assert.deepEqual(plan.gold.map(a=>[a.seat,a.amount]),[[0,240],[1,40]]);
 assert.deepEqual(plan.currency.map(a=>[a.seat,a.magicDust,a.diamonds]),[[0,5,1]]);
 assert.equal(planSeriesRewards(r,0,{matchId:'x',currencyEnabled:false,randomInt:()=>0}).currency.length,0);
 assert.equal(planSeriesRewards({...r,seriesState:{length:1,wins:[1,0]}},0,{matchId:'x'}),null,'one battle keeps the old settlement only');
 assert.equal(planSeriesRewards({...r,entryPaid:false},0,{matchId:'x'}),null);
 const bot=planSeriesRewards({...r,mode:'bot',difficulty:'medium',botEntry:{},players:[r.players[0],{name:'Bilgisayar'}]},1,{matchId:'b',currencyEnabled:true,randomInt:()=>0});
 assert.deepEqual(bot.gold.map(a=>[a.seat,a.amount]),[[0,60]],'the computer gets nothing; the human gets 20 per won battle');
});
