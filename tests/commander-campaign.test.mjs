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
