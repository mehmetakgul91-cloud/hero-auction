import test from 'node:test';
import assert from 'node:assert/strict';
import {CAMPAIGN_STAGES,CAMPAIGN_VERSION,getCampaignStage,campaignRoomStage,campaignStars,newCampaignRewards} from '../commander-campaign.js';
import {campaignRemaining,validCampaignProgress,campaignResultCopy} from '../public/commander-campaign-ui.js';
const win=n=>({winner:0,live:true,finished:true,teams:[Array.from({length:5},(_,i)=>({hp:i<n?10:0}))]});
test('10 progressive stages with final boss and bounded first-clear bonuses',()=>{
 assert.equal(CAMPAIGN_STAGES.length,10);
 assert.equal(CAMPAIGN_STAGES.at(-1).boss,true);
 assert.equal(CAMPAIGN_STAGES.at(-1).level,40);
 assert.ok(CAMPAIGN_STAGES.every((s,i)=>s.id===i+1&&(!i||s.level>=CAMPAIGN_STAGES[i-1].level)));
 for(const id of [0,11,'1',null])assert.throws(()=>getCampaignStage(id));
 const sum=CAMPAIGN_STAGES.reduce((o,s)=>{const r=newCampaignRewards(s,0,3).total;return{gold:o.gold+r.gold,magicDust:o.magicDust+r.magicDust,diamonds:o.diamonds+r.diamonds}},{gold:0,magicDust:0,diamonds:0});
 assert.deepEqual(sum,{gold:5225,magicDust:129,diamonds:15});
});
test('stars use authoritative win and living heroes, never client score',()=>{
 assert.equal(campaignStars(win(1)),1);assert.equal(campaignStars(win(2)),1);assert.equal(campaignStars(win(3)),2);assert.equal(campaignStars(win(4)),2);assert.equal(campaignStars(win(5)),3);
 assert.equal(campaignStars({ ...win(5),finished:false}),0);
 assert.equal(campaignStars({...win(5),winner:1}),0);
 assert.equal(campaignStars({...win(5),winner:null}),0);
 assert.equal(campaignStars({winner:0}),0);
});
test('star improvements only unlock new grants; no repeated bonuses',()=>{
 const stage=getCampaignStage(10);
 assert.deepEqual(newCampaignRewards(stage,0,1).total,stage.rewards[0]);
 assert.deepEqual(newCampaignRewards(stage,1,3).total,{gold:200,magicDust:5,diamonds:2});
 for(const next of [0,1,2,3])assert.deepEqual(newCampaignRewards(stage,3,next).total,{gold:0,magicDust:0,diamonds:0});
 assert.equal(campaignRoomStage({difficulty:'hard',commanderCampaign:{version:CAMPAIGN_VERSION,stage:10}}).id,10);
 assert.throws(()=>campaignRoomStage({difficulty:'easy',commanderCampaign:{version:CAMPAIGN_VERSION,stage:10}}),/zorluğu/);
 assert.throws(()=>campaignRoomStage({commanderCampaign:{version:'unknown',stage:1}}),/sürümü/);
});
test('client receives only verified progress and displays matching receipts',()=>{
 const stages=CAMPAIGN_STAGES.map(s=>({...s,stars:s.id===1?1:0,unlocked:s.id<3}));
 assert.ok(validCampaignProgress({version:CAMPAIGN_VERSION,stages}));
 assert.deepEqual(campaignRemaining(stages[0]),{gold:200,magicDust:5,diamonds:0});
 const receipt={version:CAMPAIGN_VERSION,matchId:'111:1:10',stars:1,newStars:[1],rewards:stages[0].rewards[0]};
 assert.match(campaignResultCopy(receipt,'111:1:10'),/150 altın/);
 assert.equal(campaignResultCopy(receipt,'111:1:11'),null);
 assert.match(campaignResultCopy({...receipt,newStars:[]},receipt.matchId),/daha önce/);
});

test('only a committed matching win opens next stage; boss, defeat, stale and mismatched receipt do not',async()=>{
 const {campaignNextStageId}=await import('../public/commander-campaign-ui.js');
 const campaign={version:CAMPAIGN_VERSION,stage:3};
 const receipt={version:CAMPAIGN_VERSION,matchId:'111:1:10',stage:3,stars:1,newStars:[],rewards:{gold:0,magicDust:0,diamonds:0}};
 assert.equal(campaignNextStageId(campaign,receipt,receipt.matchId),4);
 for(const r of [null,{...receipt,stage:2},{...receipt,stars:0},{...receipt,matchId:'old'},{...receipt,stars:4}])assert.equal(campaignNextStageId(campaign,r,receipt.matchId),null);
 assert.equal(campaignNextStageId({...campaign,stage:10},{...receipt,stage:10},receipt.matchId),null);
});
test('next stage follows verified progress, next difficulty, explicit consent and durable admission',async()=>{
 const {startCampaignNext}=await import('../public/commander-campaign-ui.js');
 const matchId='123:1:101',campaign={version:CAMPAIGN_VERSION,stage:3},receipt={...campaign,matchId,stars:1,newStars:[1],rewards:{gold:200,magicDust:4,diamonds:1}};
 const paths=[],auth={type:'google',authToken:'fixture',user:{sub:'fixture',name:'Fixture'}};
 let calls=0,completed=0,locked=false,pending=false,stale=false;
 const args={matchId,stageId:4,code:'123',token:'old',auth,isCurrent:()=>!stale,consent:{
  async request(scope,difficulty){assert.equal(difficulty,'medium');assert.match(scope,/campaign-next:123:1:101:4$/);return {difficulty,requestId:'fixture-id',botTermsVersion:'bot-free-v2'}},
  complete(){completed++}},
  post:async(path,body)=>{paths.push(path);if(path==='/api/state')return {room:{matchId,commanderCampaign:campaign,campaignReceipt:receipt,botSettlementPending:pending}};
   if(path==='/api/commander-campaign/progress')return {version:CAMPAIGN_VERSION,stages:CAMPAIGN_STAGES.map(s=>({...s,stars:s.id<4?1:0,unlocked:s.id<4||(!locked&&s.id===4)}))};
   calls++;assert.deepEqual(body,{difficulty:'medium',requestId:'fixture-id',botTermsVersion:'bot-free-v2',commanderCampaignStage:4,universe:'mixed',name:'Fixture'});return {room:{phase:'auction',code:'456',commanderCampaign:{version:CAMPAIGN_VERSION,stage:4}},token:'new'};}};
 assert.deepEqual(await startCampaignNext(args),{code:'456',token:'new'});assert.equal(calls,1);assert.equal(completed,1);assert.deepEqual(paths,['/api/state','/api/commander-campaign/progress','/api/bot']);
 locked=true;await assert.rejects(()=>startCampaignNext(args),/henüz açılmadı/);locked=false;
 pending=true;await assert.rejects(()=>startCampaignNext(args),/kesinleşmedi/);pending=false;
 stale=true;assert.equal(await startCampaignNext(args),null);assert.equal(calls,1);
});

test('daily repeat bonus is limited to gold and dust, scales per stage, and receipt text distinguishes one-time stars',async()=>{
 const {campaignDailyReward}=await import('../commander-campaign.js');
 const sum=CAMPAIGN_STAGES.map(campaignDailyReward).reduce((a,b)=>({gold:a.gold+b.gold,magicDust:a.magicDust+b.magicDust,diamonds:a.diamonds+b.diamonds}),{gold:0,magicDust:0,diamonds:0});
 assert.deepEqual(sum,{gold:815,magicDust:21,diamonds:0});
 const receipt={version:CAMPAIGN_VERSION,matchId:'111:1:10',stage:1,stars:3,newStars:[],rewards:{gold:0,magicDust:0,diamonds:0},dailyReward:{rewardDate:'2026-12-25',gold:40,magicDust:1,diamonds:0}};
 assert.match(campaignResultCopy(receipt,receipt.matchId),/Günlük tekrar ödülü: 40 altın/);
 assert.doesNotMatch(campaignResultCopy({...receipt,dailyReward:{...receipt.dailyReward,diamonds:1}},receipt.matchId),/Günlük tekrar ödülü/);
});
