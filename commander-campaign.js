// Progression, rewards and unlocks are authoritative on the server.
// Distinct from campaign-measurement (acquisition telemetry).
import {LOGIN_REWARD_DAY_SQL,LOGIN_REWARD_TIMEZONE,LOGIN_REWARD_RESET_HOUR} from './login-rewards.js';
export const CAMPAIGN_VERSION='commander-campaign-v1';
const make=(id,name,difficulty,commander,level,gold,magicDust,diamonds,boss=false)=>Object.freeze({
 id,name,difficulty,commander,level,boss,rewards:Object.freeze([
  Object.freeze({gold,magicDust,diamonds}),
  Object.freeze({gold:75,magicDust:2,diamonds:0}),
  Object.freeze({gold:125,magicDust:3,diamonds:boss?2:0})
 ])
});
export const CAMPAIGN_STAGES=Object.freeze([
 make(1,'Hudut Karakolu','easy','attack',8,150,2,0),
 make(2,'Sisli Geçit','easy','defense',12,175,3,0),
 make(3,'Kayıp Sancak','easy','magic',15,200,4,1),
 make(4,'Taş Köprü','medium','support',18,225,5,0),
 make(5,'Akıncı Kampı','medium','attack',21,250,6,1),
 make(6,'Gece Nöbeti','medium','magic',24,275,7,0),
 make(7,'Kuşatma Hattı','medium','defense',27,300,8,1),
 make(8,'Karanlık Av','hard','attack',30,350,9,1),
 make(9,'Son Kapı','hard','support',35,400,10,1),
 make(10,'Demir Kale Muhafızı','hard','defense',40,900,25,8,true)
]);
const fail=(message,status=409)=>Object.assign(Error(message),{status});
const zero=()=>({gold:0,magicDust:0,diamonds:0});
const MAX=2147483647;
export function getCampaignStage(id){
 if(!Number.isInteger(id)||id<1||id>CAMPAIGN_STAGES.length)throw fail('Geçersiz sefer bölümü.',400);
 return CAMPAIGN_STAGES[id-1];
}
export function campaignRoomStage(room){
 if(room?.commanderCampaign==null)return null;
 const {version,stage}=room.commanderCampaign;
 if(version!==CAMPAIGN_VERSION)throw fail('Sefer sürümü doğrulanamadı.');
 const config=getCampaignStage(stage);
 if(room.difficulty!==config.difficulty)throw fail('Sefer zorluğu doğrulanamadı.');
 return config;
}
export function campaignStars(result){
 if(!result||result.winner!==0||result.live===true&&result.finished!==true)return 0;
 const heroes=result.teams?.[0];
 if(!Array.isArray(heroes)||heroes.length!==5||heroes.some(h=>!Number.isFinite(h.hp)))return 0;
 const survivors=heroes.filter(h=>h.hp>0).length;
 return survivors===5?3:survivors>=3?2:survivors>0?1:0;
}
export function newCampaignRewards(stage,previous,stars){
 if(!Number.isInteger(previous)||!Number.isInteger(stars)||previous<0||stars<0||previous>3||stars>3)throw fail('Sefer yıldızı doğrulanamadı.');
 const grants=[];
 for(let star=previous+1;star<=stars;star++)grants.push({star,...stage.rewards[star-1]});
 const total=grants.reduce((sum,x)=>({gold:sum.gold+x.gold,magicDust:sum.magicDust+x.magicDust,diamonds:sum.diamonds+x.diamonds}),zero());
 return {grants,total,best:Math.max(previous,stars)};
}
export async function verifyCampaignSchema(database){
 await database.query('SELECT account_id,stage,star,match_id FROM hero_auction_campaign_star_grants LIMIT 0');
 await database.query('SELECT account_id,diamonds FROM hero_auction_diamond_wallets LIMIT 0');
 const result=await database.query("SELECT convalidated FROM pg_constraint WHERE conrelid='hero_auction_campaign_star_grants'::regclass AND conname='hero_campaign_star_grants_pkey' AND contype='p'");
 if(result.rows.length!==1||!result.rows[0].convalidated)throw fail('Sefer ödül şeması hazır değil.',503);
 return true;
}
// Daily repeat awards are 25% of the first-star gold/dust, rounded to
// the closest 5 gold and integer dust. Never repeat diamond/star rewards.
export function campaignDailyReward(stage){
 const first=stage.rewards[0];
 return {gold:Math.round(first.gold/20)*5,magicDust:Math.max(1,Math.round(first.magicDust/4)),diamonds:0};
}
const DAY='^\\d{4}-\\d{2}-\\d{2}$';
const isDay=day=>typeof day==='string'&&new RegExp(DAY).test(day);
function repeatAvailable(firstDay,lastDay,today){
 return isDay(firstDay)&&isDay(today)&&firstDay<today&&(lastDay==null||isDay(lastDay)&&lastDay<today);
}
// Read the durable settlement receipts, joined through the existing indexed
// account entry ledger. They are persisted in the same transaction as wallets.
const dailyDateExpr="s.room_state#>>'{campaignReceipt,dailyReward,rewardDate}'";
const stageExpr="s.room_state#>>'{campaignReceipt,stage}'";
const versionExpr="s.room_state#>>'{campaignReceipt,version}'";
async function lastCampaignDailyDates(client,accountId){
 const result=await client.query(`SELECT ${stageExpr} AS stage,MAX(${dailyDateExpr}) AS day FROM hero_auction_bot_entries e JOIN hero_auction_bot_settlements s USING(match_id) WHERE e.account_id=$1 AND s.account_id=$1 AND s.outcome='win' AND ${versionExpr}=$2 AND ${dailyDateExpr} IS NOT NULL GROUP BY ${stageExpr}`,[accountId,CAMPAIGN_VERSION]);
 return new Map(result.rows.map(r=>[Number(r.stage),r.day]));
}
export async function campaignProgress(database,accountId){
 const rows=(await database.query(`SELECT stage,max(star)::integer AS stars,MIN(((created_at AT TIME ZONE 'Europe/Istanbul') - INTERVAL '2 hours')::date::text) FILTER(WHERE star=1) AS first_day FROM hero_auction_campaign_star_grants WHERE account_id=$1 AND version=$2 GROUP BY stage ORDER BY stage`,[accountId,CAMPAIGN_VERSION])).rows;
 const today=(await database.query(`SELECT ${LOGIN_REWARD_DAY_SQL} AS day`)).rows[0].day;
 const claimed=await lastCampaignDailyDates(database,accountId);
 const best=new Map(rows.map(x=>[Number(x.stage),x]));
 return {version:CAMPAIGN_VERSION,region:'Demir Krallık',totalStars:rows.reduce((n,r)=>n+Number(r.stars),0),dailyRepeat:{timezone:LOGIN_REWARD_TIMEZONE,resetHour:LOGIN_REWARD_RESET_HOUR,serverDay:today},stages:CAMPAIGN_STAGES.map(stage=>({...stage,stars:Number(best.get(stage.id)?.stars||0),unlocked:stage.id===1||best.has(stage.id-1),dailyRepeat:{available:repeatAvailable(best.get(stage.id)?.first_day,claimed.get(stage.id),today),reward:campaignDailyReward(stage)}}))};
}
// Caller holds the bot-entry-account transaction lock, so admission and retry
// cannot race another unresolved match or allow a stage skip.
export async function requireCampaignUnlock(client,accountId,stage){
 if(stage.id===1)return;
 const row=await client.query('SELECT 1 FROM hero_auction_campaign_star_grants WHERE account_id=$1 AND version=$2 AND stage=$3 AND star=1',[accountId,CAMPAIGN_VERSION,stage.id-1]);
 if(!row.rows.length)throw fail('Önce önceki sefer bölümünü kazanmalısın.');
}
// Before any dust lock, take diamond wallet lock in standard gold/diamond/dust
// order. This only runs for an authoritative campaign entry.
export async function lockCampaignDiamondWallet(client,accountId){
 await client.query('INSERT INTO hero_auction_diamond_wallets(account_id,diamonds) VALUES($1,0) ON CONFLICT DO NOTHING',[accountId]);
 const row=(await client.query('SELECT diamonds FROM hero_auction_diamond_wallets WHERE account_id=$1 FOR UPDATE',[accountId])).rows[0];
 if(!Number.isSafeInteger(row?.diamonds)||row.diamonds<0||row.diamonds>MAX)throw fail('Sefer elmas cüzdanı doğrulanamadı.',503);
 return row.diamonds;
}
// Called in the existing bot-settlement transaction after base reward writes.
// Unique (account,version,stage,star) and match receipt prevent repeated claims.
export async function grantCampaignStars(client,{stage,accountId,matchId,stars,before}){
 const priorRow=(await client.query(`SELECT COALESCE(max(star),0)::integer AS stars,MIN(((created_at AT TIME ZONE 'Europe/Istanbul') - INTERVAL '2 hours')::date::text) FILTER(WHERE star=1) AS first_day,${LOGIN_REWARD_DAY_SQL} AS today FROM hero_auction_campaign_star_grants WHERE account_id=$1 AND version=$2 AND stage=$3`,[accountId,CAMPAIGN_VERSION,stage.id])).rows[0];
 const prior=priorRow.stars;
 // Caller already holds the account's gold wallet row lock and the pending
 // bot-match lock. A concurrent settlement for this account cannot both see
 // an absent daily receipt. Same-match retries return the persisted receipt.
 let dailyReward=null;
 if(stars>0&&prior>0&&repeatAvailable(priorRow.first_day,null,priorRow.today)){
  const last=(await lastCampaignDailyDates(client,accountId)).get(stage.id);
  if(repeatAvailable(priorRow.first_day,last,priorRow.today))dailyReward={rewardDate:priorRow.today,...campaignDailyReward(stage)};
 }
 const {grants,total,best}=newCampaignRewards(stage,prior,stars);
 for(const key of Object.keys(total))if(!Number.isSafeInteger(before[key])||before[key]<0||before[key]>MAX-total[key]-(dailyReward?.[key]||0))throw fail('Sefer ödülü cüzdan sınırını aşıyor.',503);
 let balance={...before};
 for(const grant of grants){
  const after={gold:balance.gold+grant.gold,magicDust:balance.magicDust+grant.magicDust,diamonds:balance.diamonds+grant.diamonds};
  await client.query('INSERT INTO hero_auction_campaign_star_grants(account_id,version,stage,star,match_id,gold_amount,magic_dust_amount,diamond_amount,gold_before,gold_after,magic_dust_before,magic_dust_after,diamonds_before,diamonds_after) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)',[accountId,CAMPAIGN_VERSION,stage.id,grant.star,matchId,grant.gold,grant.magicDust,grant.diamonds,balance.gold,after.gold,balance.magicDust,after.magicDust,balance.diamonds,after.diamonds]);
  balance=after;
 }
 const combinedGold=total.gold+(dailyReward?.gold||0),combinedDust=total.magicDust+(dailyReward?.magicDust||0);
 if(combinedGold)await client.query('UPDATE hero_auction_wallets SET gold=gold+$2 WHERE account_id=$1',[accountId,combinedGold]);
 if(total.diamonds)await client.query('UPDATE hero_auction_diamond_wallets SET diamonds=diamonds+$2 WHERE account_id=$1',[accountId,total.diamonds]);
 if(combinedDust)await client.query('UPDATE hero_auction_magic_dust_wallets SET magic_dust=magic_dust+$2 WHERE account_id=$1',[accountId,combinedDust]);
 return {version:CAMPAIGN_VERSION,matchId,stage:stage.id,name:stage.name,stars,bestStars:best,newStars:grants.map(x=>x.star),rewards:total,...(dailyReward?{dailyReward}:{})};
}
