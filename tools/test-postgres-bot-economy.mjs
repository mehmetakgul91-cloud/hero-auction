// Real PostgreSQL integration. Fresh isolated fixture DB only; never production.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {CAMPAIGN_VERSION,campaignProgress,verifyCampaignSchema} from '../commander-campaign.js';
import {admitBotMatch,settleBotMatch,findBotAdmission,recoverBotMatches,verifyBotEconomySchema,BOT_ECONOMY} from '../bot-economy.js';
const APPROVED='postgresql://test:test@127.0.0.1:5432/hero_bot_economy_test';
if(process.env.HERO_BOT_ECONOMY_TEST_DB!==APPROVED||process.env.DATABASE_URL){console.error('REFUSED: exact disposable loopback HERO_BOT_ECONOMY_TEST_DB required; remove DATABASE_URL. No connection attempted.');process.exit(1)}
const {default:pg}=await import('pg');
const pool=new pg.Pool({host:'127.0.0.1',port:5432,database:'hero_bot_economy_test',user:'test',password:'test',ssl:false,max:20,connectionTimeoutMillis:5000,idleTimeoutMillis:1000,options:'-c statement_timeout=10000 -c lock_timeout=5000',application_name:'hero-disposable-bot-integration'});
let serial=100,passed=0;
const fixture=(difficulty='medium')=>{const n=++serial;return{code:String(n),created:n*1000,matchNumber:1,mode:'bot',phase:'auction',difficulty,players:[{accountId:`synthetic-bot-${n}`,token:`fixture-${n}`},{token:'synthetic-bot'}],series:[0,0]}};
const admit=(room,requestId=randomUUID(),database=pool)=>admitBotMatch({database,accountId:room.players[0].accountId,requestId,room});
const finish=(room,winner=0,database=pool,extra={})=>settleBotMatch({database,room:{...room,phase:'finished',battleSync:{result:{winner,live:true,finished:true}}},winner,...extra});
const wallet=async room=>(await pool.query('SELECT w.gold,d.magic_dust FROM hero_auction_wallets w LEFT JOIN hero_auction_magic_dust_wallets d USING(account_id) WHERE account_id=$1',[room.players[0].accountId])).rows[0];
const check=async(name,fn)=>{await fn();passed++;console.log('PASS '+name)};
function lostCommit(){let armed=true;return{async connect(){const client=await pool.connect();return{async query(...args){const result=await client.query(...args);if(args[0]==='COMMIT'&&armed){armed=false;throw Error('Injected lost COMMIT response')}return result},release:()=>client.release()}}}}
try{
 assert.equal((await pool.query('SELECT current_database() AS db')).rows[0].db,'hero_bot_economy_test');
 assert.equal(Number((await pool.query("SELECT count(*) AS n FROM pg_tables WHERE schemaname='public'")).rows[0].n),0,'Use a fresh empty disposable database; this harness never resets data.');
 await pool.query('CREATE TABLE hero_auction_wallets(account_id TEXT PRIMARY KEY,gold INTEGER NOT NULL CHECK(gold>=0)); CREATE TABLE hero_auction_magic_dust_wallets(account_id TEXT PRIMARY KEY REFERENCES hero_auction_wallets(account_id),magic_dust INTEGER NOT NULL CHECK(magic_dust>=0)); CREATE TABLE hero_auction_rooms(code VARCHAR(3) PRIMARY KEY,state JSONB NOT NULL,updated_at TIMESTAMPTZ DEFAULT NOW());');
 await pool.query(await readFile(new URL('../migrations/009-bot-fixed-economy.sql',import.meta.url),'utf8'));

 const legacy=[];
 for(const outcome of ['tie','server_failure','loss','win']){
  const r=fixture('medium'),matchId=`${r.code}:1:${r.created}`,requestId=randomUUID();
  const paid={...r,entryPaid:true,botEconomyVersion:'bot-fixed-v1',botEntry:{matchId,requestId,version:'bot-fixed-v1',difficulty:r.difficulty,entryGold:50}};
  await pool.query('INSERT INTO hero_auction_wallets VALUES($1,450)',[r.players[0].accountId]);
  await pool.query('INSERT INTO hero_auction_bot_entries(match_id,account_id,request_id,difficulty,config_version,entry_gold,gold_before,gold_after,room_state) VALUES($1,$2,$3,$4,$5,50,500,450,$6::jsonb)',[matchId,r.players[0].accountId,requestId,r.difficulty,'bot-fixed-v1',JSON.stringify(paid)]);
  await pool.query('INSERT INTO hero_auction_rooms(code,state) VALUES($1,$2::jsonb)',[r.code,JSON.stringify(paid)]);legacy.push({outcome,paid});
 }
 const migration10=await readFile(new URL('../migrations/010-bot-free-entry.sql',import.meta.url),'utf8');
 await assert.rejects(verifyBotEconomySchema(pool),/şeması/);
 const preserved=async()=>JSON.stringify((await pool.query("SELECT (SELECT jsonb_agg(to_jsonb(e) ORDER BY match_id) FROM hero_auction_bot_entries e) AS entries,(SELECT jsonb_agg(to_jsonb(w) ORDER BY account_id) FROM hero_auction_wallets w) AS wallets")).rows[0]);
 const beforeMigration=await preserved();
 await check('migration DDL rolls back atomically and original paid constraints stay enforced',async()=>{
  const c=await pool.connect();try{await c.query('BEGIN');await c.query(migration10.replace(/^BEGIN;$/m,'').replace(/^COMMIT;$/m,''));await assert.rejects(c.query('SELECT 1/0'));await c.query('ROLLBACK')}finally{c.release()}
  await assert.rejects(verifyBotEconomySchema(pool),/şeması/);assert.equal(await preserved(),beforeMigration);
 });
 await pool.query(migration10);assert.equal(await verifyBotEconomySchema(pool),true);assert.equal(await preserved(),beforeMigration);

 await check('migration preserves and settles legacy v1 paid refund/loss/win exactly once',async()=>{
  for(const {outcome,paid} of legacy){const winner=outcome==='win'?0:outcome==='loss'?1:null,extra=outcome==='server_failure'?{serverFailure:'server_restart'}:{};
   const result=await finish(paid,winner,pool,extra);await finish(paid,winner,pool,extra);
   assert.equal(result.receipt.configVersion,'bot-fixed-v1');assert.equal(result.receipt.rewards.gold,outcome==='win'?125:outcome==='loss'?0:50);
   assert.equal((await wallet(paid)).gold,outcome==='win'?575:outcome==='loss'?450:500);
  }
 });
 await check('schema rejects version/price/balance mismatches and phantom v2 refunds',async()=>{
  const r=(await admit(fixture())).room,id=r.botEntry.matchId;
  for(const sql of ["UPDATE hero_auction_bot_entries SET entry_gold=50 WHERE match_id=$1","UPDATE hero_auction_bot_entries SET config_version='bot-fixed-v1' WHERE match_id=$1","UPDATE hero_auction_bot_entries SET gold_after=gold_before-50 WHERE match_id=$1"]){await assert.rejects(pool.query(sql,[id]),e=>e.code==='23514')}
  await finish(r,null);
  await assert.rejects(pool.query('UPDATE hero_auction_bot_settlements SET gold_amount=50,gold_after=gold_before+50 WHERE match_id=$1',[id]),e=>e.code==='23514');
 });

 await check('parallel identical request debits once and distinct pending requests reject',async()=>{const r=fixture(),id=randomUUID();const all=await Promise.all(Array.from({length:16},()=>admit(r,id)));assert.equal(all.filter(v=>!v.replayed).length,1);assert.equal((await wallet(r)).gold,500);await assert.rejects(admit({...r,code:'900'},randomUUID()),/Önceki/);await finish(all[0].room,1)});
 await check('all fixed difficulty win loss tie outcomes and repeated settlements',async()=>{for(const d of ['easy','medium','hard'])for(const w of [0,1,null]){const r=(await admit(fixture(d))).room;const all=await Promise.all(Array.from({length:10},()=>finish(r,w)));assert.equal(all.filter(v=>!v.replayed).length,1);assert.deepEqual(await wallet(r),{gold:500+(w===0?BOT_ECONOMY.difficulties[d].gold:0),magic_dust:w===0?BOT_ECONOMY.difficulties[d].magicDust:0});assert.equal(all[0].receipt.rewards.diamonds,0)}});
 await check('lost entry COMMIT and restart lookup recover same room without another charge',async()=>{const r=fixture(),id=randomUUID();await assert.rejects(admit(r,id,lostCommit()),e=>e.uncertain);const recovered=await findBotAdmission({database:pool,accountId:r.players[0].accountId,requestId:id});assert.equal(recovered.room.players[0].token,r.players[0].token);await admit(r,id);assert.equal((await wallet(r)).gold,500);await finish(recovered.room,1)});
 await check('lost settlement COMMIT and new pool connection replay exactly once',async()=>{const r=(await admit(fixture('hard'))).room;await assert.rejects(finish(r,0,lostCommit()),e=>e.uncertain);const again=await finish(r);assert.equal(again.replayed,true);assert.deepEqual(await wallet(r),{gold:675,magic_dust:5});const recovered=(await recoverBotMatches(pool)).find(v=>v.match_id===again.receipt.matchId);assert.equal(recovered.room.matchSettled,true);assert.deepEqual(recovered.room.series,[1,0])});
 await check('zero and low balances enter free; wallet overflow are atomic',async()=>{const r=fixture();await pool.query('INSERT INTO hero_auction_wallets VALUES($1,49)',[r.players[0].accountId]);const admitted=(await admit(r)).room;assert.equal((await wallet(r)).gold,49);await finish(admitted,1);const zero=fixture();await pool.query('INSERT INTO hero_auction_wallets VALUES($1,0)',[zero.players[0].accountId]);const zeroAdmitted=(await admit(zero)).room;assert.equal((await wallet(zero)).gold,0);await finish(zeroAdmitted,1);const s=(await admit(fixture('hard'))).room;await pool.query('UPDATE hero_auction_wallets SET gold=2147483647 WHERE account_id=$1',[s.players[0].accountId]);await assert.rejects(finish(s),/sınırını/);assert.equal((await wallet(s)).gold,2147483647)});
 await check('server restart refunds only once and forfeit never refunds',async()=>{const r=(await admit(fixture())).room;await finish(r,null,pool,{serverFailure:'server_restart'});await finish(r,null,pool,{serverFailure:'server_restart'});assert.equal((await wallet(r)).gold,500);const s=(await admit(fixture())).room;await finish(s,1,pool,{forfeit:true});assert.equal((await wallet(s)).gold,500)});
 await check('SQL failure rolls back reward and receipt',async()=>{const r=(await admit(fixture())).room;await pool.query("CREATE FUNCTION bot_fixture_fault() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'fixture fault'; END $$; CREATE TRIGGER bot_fixture_fault BEFORE INSERT ON hero_auction_bot_settlements FOR EACH ROW EXECUTE FUNCTION bot_fixture_fault()");await assert.rejects(finish(r),/fixture fault/);assert.equal((await wallet(r)).gold,500);await pool.query('DROP TRIGGER bot_fixture_fault ON hero_auction_bot_settlements');await finish(r);assert.equal((await wallet(r)).gold,625)});
 await check('durable code collision rolls back entry and same-account rematch works',async()=>{const r=(await admit(fixture())).room;await finish(r,1);const other={...fixture(),code:r.code};await assert.rejects(admit(other),/Oda kimliği/);assert.equal(await wallet(other),undefined);const rematch=(await admit({...r,matchNumber:2,phase:'auction',botEntry:undefined,botSettlementReceipt:undefined,matchSettled:false})).room;assert.equal((await wallet(r)).gold,500);await finish(rematch,1)});
 await check('campaign unlock, stars, one-time rewards and transaction replay',async()=>{
  await pool.query('CREATE TABLE hero_auction_diamond_wallets(account_id TEXT PRIMARY KEY REFERENCES hero_auction_wallets(account_id),diamonds INTEGER NOT NULL CHECK(diamonds>=0));');
  await pool.query(await readFile(new URL('../migrations/013-commander-campaign.sql',import.meta.url),'utf8'));
  assert.equal(await verifyCampaignSchema(pool),true);
  const tagged=(room,stage)=>({...room,commanderCampaign:{version:CAMPAIGN_VERSION,stage}});
  const r=fixture('easy'),accountId=r.players[0].accountId;
  await assert.rejects(admit(tagged(r,2)),/önceki sefer/i);
  const first=(await admit(tagged(r,1))).room;
  const sameRequest=first.botEntry.requestId;
  await assert.rejects(admit(tagged(r,2),sameRequest),/başka zorluk veya bölüm/);
  const game=(room,alive,winner=0)=>({room:{...room,phase:'finished',battleSync:{result:{winner,live:true,finished:true,teams:[Array.from({length:5},(_,i)=>({hp:i<alive?10:0}))]}}},winner});
  const attempt=await settleBotMatch({database:pool,...game(first,3)});
  assert.deepEqual(attempt.room.campaignReceipt.newStars,[1,2]);
  assert.deepEqual(attempt.room.campaignReceipt.rewards,{gold:225,magicDust:4,diamonds:0});
  assert.equal((await wallet(first)).gold,825);
  assert.equal((await settleBotMatch({database:pool,...game(first,3)})).replayed,true);
  let progress=await campaignProgress(pool,accountId);
  assert.equal(progress.stages[0].stars,2);assert.ok(progress.stages[1].unlocked);assert.ok(!progress.stages[2].unlocked);
  const replay=(await admit(tagged({...fixture('easy'),players:r.players},1))).room;
  const all=await Promise.all(Array.from({length:6},()=>settleBotMatch({database:pool,...game(replay,5)})));
  assert.equal(all.filter(a=>!a.replayed).length,1);
  assert.deepEqual(all[0].room.campaignReceipt.rewards,{gold:125,magicDust:3,diamonds:0});
  const again=(await admit(tagged({...fixture('easy'),players:r.players},1))).room;
  const none=await settleBotMatch({database:pool,...game(again,5)});
  assert.deepEqual(none.room.campaignReceipt.newStars,[]);
  assert.deepEqual(none.room.campaignReceipt.rewards,{gold:0,magicDust:0,diamonds:0});
  const stage2=(await admit(tagged({...fixture('easy'),players:r.players},2))).room;
  const loss=await settleBotMatch({database:pool,...game(stage2,0,1)});
  assert.equal(loss.room.campaignReceipt.stars,0);
  progress=await campaignProgress(pool,accountId);assert.equal(progress.totalStars,3);assert.ok(!progress.stages[2].unlocked);
  assert.equal(Number((await pool.query('SELECT count(*) AS n FROM hero_auction_campaign_star_grants WHERE account_id=$1',[accountId])).rows[0].n),3);
 });
 await check('campaign boss first clear credits all three currencies once and fresh replay earns normal-only rewards',async()=>{
  // The earlier campaign test installed the additive schema in this disposable database.
  const stages=['easy','easy','easy','medium','medium','medium','medium','hard','hard','hard'];
  const pilot=fixture('easy'),accountId=pilot.players[0].accountId;
  const next=stage=>admit({...fixture(stages[stage-1]),players:pilot.players,commanderCampaign:{version:CAMPAIGN_VERSION,stage}});
  const win=(room,alive)=>({room:{...room,phase:'finished',battleSync:{result:{winner:0,live:true,finished:true,teams:[Array.from({length:5},(_,i)=>({hp:i<alive?10:0}))]}}},winner:0});
  const balances=async()=>{const row=(await pool.query('SELECT w.gold,m.magic_dust,d.diamonds FROM hero_auction_wallets w JOIN hero_auction_magic_dust_wallets m USING(account_id) JOIN hero_auction_diamond_wallets d USING(account_id) WHERE account_id=$1',[accountId])).rows[0];return {gold:Number(row.gold),magicDust:Number(row.magic_dust),diamonds:Number(row.diamonds)};};
  const diff=(before,after)=>Object.fromEntries(Object.keys(before).map(key=>[key,after[key]-before[key]]));
  await assert.rejects(next(10),/önceki sefer/i);
  for(let stage=1;stage<10;stage++){
   const room=(await next(stage)).room;
   const result=await settleBotMatch({database:pool,...win(room,1)});
   assert.equal(result.room.campaignReceipt.stage,stage);
   assert.deepEqual(result.room.campaignReceipt.newStars,[1]);
  }
  const progress=await campaignProgress(pool,accountId);
  assert.ok(progress.stages[9].unlocked);assert.equal(progress.stages[9].stars,0);
  const before=await balances(),boss=(await next(10)).room;
  assert.deepEqual(await balances(),before,'campaign entry does not debit balances');
  // Simulate a lost commit response: all currencies and receipt must be atomic.
  await assert.rejects(settleBotMatch({database:lostCommit(),...win(boss,5)}),e=>e.uncertain);
  const credited=await balances();
  assert.deepEqual(diff(before,credited),{gold:1275,magicDust:35,diamonds:10});
  const receipt=await settleBotMatch({database:pool,...win(boss,5)});
  assert.equal(receipt.replayed,true);assert.deepEqual(receipt.room.campaignReceipt.newStars,[1,2,3]);
  assert.deepEqual(receipt.room.campaignReceipt.rewards,{gold:1100,magicDust:30,diamonds:10});
  assert.deepEqual(receipt.receipt.rewards,{gold:175,magicDust:5,diamonds:0});
  assert.equal((await campaignProgress(pool,accountId)).stages[9].stars,3);
  assert.deepEqual(await balances(),credited,'same-match replay cannot credit again');
  const newBoss=(await next(10)).room;
  const repeats=await Promise.all(Array.from({length:8},()=>settleBotMatch({database:pool,...win(newBoss,5)})));
  assert.equal(repeats.filter(x=>!x.replayed).length,1);
  assert.deepEqual(repeats[0].room.campaignReceipt.rewards,{gold:0,magicDust:0,diamonds:0});
  assert.deepEqual(repeats[0].room.campaignReceipt.newStars,[]);
  assert.deepEqual(diff(credited,await balances()),{gold:175,magicDust:5,diamonds:0});
  assert.equal(Number((await pool.query('SELECT count(*) AS n FROM hero_auction_campaign_star_grants WHERE account_id=$1 AND stage=10',[accountId])).rows[0].n),3);
 });
 console.log(`PASS ${passed} PostgreSQL integration groups; synthetic fixture database only.`);
}finally{await pool.end()}
