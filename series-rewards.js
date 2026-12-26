// Series rewards on top of the existing one-battle settlement. Gold goes
// through the existing idempotent gold award queue; dust and diamonds are
// rolled once, stored in room state, and credited once per award id.
import {randomInt as secureRandomInt} from 'node:crypto';
import {seriesBonusGold,rollSeriesChance,SERIES_LOSER_GOLD_PER_ROUND} from './public/series-rules.js';

const MAX=2147483647;
const fail=(message,status=503)=>Object.assign(Error(message),{status});

export function seriesRewardKind(room){
 if(room.mode==='bot')return ['easy','medium','hard'].includes(room.difficulty)?room.difficulty:'medium';
 return 'online';
}

// Pure plan. `currencyEnabled` gates dust/diamond rolls (both wallets needed).
export function planSeriesRewards(room,winner,{matchId,currencyEnabled=false,randomInt=secureRandomInt}={}){
 const state=room.seriesState;
 if(!state||state.length<=1||!(winner===0||winner===1))return null;
 const paid=room.mode==='bot'?!!room.botEntry:room.entryPaid===true;
 if(!paid)return null;
 const kind=seriesRewardKind(room),gold=[],currency=[];
 for(let seat=0;seat<2;seat++){
  const accountId=room.players[seat]?.accountId;
  if(!accountId||(room.mode==='bot'&&seat===1))continue;
  if(seat===winner){
   const amount=seriesBonusGold(state.length,kind);
   if(amount>0)gold.push({id:'series:'+matchId+':'+seat,accountId,amount,seat});
   if(currencyEnabled){
    const roll=rollSeriesChance(state.length,randomInt);
    if(roll.magicDust||roll.diamonds)currency.push({id:'series:'+matchId+':'+seat,accountId,seat,...roll});
   }
  }else{
   const amount=SERIES_LOSER_GOLD_PER_ROUND*(state.wins[seat]||0);
   if(amount>0)gold.push({id:'series-round:'+matchId+':'+seat,accountId,amount,seat});
  }
 }
 return {matchId,length:state.length,kind,winner,gold,currency};
}

export const SERIES_CURRENCY_TABLE='CREATE TABLE IF NOT EXISTS hero_auction_series_currency_awards (award_id TEXT PRIMARY KEY, account_id TEXT NOT NULL, magic_dust INTEGER NOT NULL CHECK(magic_dust>=0), diamonds INTEGER NOT NULL CHECK(diamonds>=0), created_at TIMESTAMPTZ NOT NULL DEFAULT NOW())';

export async function creditSeriesCurrency(database,award){
 const client=await database.connect();
 try{
  await client.query('BEGIN');
  const inserted=await client.query('INSERT INTO hero_auction_series_currency_awards(award_id,account_id,magic_dust,diamonds) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING RETURNING award_id',[award.id,award.accountId,award.magicDust,award.diamonds]);
  if(inserted.rowCount){
   await client.query('INSERT INTO hero_auction_diamond_wallets(account_id,diamonds) VALUES($1,0) ON CONFLICT DO NOTHING',[award.accountId]);
   const diamonds=Number((await client.query('SELECT diamonds FROM hero_auction_diamond_wallets WHERE account_id=$1 FOR UPDATE',[award.accountId])).rows[0]?.diamonds);
   await client.query('INSERT INTO hero_auction_magic_dust_wallets(account_id,magic_dust) VALUES($1,0) ON CONFLICT DO NOTHING',[award.accountId]);
   const dust=Number((await client.query('SELECT magic_dust FROM hero_auction_magic_dust_wallets WHERE account_id=$1 FOR UPDATE',[award.accountId])).rows[0]?.magic_dust);
   if(!Number.isSafeInteger(diamonds)||!Number.isSafeInteger(dust)||diamonds>MAX-award.diamonds||dust>MAX-award.magicDust)throw fail('Seri ödülü cüzdan sınırını aşıyor.');
   if(award.diamonds)await client.query('UPDATE hero_auction_diamond_wallets SET diamonds=diamonds+$2 WHERE account_id=$1',[award.accountId,award.diamonds]);
   if(award.magicDust)await client.query('UPDATE hero_auction_magic_dust_wallets SET magic_dust=magic_dust+$2 WHERE account_id=$1',[award.accountId,award.magicDust]);
  }
  await client.query('COMMIT');
  return true;
 }catch(error){await client.query('ROLLBACK').catch(()=>{});throw error}finally{client.release()}
}

// Public receipt for the result screen.
export function seriesRewardView(room,seat){
 const plan=room.seriesRewards;
 if(!plan||(seat!==0&&seat!==1))return null;
 const gold=plan.gold.filter(award=>award.seat===seat).reduce((sum,award)=>sum+award.amount,0);
 const currency=plan.currency.find(award=>award.seat===seat);
 return {length:plan.length,winner:plan.winner,gold,magicDust:currency?.magicDust||0,diamonds:currency?.diamonds||0};
}
