import {CAMPAIGN_VERSION,getCampaignStage,campaignRoomStage,verifyCampaignSchema,campaignProgress} from './commander-campaign.js';
import {createGoogleAdsReporter} from './google-ads-report.js';
import {createCampaignPolicy,preflightCampaignMeasurement,attributeCampaign,recordCampaignIntro,readCampaignFunnel,cleanupCampaignMeasurement} from './campaign-measurement.js';
import {resolveAccountRoom} from './room-recovery.js';
import {createRoomPresence} from './room-presence.js';
import {initializeRoomActivity,recordRoomAction,roomIdleDue,isArenaRoom,ROOM_IDLE_MS} from './room-inactivity.js';
import {cancelIdleNonBotRoom,idleNonBotClosure,persistRoomDisconnectForfeit,disconnectForfeitIntent} from './room-idle-cancellation.js';
import {BOT_ECONOMY,verifyBotEconomySchema,admitBotMatch,settleBotMatch,recoverBotMatches,findBotAdmission,cancelIdleBotMatch,verifyBotIdleCancellationSchema} from './bot-economy.js';
import {createNativeCors} from './native-cors.js';
import {preflightPlayerLocations} from './player-location.js';
import {createManagedLocationResolver} from './player-geoip-database.js';
import {readAdminSessionReport} from './admin-player-reports.js';
import {listAdminMatches,readAdminMatch,matchIdentity} from './admin-match-records.js';
import {arenaDecorativeCacheControl} from './arena-decorative-assets.js';
import {auctionAdmissions,publicAuctionCommander,setAuctionCommanderIdentity,hydrateAuctionCommanders as hydrateAuctionIdentity,refreshAuctionCommanders as refreshAuctionIdentity} from './auction-commander-identity.js';
import {assertCancellableRoom,cancellationMatchId,cancellationIdentity,cancellationDigest,cancellationCandidate,publicCancellationCandidate,normalizeCancellationSelections,cancellationReceiptKey,cancelPaidMatches} from './paid-match-cancellation.js';
import {createPaidEntryMaintenance,isUnsettledPaidRoom} from './paid-entry-maintenance.js';
import {isOwnerAdmin,createAdminWalletCreditPolicy,adminWalletCreditView,creditAdminWallet,readAdminWalletCreditReceipt,readAdminWalletCredits,adminWalletCreditStorageReady,readAdminWalletBalances} from './admin-wallet-credits.js';
import {createPlayerAnalyticsPolicy,preflightPlayerAnalytics,recordPlayerSession,readPlayerAnalytics,readDailySessionSummary,cleanupPlayerAnalytics} from './player-sessions.js';
import {createMagicDustPolicy,readMagicDustBalance} from './magic-dust.js';
import {createVictoryChestPolicy,eligibleVictory,victoryMatchId,persistVictoryChestIntent,creditVictoryChest,readVictoryChestRecovery,victoryChestView} from './victory-chests.js';
import {createDiamondPolicy,commanderProgression,readDiamondBalance,upgradeCommanderWithDiamonds} from './paid-diamonds.js';
import {createDiamondExchangePolicy,diamondExchangeView,exchangeDiamondsForGold} from './paid-diamond-exchange.js';
import {createDiamondSignupPolicy,registerDiamondMember} from './diamond-signup-bonus.js';
import {createLoginRewardPolicy,readLoginRewardStatus,claimLoginReward} from './login-rewards.js';
import {buildDefaultFormation,validateFormation} from './public/preparation-formation.js';
import {COMMANDER_CHANGE_COST} from './public/commander-economy.js';
import {requireModerationForInteraction} from './moderation-availability.js';
import {createModerationService,assertModeratedText} from './moderation-service.js';
import {chooseBotNormalStyle,chooseBotBid,chooseBotFormation,chooseBotCommander,chooseBotCast,createBotCommanderProfile} from './bot-strategy.js';
import {selectAuctionCards,rarityForPower} from './auction-card-pool.js';
import {auctionRevealSnapshot,recordTailAward} from './auction-reveal-events.js';
import {crazyGamesSource} from './crazygames-build.js';
import {verifyCrazyGamesToken} from './crazygames-auth.js';
import http from 'node:http';
import {createFriendsService} from './friends-service.js';
import {createRoomInvites} from './room-invites.js';
import {awardUnbidCard} from './auction-passes.js';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {gzipSync} from 'node:zlib';
import {fileURLToPath} from 'node:url';
import pg from 'pg';
import {serveStaticAsset} from './static-assets.js';
import {simulateRosterBattle,battleRoster} from './battle-roster.js';
import {createCommanderProfile,validateCommanderProfile,resolveCommander,previewCommanderUpgrade,commanderLevelCap,commanderUpgradeCost,COMMANDER_STATS} from './arena-commanders.js';
import {auctionRoomToBattleState,prepareBattleTeams} from './battle-match.js';
import {createRoomCommanderSession,submitRoomCommanderTurn,viewRoomCommanderSession} from './commander-room-bridge.js';
import {createLiveCommanderAbilities,viewLiveCommanderAbilities} from './commander-live-abilities.js';
import {deriveLiveArenaRoomBinding,verifyLiveArenaRoomBinding} from './commander-live-room-binding.js';
import {createLiveArenaLifecycle} from './commander-live-arena-lifecycle.js';
import {prepareLiveArenaTeams} from './commander-live-team-preparation.js';
import {commanderSelectionPreview} from './commander-selection-preview.js';
import {commanderSelectionClient,preserveCommanderSelectionCapability} from './commander-client-capability.js';
import {createLiveCommanderCombat} from './commander-live-combat.js';
import {isLiveCommanderApiAvailable} from './commander-live-api-access.js';
import {createArenaEmotesService,arenaEmoteMatchKey,arenaEmotePlatformAllowed,validateArenaEmoteInput} from './arena-emotes-service.js';
import {settleLiveBattle} from './live-battle-settlement.js';
import {battleRoundKey,recordSeriesBattle,submitSeriesChoice,seriesChoicesDue,applySeriesChoices,carriedFormation,seriesView} from './series-match.js';
import {planSeriesRewards,creditSeriesCurrency,seriesRewardView,SERIES_CURRENCY_TABLE} from './series-rewards.js';
import {normalizeSeriesLength} from './public/series-rules.js';
import {orientBattleSummary} from './public/battle-summary-data.js';
import {createArena3dDemo} from './arena-3d-demo.js';
import {startRoomArenaTheme,roomArenaPresentation} from './arena-theme.js';
const root=path.dirname(fileURLToPath(import.meta.url));
const PORT=Number(process.env.PORT||3000);
const nativeCors=createNativeCors(process.env.NATIVE_ALLOWED_ORIGINS||'');
const paidEntryMaintenance=createPaidEntryMaintenance({bootPaused:process.env.HERO_PAID_ENTRY_PAUSED==='1',canResume:()=>cancellationReservations.size===0&&idleRoomJobs.size===0});
// Explicit opt-in only. Schema is a separate, unapplied migration; no payment handler.
const commanderCampaignEnabled=process.env.COMMANDER_CAMPAIGN_ENABLED==='1';
const diamondPolicy=createDiamondPolicy(process.env);
const magicDustPolicy=createMagicDustPolicy(process.env);
const victoryChestPolicy=createVictoryChestPolicy(process.env);
let victoryChestStorageReady=false;
const pendingVictoryChests=new Map();
const victoryChestFlights=new Set();
let victoryChestCreditHealthy=true;
const diamondExchangePolicy=createDiamondExchangePolicy(process.env);
const diamondSignupPolicy=createDiamondSignupPolicy(process.env);
const loginRewardPolicy=createLoginRewardPolicy(process.env);
const adminWalletCreditPolicy=createAdminWalletCreditPolicy(process.env);
const playerAnalyticsPolicy=createPlayerAnalyticsPolicy(process.env);
let playerAnalyticsStorageReady=false;
const campaignPolicy=createCampaignPolicy(process.env);
let campaignStorageReady=false;
const playerLocationResolver=await createManagedLocationResolver(process.env);
let playerLocationsStorageReady=false;
console.info('Login reward policy:',JSON.stringify({enabled:loginRewardPolicy.enabled,timezone:'Europe/Istanbul',day7Diamonds:5}));
// Non-secret release evidence: never log environment values, credentials or wallets.
console.info('Commander economy policy:',JSON.stringify({diamondsEnabled:diamondPolicy.enabled,signupBonusEnabled:diamondSignupPolicy.enabled,exchangeEnabled:diamondExchangePolicy.enabled,purchaseAvailable:false,magicDustEnabled:magicDustPolicy.enabled,victoryChestsEnabled:victoryChestPolicy.enabled}));
const GOOGLE_CLIENT_ID=process.env.GOOGLE_CLIENT_ID||'742640702245-3e3t9m7t29fbqlkubpcqtso63l8v8bv6.apps.googleusercontent.com';
const ADMIN_GOOGLE_EMAIL=String(process.env.ADMIN_GOOGLE_EMAIL||'').trim().toLowerCase();
const authSecret=process.env.AUTH_SIGNING_SECRET?Buffer.from(process.env.AUTH_SIGNING_SECRET,'hex'):crypto.randomBytes(32);
function signLogin(user){const data=Buffer.from(JSON.stringify({sub:user.sub,name:user.name,email:user.email||null,provider:user.provider||null,expires:Date.now()+86400000})).toString('base64url');const sig=crypto.createHmac('sha256',authSecret).update(data).digest('base64url');return data+'.'+sig}
// Legacy HMAC-signed sessions had no provider field: only verified Google ever
// supplied email on an unprefixed subject. Normalize here, never from POST data.
function readLogin(value){try{const [data,sig]=String(value||'').split('.');if(!data||!sig)return null;const expected=crypto.createHmac('sha256',authSecret).update(data).digest();const received=Buffer.from(sig,'base64url');if(expected.length!==received.length||!crypto.timingSafeEqual(expected,received))return null;const user=JSON.parse(Buffer.from(data,'base64url').toString());if(user.provider===undefined&&typeof user.email==='string'&&user.email.length&&typeof user.sub==='string'&&!user.sub.includes(':'))user.provider='google';return user.expires>Date.now()?user:null}catch{return null}}
function chosenName(body,fallback){return readLogin(body.authToken)?.name||String(body.name||fallback).trim().slice(0,24)}
const rooms=new Map();
async function refreshAuctionCommanders(room){
 await refreshAuctionIdentity(room,{database,databaseReady,profiles:previewCommanderProfiles});
 markRoom(room);
}

async function hydrateAuctionCommanders(room){
 if(!room.players.some(player=>player&&player.commander===undefined))return;
 await hydrateAuctionIdentity(room,{database,databaseReady,profiles:previewCommanderProfiles});
 markRoom(room);
}
function updateAuctionCommandersForAccount(accountId,profile){
 for(const room of rooms.values()){
  if(idleRoomJobs.has(room.code)||room.idleClosed)continue;
  let changed=false;
  for(const player of room.players){if(player?.accountId===accountId){setAuctionCommanderIdentity(player,profile);changed=true}}
  if(changed)publish(room);
 }
}
// Experimental commander turn endpoint; disabled unless explicitly enabled in a test environment.
const commanderTurnSessions=new Map();
const liveCommanderAbilitySessions=new Map();
const commanderTurnApiEnabled=process.env.EXPERIMENTAL_COMMANDER_TURNS==='1';
const liveArenaLifecycle=createLiveArenaLifecycle({ultimateTargetWindows:true,readablePacing:true,intervalMs:900,onError:(e,key)=>{console.error('Live arena stopped:',key,e.message);const room=rooms.get(key.split(':')[0]);if(room?.botEntry&&room.code+':'+battleRoundKey(room)===key)queueBotSettlement(room,null,'server_failure');},onFinish:(snapshot,key)=>{
 const room=rooms.get(key.split(':')[0]);
 if(settleLiveBattle(room,key,snapshot,finishSeriesBattle))publish(room);
}});
const liveArenaMatchKeys=new Map();
const arenaEmotes=createArenaEmotesService({onEvent:room=>{
 // Reuse auction SSE without publish(): reactions do not change revision,
 // auction timing, room activity, presence, persistence or combat state.
 if(room.phase==='auction')for(const client of listeners.get(room.code)||[]){if(client.roomCreated!==room.created||client.token!==room.players[client.seat]?.token||client.accountId!==room.players[client.seat]?.accountId)continue;try{client.res.write(`event: arena-emotes\ndata: ${JSON.stringify(arenaEmoteRoomSnapshot(room,client.seat))}\n\n`)}catch{}}
}});
function arenaEmoteContext(room,token,req={headers:{}}){
 const activeMatchKey=room&&liveArenaMatchKeys.get(room.code);
 return {room,token,activeMatchKey,liveRunning:liveArenaLifecycle.status(activeMatchKey)?.running===true,
  moderationReady:moderationReady&&(!database||databaseReady),blocked:moderation.blocked(room?.players?.[0]?.accountId,room?.players?.[1]?.accountId),platformAllowed:arenaEmotePlatformAllowed(room,req.headers)};
}
function arenaEmoteRoomSnapshot(room,seat){
 if(seat<0||!room.players[seat])return {matchKey:arenaEmoteMatchKey(room),serverTime:Date.now(),enabled:false,cooldownMs:0,events:[]};
 return arenaEmotes.snapshot(arenaEmoteContext(room,room.players[seat].token));
}
// Match-scoped training opponents: no account progression or extra auction heroes.
const lastBotCommanders=new Map();
function assignBotCommander(room){
 const accountId=room.players[0]?.accountId;
 const previous=room.botCommander?.commanderId||lastBotCommanders.get(accountId);
 room.botCommander=chooseBotCommander(previous,Math.random,room.difficulty);
 // Concurrent training rooms must not make a rematch repeat its own commander either.
 if(room.botCommander.commanderId===lastBotCommanders.get(accountId))room.botCommander=createBotCommanderProfile(COMMANDER_STATS.find(id=>id!==previous&&id!==lastBotCommanders.get(accountId)),room.difficulty);
 if(!room.botEntry&&room.botEconomyVersion!==BOT_ECONOMY.version){const legacyLevel={easy:5,medium:10,hard:15}[room.difficulty]||10;for(const stat of COMMANDER_STATS)room.botCommander.levels[stat]=legacyLevel;}
 const campaign=campaignRoomStage(room);
 if(campaign){room.botCommander=createBotCommanderProfile(campaign.commander,campaign.difficulty);for(const stat of COMMANDER_STATS)room.botCommander.levels[stat]=Math.min(campaign.level,commanderLevelCap(campaign.commander,stat));}
 if(accountId){lastBotCommanders.delete(accountId);lastBotCommanders.set(accountId,room.botCommander.commanderId);}
 while(lastBotCommanders.size>2000)lastBotCommanders.delete(lastBotCommanders.keys().next().value);
 room.players[1].commander=publicAuctionCommander(room.botCommander);
 room.botBattle=null;
}
function tickBotBattle(room){
 const key=liveArenaMatchKeys.get(room.code),state=room.botBattle;
 if(room.mode!=='bot'||!key||!state||room.matchSettled)return;
 const now=Date.now(),token=room.players[1].token;
 try{
  // The bot sees exactly its authenticated snapshot, including only its own energy.
  const snapshot=liveArenaLifecycle.snapshot({matchKey:key,token,now});
  const combatNow=Number.isFinite(snapshot.combatTime)?snapshot.combatTime:now;
  const action=chooseBotCast(snapshot,room.botCommander.commanderId,room.difficulty||'medium',{now:combatNow,lastCastAt:state.lastCastAt,startedAt:state.startedAt,side:1,campaignStage:room.commanderCampaign?.stage});
  if(!action)return;
  liveArenaLifecycle.cast({matchKey:key,token,...action,requestId:'bot-cast-'+(++state.sequence),trustedAutoTarget:true,now});
  state.lastCastAt=combatNow;
 }catch(e){console.error('Bot commander action:',key,e.message)}
}
// Standalone preview only: temporary, non-persistent guest credits without a database.
const previewGuestWallets=new Map();
const previewCommanderProfiles=new Map();
const previewGuestMode=process.env.COMMANDER_TEST_GUEST_MODE==='1';
const artCache=new Map();
const threeAssetCache=new Map();
let arena3dDemo=null;

const roomPresence=createRoomPresence(),presenceEpoch=crypto.randomUUID();
const idleRoomJobs=new Map(),roomRequestFlights=new Map(),roomPresenceSignatures=new WeakMap();
let botIdleSchemaReady=false,idleLifecycleReady=false;
const listeners=new Map();
const waiting=new Map();
const onlineVisitors=new Map();
const database=process.env.DATABASE_URL?new pg.Pool({connectionString:process.env.DATABASE_URL,max:3,connectionTimeoutMillis:5000}):null;
// Rewarded advertising remains disabled until an approved, verifiable provider is integrated.
const REWARDED_AD_DAILY_LIMIT=5;
const REWARDED_AD_GOLD=100;
const MATCH_WIN_GOLD=120;
const rewardedAdsEnabled=false;
const dirtyRooms=new Set();
const pendingGold=new Map();
const matchRecords=new Map();
const roomInvites=createRoomInvites();
const activeSeats=new Map();
const roomFlushes=new Map();
const cancellationPlans=new Map();
const cancellationReservations=new Map();
const battlePreparationFlights=new Map();
const friends=createFriendsService({persist:()=>saveSocial(true),profile:id=>profileOf(id),canInteract:(a,b)=>moderationReady&&!moderation.blocked(a,b)});
let socialSaveQueue=Promise.resolve();
let socialSaveNeedsConfirmation=false;
const ratings=new Map();
const rankedTier=n=>n>=1800?'Efsane':n>=1500?'Elmas':n>=1250?'Altın':n>=1050?'Gümüş':'Bronz';
const profileOf=id=>{const p=ratings.get(id)||{rating:1000,wins:0,losses:0,draws:0,name:'Oyuncu'};return {...p,tier:rankedTier(p.rating),matches:p.wins+p.losses+p.draws};};
async function saveSocial(strict=false){
 if(!database)return;
 // Track from enqueue, not only after the friendship queue starts executing.
 // A failed write remains a drain blocker until a complete snapshot succeeds.
 const finishSocialWrite=paidEntryMaintenance.track('socialWrites');
 socialSaveNeedsConfirmation=true;
 try{
  if(!strict)return await friends.afterMutations(()=>saveSocial(true)).catch(e=>{socialSaveNeedsConfirmation=true;console.error('Social persistence:',e.message)});
  if(!databaseReady)error('Arkadaş sistemi geçici olarak kullanılamıyor.',503);
  const run=socialSaveQueue.then(()=>database.query('INSERT INTO hero_auction_social(id,state) VALUES($1,$2) ON CONFLICT(id) DO UPDATE SET state=$2',['global',JSON.stringify({ratings:[...ratings],matches:[...matchRecords],friendships:friends.snapshot(),roomInvites:roomInvites.snapshot(),activeSeats:[...activeSeats]})])).then(()=>{socialSaveNeedsConfirmation=false});
  socialSaveQueue=run.catch(()=>{});
  try{await run}catch(e){console.error('Social persistence:',e.message);error('Arkadaş değişikliği kaydedilemedi. Tekrar dene.',503)}
 }catch(e){socialSaveNeedsConfirmation=true;throw e}
 finally{finishSocialWrite()}
}

function recordMatch(r,scores){const id=r.code+':'+(r.matchNumber||1)+':'+r.created;if(matchRecords.has(id))return;const winner=scores[0]===scores[1]?-1:scores[0]>scores[1]?0:1;const participants=r.players.map((p,i)=>({id:p.accountId||null,name:p.name,score:scores[i]}));const before=r.players.map(p=>p.accountId?profileOf(p.accountId):null);const ranked=r.mode!=='bot'&&before.every(Boolean);const deltas=ranked?before.map((p,i)=>{const opponent=before[1-i];const expected=1/(1+Math.pow(10,(opponent.rating-p.rating)/400));const actual=winner<0?0.5:winner===i?1:0;return Math.round(32*(actual-expected))}):[0,0];r.rankChange=ranked?deltas:[0,0];r.rankBefore=before.map(p=>p?.rating??null);matchRecords.set(id,{id,at:Date.now(),mode:r.mode,universe:r.universe,participants,winner,rankChange:r.rankChange});for(let i=0;i<2;i++){const p=r.players[i];if(!p.accountId)continue;const prev=before[i];const next={...prev,name:p.name,wins:prev.wins+(winner===i?1:0),losses:prev.losses+(winner>=0&&winner!==i?1:0),draws:prev.draws+(winner<0?1:0)};if(ranked)next.rating=Math.max(0,prev.rating+deltas[i]);ratings.set(p.accountId,next)}while(matchRecords.size>2000)matchRecords.delete(matchRecords.keys().next().value);void saveSocial()}

let moderationReady=!database;
const moderation=createModerationService({
 resolvePlayer:id=>friends.accountFor(id),publicPlayer:id=>friends.publicPlayer(id),
 isAdmin:user=>Boolean(user&&ADMIN_GOOGLE_EMAIL&&user.email===ADMIN_GOOGLE_EMAIL&&!user.sub.startsWith('guest:')),
 persist:async state=>{if(database){if(!databaseReady||!moderationReady)error('Denetim sistemi kullanılamıyor.',503);try{await database.query({text:'INSERT INTO hero_auction_moderation(id,state) VALUES($1,$2) ON CONFLICT(id) DO UPDATE SET state=$2',values:['global',JSON.stringify(state)],query_timeout:5000})}catch(e){moderationReady=false;console.error('Moderation persistence unresolved; peer interactions paused until reload.');throw e}}},
 evidence:(actor,target,context)=>{
  const r=rooms.get(String(context.code||''));
  if(r&&r.players.some(p=>p?.accountId===actor&&p.token===context.token)&&r.players.some(p=>p?.accountId===target))return{kind:'room',code:r.code,created:r.created,matchId:matchIdentity(r),names:r.players.map(p=>p?.name||''),chat:(r.chat||[]).slice(-20).map(({seat,name,message,time})=>({seat,name,message,time}))};
  const state=friends.state(actor),playerId=friends.playerId(target);
  if([...state.friends,...state.incoming,...state.outgoing].some(p=>p.playerId===playerId))return{kind:'friend',playerId,name:friends.publicPlayer(target)?.name};
  return null;
 }
});
async function moderationApi(url,b){
 const user=readLogin(b.authToken);if(!user)error('Giriş gerekli.',401);
 if(!moderationReady||database&&!databaseReady)error('Denetim sistemi kullanılamıyor.',503);
 if(url==='/api/moderation/state')return moderation.state(user.sub);
 if(url==='/api/moderation/block')return friends.afterMutations(async()=>{const result=await moderation.block(user.sub,b.playerId);for(const r of rooms.values())if(r.players.some(p=>p?.accountId===user.sub))publish(r);return result});
 if(url==='/api/moderation/unblock')return moderation.unblock(user.sub,b.playerId);
 if(url==='/api/moderation/report')return moderation.report(user.sub,b);
 error('Bilinmeyen denetim işlemi.',404);
}

async function initializeModeration(){
 if(!database)return;
 try{
  await database.query({text:'CREATE TABLE IF NOT EXISTS hero_auction_moderation(id TEXT PRIMARY KEY,state JSONB NOT NULL)',query_timeout:5000});
  const found=await database.query({text:'SELECT state FROM hero_auction_moderation WHERE id=$1',values:['global'],query_timeout:5000});
  if(found.rows[0])moderation.restore(found.rows[0].state);
  moderationReady=true;console.log('Moderation storage ready');
 }catch(e){moderationReady=false;console.error('Moderation storage unavailable:',e.message)}
}

let databaseReady=false;
function markRoom(r){if(database&&r)dirtyRooms.add(r.code)}
async function initializeDatabase(){if(!database)return;try{await database.query('CREATE TABLE IF NOT EXISTS hero_auction_rooms (code VARCHAR(3) PRIMARY KEY, state JSONB NOT NULL, updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW())');await database.query('CREATE TABLE IF NOT EXISTS hero_auction_wallets (account_id TEXT PRIMARY KEY, gold INTEGER NOT NULL DEFAULT 500 CHECK(gold>=0))');await database.query('CREATE TABLE IF NOT EXISTS hero_auction_user_profiles(account_id TEXT PRIMARY KEY,display_name TEXT NOT NULL,updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW())');await database.query('CREATE TABLE IF NOT EXISTS hero_auction_admin_accounts (account_id TEXT PRIMARY KEY, banned BOOLEAN NOT NULL DEFAULT false)');await database.query('CREATE TABLE IF NOT EXISTS hero_auction_admin_audit (id BIGSERIAL PRIMARY KEY, account_id TEXT NOT NULL, actor_id TEXT NOT NULL, action TEXT NOT NULL, old_gold INTEGER, new_gold INTEGER, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW())');await database.query('CREATE TABLE IF NOT EXISTS hero_auction_commanders (account_id TEXT PRIMARY KEY, profile JSONB NOT NULL, updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW())');await database.query('CREATE TABLE IF NOT EXISTS hero_auction_invite_joins (invite_id TEXT PRIMARY KEY, state JSONB NOT NULL)');await database.query('CREATE TABLE IF NOT EXISTS hero_auction_social (id TEXT PRIMARY KEY, state JSONB NOT NULL)');const social=await database.query('SELECT state FROM hero_auction_social WHERE id=$1',['global']);if(social.rows[0]){const state=social.rows[0].state;for(const [k,v] of state.ratings||[])ratings.set(k,v);for(const [k,v] of state.matches||[])matchRecords.set(k,v);roomInvites.restore(state.roomInvites);for(const [id,seat] of state.activeSeats||[])activeSeats.set(id,seat);if(state.friendships)friends.restore(state.friendships);else friends.migrate(state.friends||[],ratings)}await database.query('CREATE TABLE IF NOT EXISTS hero_auction_gold_awards (award_id TEXT PRIMARY KEY, account_id TEXT NOT NULL, amount INTEGER NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW())');await database.query('CREATE TABLE IF NOT EXISTS hero_auction_rewarded_claims (provider_event_id TEXT PRIMARY KEY, account_id TEXT NOT NULL, reward_day DATE NOT NULL, amount INTEGER NOT NULL CHECK(amount=100), created_at TIMESTAMPTZ NOT NULL DEFAULT NOW())');await database.query('CREATE INDEX IF NOT EXISTS hero_auction_rewarded_claims_account_day ON hero_auction_rewarded_claims(account_id,reward_day)');const result=await database.query('SELECT code,state FROM hero_auction_rooms');for(const row of result.rows){const r=row.state;if(r&&r.code===row.code&&r.players&&r.cards){initializeIdleRoom(r);rooms.set(row.code,r);if(r.phase==='finished'&&r.goldAward)queueGoldAward(r);if(r.phase==='finished'&&r.goldRefunds)for(const a of r.goldRefunds)pendingGold.set(a.id,a);if(r.seriesRewards)queueSeriesRewards(r);if(r.phase==='matching'&&!r.players[1])waiting.set(row.code,{code:row.code,universe:r.universe,created:r.created})}}const legacySeats=new Map();for(const r of [...rooms.values()].sort((a,b)=>b.created-a.created))r.players.forEach((p,seat)=>{if(p?.accountId&&!activeSeats.has(p.accountId)){const all=legacySeats.get(p.accountId)||[];all.push({code:r.code,created:r.created,matchNumber:r.matchNumber||1,seat,unsettled:r.phase==='auction'||(r.phase==='finished'&&!r.matchSettled)});legacySeats.set(p.accountId,all)}});for(const [id,all] of legacySeats)activeSeats.set(id,all.filter(p=>p.unsettled).length>1?{ambiguous:true}:all.find(p=>p.unsettled)||all[0]);for(const [id,pointer] of activeSeats){const newer=[...rooms.values()].some(r=>r.players.some(p=>p?.accountId===id)&&(r.phase==='auction'||(r.phase==='finished'&&!r.matchSettled))&&(r.created>(pointer?.created??pointer?.at??0)||(r.code===pointer?.code&&r.created===pointer?.created&&(r.matchNumber||1)!==pointer?.matchNumber)));if(newer)activeSeats.set(id,{ambiguous:true})}friends.seed([...ratings].map(([id,p])=>[id,p.name]));friends.seed([...rooms.values()].flatMap(r=>r.players.filter(p=>p?.accountId).map(p=>[p.accountId,p.name])));databaseReady=true;await initializeModeration();await saveSocial(true);console.log('PostgreSQL connected; restored',rooms.size,'rooms')}catch(e){databaseReady=false;console.error('PostgreSQL initialization failed:',e.message)}}
async function flushRooms(){
 if(flushRooms.running||!database||!databaseReady||!dirtyRooms.size)return;
 flushRooms.running=true;
 // Count the entire batch, including writes queued behind another room and
 // deletes. Per-code promises alone can hide queued or overlapping work.
 const finishRoomBatch=paidEntryMaintenance.track('roomBatches');
 const codes=[...dirtyRooms];
 try{for(const code of codes){
  if(roomFlushes.has(code)){dirtyRooms.add(code);continue;}
  const r=rooms.get(code);if(r?.inviteJoining||r&&auctionAdmissions.has(r)||r&&isCancellationReserved(r)||r&&idleRoomJobs.has(r.code)){dirtyRooms.add(code);continue}
  dirtyRooms.delete(code);
  try{
   if(r){
    const write=database.query('INSERT INTO hero_auction_rooms(code,state,updated_at) VALUES($1,$2,NOW()) ON CONFLICT(code) DO UPDATE SET state=EXCLUDED.state,updated_at=NOW()',[code,JSON.stringify(r)]);
    roomFlushes.set(code,write);try{await write}finally{if(roomFlushes.get(code)===write)roomFlushes.delete(code)}
   }else{const write=database.query('DELETE FROM hero_auction_rooms WHERE code=$1',[code]);roomFlushes.set(code,write);try{await write}finally{if(roomFlushes.get(code)===write)roomFlushes.delete(code)}}
  }catch(e){dirtyRooms.add(code);console.error('Room persistence error:',e.message)}
 }}finally{flushRooms.running=false;finishRoomBatch()}
}


function queueGoldAward(r){const a=r.goldAward;if(a&&a.accountId&&a.id)pendingGold.set(a.id,a)}
async function goldBalance(accountId){if(previewGuestMode&&!databaseReady){if(!previewGuestWallets.has(accountId))previewGuestWallets.set(accountId,500);return previewGuestWallets.get(accountId)}if(!database||!databaseReady)error('Altın sistemi geçici olarak kullanılamıyor.',503);await database.query('INSERT INTO hero_auction_wallets(account_id,gold) VALUES($1,500) ON CONFLICT DO NOTHING',[accountId]);const result=await database.query('SELECT gold FROM hero_auction_wallets WHERE account_id=$1',[accountId]);return Number(result.rows[0]?.gold||0)}
async function initializePaidEntryMaintenance(){
 try{await paidEntryMaintenance.initialize(database&&databaseReady?database:null,{volatile:!database&&previewGuestMode});}
 catch(error){console.error('Paid-entry maintenance state unavailable:',error.message);}
}
async function paidEntryDrainStatus(){
 let healthy=false;
 if(database&&databaseReady){try{await database.query({text:'SELECT 1',query_timeout:3000});healthy=true}catch{}}
 const paid=room=>(room?.mode!=='bot'||!!room?.botEntry)&&room?.entryPaid===true;
 return paidEntryMaintenance.status({
  activePaidMatches:[...rooms.values()].filter(isUnsettledPaidRoom).length,
  pendingMatchCancellations:cancellationReservations.size+idleRoomJobs.size,pendingGold:pendingGold.size,unconfirmedSocialWrites:socialSaveNeedsConfirmation?1:0,
  dirtyPaidRooms:[...dirtyRooms].filter(code=>!rooms.has(code)||paid(rooms.get(code))).length,
  paidRoomWritesInFlight:[...roomFlushes.keys()].filter(code=>paid(rooms.get(code))).length,
  uncertainInvitations:[...rooms.values()].filter(room=>room.inviteUncertain).length,
  pendingVictoryChests:pendingVictoryChests.size+botSettlementJobs.size+botAdmissionUncertain.size,victoryChestWritesInFlight:victoryChestFlights.size+botSettlementFlights.size
 },healthy);
}
function roomPresenceSignature(room){
 const p=roomPresence.snapshot(room,{liveArena:liveArenaMatchKeys.has(room.code)});
 return JSON.stringify({seats:p.seats,candidate:p.candidate,deadline:p.deadline,arenaExempt:p.arenaExempt});
}
function publishPresenceTransition(room){
 const signature=roomPresenceSignature(room),previous=roomPresenceSignatures.get(room);
 roomPresenceSignatures.set(room,signature);
 if(previous!==undefined&&previous!==signature&&!idleRoomJobs.has(room.code)&&!room.idleClosed)publish(room);
}
function requireRoomOpen(room){
 if(room.idleClosed)throw Object.assign(Error('Oda 100 saniye hareketsiz kaldığı için kapatıldı.'),{status:410,idleClosed:room.idleClosed});
 if(idleRoomJobs.has(room.code))error('Odanın kapanış sonucu doğrulanıyor.',503);
}
function initializeIdleRoom(room){
 let changed=initializeRoomActivity(room);
 if(typeof room.auctionStarted!=='boolean'){room.auctionStarted=['auction','finished'].includes(room.phase)||!!room.botEntry;changed=true;}
 roomPresence.initialize(room);
 if(!roomPresenceSignatures.has(room))roomPresenceSignatures.set(room,roomPresenceSignature(room));
 if(changed)markRoom(room);
}
async function initializeIdleRooms(){
 for(const room of rooms.values()){
  initializeIdleRoom(room);
  if(room.pendingDisconnectForfeit&&!room.disconnectForfeit&&!room.idleClosed){
   const pending=room.pendingDisconnectForfeit;
   const snapshot=structuredClone(room),job={room,snapshot,now:pending.at,decision:pending.decision,snapshotDigest:cancellationDigest(snapshot),decisionDigest:cancellationDigest(pending.decision),prepared:true,running:false,uncertain:false};
   idleRoomJobs.set(room.code,job);
   try{
    if(pending.version!==1||pending.matchId!==cancellationMatchId(room))error('Bekleyen bağlantı sonucu kimliği doğrulanamadı.',409);
    disconnectForfeitIntent(snapshot,pending.decision,pending.at);
    await runIdleRoomJob(job);
   }catch(e){job.blocked=true;console.error('Pending disconnect decision requires review:',e.message);}
   continue;
  }
  if(room.disconnectForfeit&&!room.matchSettled&&!room.idleClosed){settleFinishedMatch(room,room.disconnectForfeit.winner);room.battleSettlementPending=false;markRoom(room);}
 }
 if(database&&databaseReady)try{await verifyBotIdleCancellationSchema(database);botIdleSchemaReady=true;}catch(e){console.error('Bot idle cancellation unavailable:',e.message);}
 idleLifecycleReady=true;
}
function idleRoomBusy(room){
 const id=cancellationMatchId(room);
 return auctionAdmissions.has(room)||isCancellationReserved(room)||roomRequestFlights.has(room)||battlePreparationFlights.has(id)||room.inviteJoining||room.inviteUncertain||room.joinPending||room.rematchPending||room.botSettlementPending||room.victoryChestPending||pendingVictoryChests.has(id)||victoryChestFlights.has(id)||botSettlementFlights.has(id)||botSettlementJobs.has(id)||room.goldAward||room.goldRefunds?.length;
}
function presenceDecision(room,at){
 const view=roomPresence.snapshot(room,{at,liveArena:liveArenaMatchKeys.has(room.code)});
 if(view.winner===null||view.winner===undefined)return null;
 const winner=view.winner,absentSeat=1-winner;
 return{winner,absentSeat,absentSince:view.seats[absentSeat].absentSince,presentSince:view.seats[winner].presentSince,deadline:view.deadline,presenceEpoch:presenceEpoch+':'+view.match};
}
function startIdleRoomDecision(room){
 if(!idleLifecycleReady)return false;
 if(room.matchSettled||room.idleClosed||room.disconnectForfeit||idleRoomBusy(room)||isArenaRoom(room,{liveArena:liveArenaMatchKeys.has(room.code)}))return false;
 const now=Date.now(),decision=presenceDecision(room,now);
 const presence=roomPresence.snapshot(room,{at:now});
 // A surviving player's grace window has priority over room-wide inactivity.
 // Never cancel that match before the disconnected player's full return window.
 const waitingForOpponent=room.auctionStarted&&room.mode!=='bot'&&presence.candidate!==null&&presence.candidate!==undefined;
 if(!decision&&(!roomIdleDue(room,{now})||waitingForOpponent))return false;
 if(!decision&&presence.bothAbsent&&now<Math.max(room.playerActivity.at,...presence.seats.filter(Boolean).map(seat=>seat.absentSince))+ROOM_IDLE_MS)return false;
 if(room.botEntry&&!botIdleSchemaReady)return false;
 if(decision)room.pendingDisconnectForfeit={version:1,matchId:cancellationMatchId(room),at:now,decision:structuredClone(decision)};
 const snapshot=structuredClone(room);
 const job={room,now,decision,snapshot,snapshotDigest:cancellationDigest(snapshot),decisionDigest:cancellationDigest(decision),prepared:false,running:false,uncertain:false};
 idleRoomJobs.set(room.code,job);void runIdleRoomJob(job);return true;
}
async function runIdleRoomJob(job){
 if(job.running||job.blocked)return;job.running=true;
 const {room}=job;
 const validateLive=()=>{
  if(rooms.get(room.code)!==room||idleRoomJobs.get(room.code)!==job||isArenaRoom(room,{liveArena:liveArenaMatchKeys.has(room.code)}))error('Oda kapanış rezervasyonu değişti.',409);
  // The deadline is linearized at synchronous reservation. A departure after
  // that instant cannot revoke a survivor's already-earned outcome.
  if(cancellationDigest(room)!==job.snapshotDigest||cancellationDigest(job.snapshot)!==job.snapshotDigest||cancellationDigest(job.decision)!==job.decisionDigest)error('Oda karar kanıtı değişti.',409);
 };
 try{
  validateLive();
  if(!job.prepared){
   await roomFlushes.get(room.code);validateLive();
   if(database&&databaseReady){
    const write=database.query('INSERT INTO hero_auction_rooms(code,state,updated_at) VALUES($1,$2::jsonb,NOW()) ON CONFLICT(code) DO UPDATE SET state=EXCLUDED.state,updated_at=NOW()',[room.code,JSON.stringify(job.snapshot)]);
    roomFlushes.set(room.code,write);try{await write}finally{if(roomFlushes.get(room.code)===write)roomFlushes.delete(room.code);}
   }else if(!previewGuestMode)error('Kalıcı oda kaydı kullanılamıyor.',503);
   dirtyRooms.delete(room.code);job.prepared=true;
  }
  let result;
  if(database&&databaseReady){
   result=job.decision?await persistRoomDisconnectForfeit({database,room:job.snapshot,decision:job.decision,now:job.now,validateLive}):room.botEntry?await cancelIdleBotMatch({database,room:job.snapshot,now:job.now,validateLive}):await cancelIdleNonBotRoom({database,room:job.snapshot,now:job.now,validateLive});
  }else result=job.decision?disconnectForfeitIntent(job.snapshot,job.decision,job.now):idleNonBotClosure(job.snapshot,job.now);
  if(rooms.get(room.code)!==room)error('Oda kimliği değişti.',409);
  Object.assign(room,preserveCommanderSelectionCapability(room,result.room));if(job.decision)delete room.pendingDisconnectForfeit;idleRoomJobs.delete(room.code);waiting.delete(room.code);
  if(job.decision){settleFinishedMatch(room,job.decision.winner);room.battleSettlementPending=false;}
  else{
   // Preserve identity-bound terminal pointers for authenticated result recovery;
   // seatUnsettled is false, so this cannot block a new room.
   for(const invite of roomInvites.items.values())if(invite.code===room.code&&invite.created===room.created&&roomInvites.pending(invite)){invite.status='cancelled';invite.reason='Oda hareketsizlik nedeniyle kapatıldı.';}
   await saveSocial(true).catch(e=>console.error('Closed room pointers:',e.message));
  }
  publish(room);
 }catch(e){
  if(e.uncertain)job.uncertain=true;
  // Unknown COMMIT remains frozen and replays the same receipt, never rewrites
  // its preterminal snapshot. Only a no-result known rollback releases actions.
  if(!job.uncertain&&!job.decision)idleRoomJobs.delete(room.code);
  // An earned forfeit remains reserved even after a known transient rollback.
  // A contradictory identity/proof is quarantined for operator review, not
  // recomputed using whoever happens to be online after the deadline.
  if(job.decision&&e.status===409&&!job.uncertain)job.blocked=true;
  console.error('Idle room decision:',e.message);
 }finally{job.running=false;flushDeferredCommanderSelections(room);}
}
function isCancellationReserved(room){return !!room&&cancellationReservations.has(cancellationIdentity(room));}
function requireBattleNotCancelled(room){requireRoomOpen(room);if(room.disconnectForfeit)error('Maç bağlantı süresi dolduğu için sonuçlandı.',409);if(room.cancelled)throw Object.assign(Error('Bu maç yönetici tarafından iptal edildi; giriş ücreti iade edildi.'),{status:409,cancellation:{reason:'admin-entry-refund',refundGoldPerSeat:50}});if(isCancellationReserved(room))error('Bu maçın iptal işlemi doğrulanıyor.',503);}
function assertCancellationRuntime(plan){
 const room=rooms.get(plan.room.code),matchId=cancellationMatchId(plan.room);
 if(!room||cancellationMatchId(room)!==matchId)error('Maç kimliği değişti.',409);
 assertCancellableRoom(room);
 if(cancellationDigest({snapshot:room,durableDigest:plan.durableDigest})!==plan.digest)error('Oda önizlemeden sonra değişti.',409);
 if(liveArenaMatchKeys.has(room.code)||liveArenaLifecycle.status(matchId)||battlePreparationFlights.get(matchId)||pendingVictoryChests.has(matchId)||victoryChestFlights.has(matchId)||roomFlushes.has(room.code))error('Maçta devam eden savaş veya kayıt işlemi var.',409);
 if([...pendingGold.keys()].some(id=>id===matchId||id.startsWith(room.code+':refund:')&&id.endsWith(':'+(room.matchNumber||1)+':'+room.created)))error('Maçın ödül veya iade işlemi bekliyor.',409);
}
async function cancellationPreview(){
 const status=await paidEntryDrainStatus();
 if(!status.paused||!status.persistenceConfirmed||!status.databaseHealthy||status.controlWritesInFlight||status.paidEntriesInFlight||status.roomFlushBatchesInFlight||status.goldFlushesInFlight||status.socialWritesInFlight||status.unconfirmedSocialWrites||status.uncertainLegacyEntries)error('Önce kalıcı duraklatmayı ve bekleyen kayıtları doğrulayın.',409);
 const durable=new Map((await database.query('SELECT code,state FROM hero_auction_rooms')).rows.map(row=>[row.code,row.state]));
 const candidates=[];
 for(const room of rooms.values()){
  try{
   if(isCancellationReserved(room)||dirtyRooms.has(room.code))continue;
   const plan=cancellationCandidate(room,durable.get(room.code));assertCancellationRuntime(plan);
   cancellationPlans.set(plan.id,plan);candidates.push(publicCancellationCandidate(plan));
  }catch{}
 }
 for(const [id,plan] of cancellationPlans)if(!cancellationReservations.has(id)&&(!rooms.has(plan.room.code)||cancellationIdentity(rooms.get(plan.room.code))!==id))cancellationPlans.delete(id);
 return{bootId:status.bootId,revision:status.revision,paused:status.paused,persistenceConfirmed:status.persistenceConfirmed,candidates,minSelectionCount:1,maxSelectionCount:3};
}
async function executeCancellations(body,user){
 const selected=normalizeCancellationSelections(body.candidates),receiptKey=cancellationReceiptKey(selected);
 return paidEntryMaintenance.runPaused(body.expectedBootId,body.expectedRevision,async()=>{
  if([...cancellationReservations.values()].some(value=>value.receiptKey!==receiptKey))error('Önce bekleyen iptal işleminin sonucunu doğrulayın.',409);
  if(pendingGold.size||pendingVictoryChests.size||victoryChestFlights.size||socialSaveNeedsConfirmation||[...rooms.values()].some(room=>room.inviteUncertain))error('Önce bekleyen ödül veya kayıt işlemlerini tamamlayın.',409);
  const existingIds=new Set(cancellationReservations.keys());
  for(const item of selected){const plan=cancellationPlans.get(item.id);if(plan&&plan.digest===item.digest&&!rooms.get(plan.room.code)?.cancelled)assertCancellationRuntime(plan);}
  // Synchronous reservation precedes every DB await. Preview/formation/start
  // recheck it, including after the commander-profile await.
  for(const item of selected)cancellationReservations.set(item.id,{receiptKey,digest:item.digest});
  let durableOutcome=false;
  try{
   const outcome=await cancelPaidMatches({database,selections:selected,plans:cancellationPlans,actorId:user.sub,expectedRevision:body.expectedRevision,validateLive:chosen=>chosen.forEach(assertCancellationRuntime)});
   durableOutcome=true;
   for(const closed of outcome.rooms){
    const current=rooms.get(closed.code);
    if(!current||cancellationMatchId(current)!==cancellationMatchId(closed)||current.cancelled?.receiptKey===receiptKey)continue;
    const plan=cancellationPlans.get(cancellationIdentity(closed));
    // Never overwrite a newer rematch or changed in-memory snapshot on replay.
    if(!plan||cancellationDigest({snapshot:current,durableDigest:plan.durableDigest})!==plan.digest)error('İade kaydedildi; oda görünümü yeniden doğrulanmalı.',503);
    Object.assign(current,preserveCommanderSelectionCapability(current,structuredClone(closed)));publish(current);
   }
   for(const item of selected)cancellationReservations.delete(item.id);
   return outcome.result;
  }catch(cause){
   if(durableOutcome)cause.uncertain=true;
   if(!cause.uncertain)for(const item of selected)if(!existingIds.has(item.id))cancellationReservations.delete(item.id);
   throw cause;
  }finally{
   // A verified receipt replay may have no in-memory preview plan.
   for(const room of rooms.values())if(selected.some(item=>item.id===cancellationIdentity(room)))flushDeferredCommanderSelections(room);
  }
 });
}
// Bot money is never handled by the legacy fire-and-forget gold queue.
let botEconomyReady=false,commanderCampaignReady=false;
const commanderCampaignAvailable=()=>commanderCampaignReady&&botEconomyReady&&databaseReady&&magicDustPolicy.enabled&&diamondPolicy.enabled&&!previewGuestMode&&!paidEntryMaintenance.isPaused();
async function initializeCommanderCampaign(){if(!commanderCampaignEnabled||!databaseReady)return;try{await verifyCampaignSchema(database);commanderCampaignReady=true;}catch(e){console.error('Commander campaign unavailable:',e.message);}}
const botSettlementJobs=new Map(),botSettlementFlights=new Set(),botAdmissionUncertain=new Map();
async function initializeBotEconomy(){
 if(!databaseReady)return;
 try{
  await database.query('SELECT match_id FROM hero_auction_bot_entries LIMIT 0');
  await database.query('SELECT match_id FROM hero_auction_bot_settlements LIMIT 0');
  await database.query('SELECT magic_dust FROM hero_auction_magic_dust_wallets LIMIT 0');
  await verifyBotEconomySchema(database);
  const recovery=await recoverBotMatches(database);
  for(const item of recovery){
   const saved=item.room,current=rooms.get(saved.code),same=current&&victoryMatchId(current)===item.match_id;
   // Terminal receipts repair a retained matching room only. They must not
   // resurrect expired rooms or replay bounded social-statistics history.
   if(item.settled&&!same)continue;
   if(current&&!same&&(current.created>saved.created||current.created===saved.created&&(current.matchNumber||1)>(saved.matchNumber||1)))continue;
   const room=item.settled&&current?.matchSettled?Object.assign(current,{botSettlementReceipt:saved.botSettlementReceipt,...(saved.campaignReceipt?{campaignReceipt:saved.campaignReceipt}:{}),...(saved.victoryChestReceipt?{victoryChestReceipt:saved.victoryChestReceipt,victoryChestWinner:0}:{})}):item.settled||!same||current.botEntry?.matchId!==item.match_id?structuredClone(saved):current;
   preserveCommanderSelectionCapability(current,room);rooms.set(room.code,room);markRoom(room);
   const accountId=room.players[0].accountId,pointer=activeSeats.get(accountId),active=pointer&&seatRoom(pointer);
   if(!active||active.created<room.created||active.code===room.code&&(active.matchNumber||1)<=(room.matchNumber||1))activeSeats.set(accountId,{code:room.code,created:room.created,matchNumber:room.matchNumber||1,seat:0});
   if(item.settled){markRoom(room);continue;}
   if(room.botSettlementPending)queueBotSettlement(room,room.botSettlementWinner,room.botServerFailure||false,room.botForfeit===true);
   else if(room.battleSync?.result?.live&&!room.battleSync.result.finished)queueBotSettlement(room,null,'server_restart');
   else if(room.battleSync?.result?.finished)queueBotSettlement(room,room.battleSync.result.winner);
  }
  botEconomyReady=true;await flushBotSettlements();
 }catch(e){botEconomyReady=false;console.error('Bot economy unavailable:',e.message);}
}
function recordBotResult(room){
 const outcome=room.botSettlementReceipt?.outcome;
 if(!outcome||outcome==='server_failure'||outcome==='idle_cancelled')return;
 recordMatch(room,outcome==='tie'?[0,0]:outcome==='win'?[1,0]:[0,1]);
}
function queueBotSettlement(room,winner,serverFailure=false,forfeit=false){
 if(!room.botEntry||room.matchSettled||room.botSettlementReceipt)return;
 const id=victoryMatchId(room);if(botSettlementJobs.has(id))return;
 room.phase='finished';room.turn=null;room.deadline=null;
 room.botSettlementPending=true;room.botSettlementWinner=winner;room.botServerFailure=serverFailure;room.botForfeit=forfeit;
 if(serverFailure||forfeit){liveArenaLifecycle.endRoom(room.code);liveArenaMatchKeys.delete(room.code);room.battleSettlementPending=false;}
 botSettlementJobs.set(id,{room,winner,serverFailure,forfeit});markRoom(room);void flushBotSettlements();
}
async function flushBotSettlements(){
 if(!botEconomyReady||!databaseReady)return;
 for(const [id,job] of botSettlementJobs){
  if(botSettlementFlights.has(id))continue;
  botSettlementFlights.add(id);auctionAdmissions.add(job.room);
  try{
   await roomFlushes.get(job.room.code);
   const outcome=await settleBotMatch({database,...job});
   if(rooms.get(job.room.code)===job.room&&victoryMatchId(job.room)===id){Object.assign(job.room,preserveCommanderSelectionCapability(job.room,outcome.room));recordBotResult(job.room);publish(job.room);}
   botSettlementJobs.delete(id);
  }catch(e){console.error('Bot settlement pending:',id,e.message);}
  finally{auctionAdmissions.delete(job.room);botSettlementFlights.delete(id);}
 }
}
function installBotAdmission(result,accountId){
 const saved=result.room,current=rooms.get(saved.code),pointer=activeSeats.get(accountId),active=pointer&&seatRoom(pointer);
 if(active&&victoryMatchId(active)!==victoryMatchId(saved)&&(active.created>saved.created||active.created===saved.created&&(active.matchNumber||1)>(saved.matchNumber||1)))error('Bu giriş eski bir maça ait. Mevcut odana dön.',409);
 const priorRematch=current&&current.created===saved.created&&(current.matchNumber||1)+1===(saved.matchNumber||1)&&current.matchSettled&&current.players[0]?.accountId===accountId;
 if(current&&victoryMatchId(current)!==victoryMatchId(saved)&&!priorRematch)error('Bu giriş eski bir maça ait. Mevcut odana dön.',409);
 // A lost fallback COMMIT may leave the same-ID uncharged offer in RAM. Only
 // a matching paid marker qualifies as a current authoritative room snapshot.
 const preserve=current?.botEntry?.matchId===victoryMatchId(saved)&&(!saved.botSettlementReceipt||current.matchSettled);
 const room=preserveCommanderSelectionCapability(current,preserve?current:saved);
 if(!preserve){rooms.set(room.code,room);waiting.delete(room.code);publish(room);}
 return room;
}
async function reconcileBotAdmissions(){
 if(!botEconomyReady||!databaseReady)return;
 for(const [key,job] of [...botAdmissionUncertain]){
  if(job.running)continue;job.running=true;
  try{
   // The lookup takes the same account transaction lock as admission. A
   // negative result is known rolled back, not a race with an in-flight COMMIT.
   const result=await findBotAdmission({database,accountId:job.accountId,requestId:job.requestId});
   if(result){const room=installBotAdmission(result,job.accountId);activeSeats.set(job.accountId,{code:room.code,created:room.created,matchNumber:room.matchNumber||1,seat:0});await saveSocial(true);}
   botAdmissionUncertain.delete(key);if(job.source)auctionAdmissions.delete(job.source);
  }catch(e){console.error('Bot admission reconciliation pending:',e.message);}
  finally{job.running=false;}
 }
}
async function startPaidBot(body,source=null,kind='direct'){
 if(!botEconomyReady||!databaseReady||!magicDustPolicy.enabled||previewGuestMode)error('Kalıcı bot ekonomisi şu anda kullanılamıyor.',503);
 const accountId=readLogin(body.authToken).sub,uncertainKey=accountId+':'+String(body.requestId).toLowerCase();
 if(body.botTermsVersion!==BOT_ECONOMY.version)error('Bot maçı bilgilerini yenileyip tekrar dene.',409);
 if(!Object.hasOwn(BOT_ECONOMY.difficulties,body.difficulty))error('Geçersiz bot zorluğu.',400);
 const requestedStage=body.commanderCampaignStage;
 if(source&&requestedStage!==undefined)error('Sefer bölümü bu işlemde değiştirilemez.',400);
 const campaign=source?campaignRoomStage(source):requestedStage===undefined?null:getCampaignStage(requestedStage);
 if(campaign&&readLogin(body.authToken).provider!=='google')error('Sefer ödülleri için Google hesabıyla giriş yapmalısın.',403);
 if(campaign&&(!commanderCampaignAvailable()||body.difficulty!==campaign.difficulty||kind==='fallback'))error('Sefer bölümü veya ödül altyapısı kullanılamıyor.',503);
 const replay=await findBotAdmission({database,accountId,requestId:body.requestId});
 if(replay){
  if(replay.room.difficulty!==body.difficulty||campaignRoomStage(replay.room)?.id!==campaign?.id)error('Giriş isteği başka zorluğa veya bölüme ait.',409);
  const room=installBotAdmission(replay,accountId),uncertain=botAdmissionUncertain.get(uncertainKey);
  if(uncertain?.source)auctionAdmissions.delete(uncertain.source);botAdmissionUncertain.delete(uncertainKey);
  return{token:room.players[0].token,room:publicRoom(room,0)};
 }
 const uncertain=botAdmissionUncertain.get(uncertainKey);
 if(uncertain?.source)auctionAdmissions.delete(uncertain.source);botAdmissionUncertain.delete(uncertainKey);
 if(source){
  if(auctionAdmissions.has(source))error('Maç işlemi doğrulanıyor.',409);
  if(body.expectedMatchId!==victoryMatchId(source))error('Maç değişti. Yeniden onayla.',409);
  if(kind==='fallback'&&source.phase!=='bot_offer')error('Bot teklifi artık açık değil.',409);
  if(kind==='rematch'&&(source.phase!=='finished'||!source.matchSettled||source.botSettlementPending||source.battleSettlementPending||source.victoryChestPending))error('Önceki maç sonucu henüz kesinleşmedi.',409);
  if(kind==='rematch'&&source.botSettlementReceipt?.outcome!=='server_failure'&&source.battleSync?.result&&!source.battleCompleted?.[0])error('Önce savaşı tamamlamalısın.',409);
 }
 const existing=[...rooms.values()].find(r=>r.botEntry&&!r.matchSettled&&r.players[0]?.accountId===accountId);
 if(existing)error('Önce mevcut bot maçını tamamlamalısın.',409);
 const id=source?.code||availableRoomCode();
 const playerToken=source?.players[0].token||token();
 const room={code:id,universe:'mixed',cards:newCards('mixed'),round:0,phase:'auction',turn:0,deadline:Date.now()+20000,topBid:0,topSeat:null,players:[{name:source?.players[0].name||chosenName(body,'Oyuncu'),token:playerToken,accountId,credits:20,team:[]},{name:'Bilgisayar',token:token(),credits:20,team:[]}],history:[],created:source?.created||Date.now(),matchNumber:kind==='rematch'?(source.matchNumber||1)+1:1,series:kind==='rematch'?[...(source.series||[0,0])]:[0,0],seriesLength:kind==='rematch'?normalizeSeriesLength(source.seriesLength,1):normalizeSeriesLength(body.seriesLength,kind==='fallback'?normalizeSeriesLength(source?.seriesLength,1):1),rematch:[false,false],mode:'bot',difficulty:body.difficulty,botEconomyVersion:BOT_ECONOMY.version};
 if(campaign){room.commanderCampaign={version:CAMPAIGN_VERSION,stage:campaign.id};room.players[1].name=campaign.name;}
 if(source?.botCommander)room.botCommander=source.botCommander;
 if(source?.players[0]?.matchCommanderSelection===1)room.players[0].matchCommanderSelection=1;
 assignBotCommander(room);startRoomArenaTheme(room);
 if(source)auctionAdmissions.add(source);
 try{
  await roomFlushes.get(id);await refreshAuctionIdentity(room,{database,databaseReady,profiles:previewCommanderProfiles});
  const result=await admitBotMatch({database,accountId,requestId:body.requestId,room});
  let saved;
  if(result.replayed)saved=installBotAdmission(result,accountId);
  else{saved=preserveCommanderSelectionCapability(source,result.room);liveArenaLifecycle.endRoom(saved.code);liveArenaMatchKeys.delete(saved.code);waiting.delete(saved.code);rooms.set(saved.code,saved);publish(saved);}
  preserveCommanderSelectionCapability(source,saved);markRoom(saved);
  return{token:saved.players[0].token,room:publicRoom(saved,0)};
 }catch(e){if(e.uncertain)botAdmissionUncertain.set(uncertainKey,{accountId,requestId:body.requestId,source});throw e;}
 finally{if(source&&!botAdmissionUncertain.has(uncertainKey))auctionAdmissions.delete(source);}

}
async function walletSummary(accountId){
 const gold=await goldBalance(accountId),result={gold,diamonds:null,magicDust:null,currencies:{gold:{available:true,reason:null},diamonds:{available:false,reason:'disabled'},magicDust:{available:false,reason:'disabled'}}};
 for(const [name,enabled,read] of [['diamonds',diamondPolicy.enabled,readDiamondBalance],['magicDust',magicDustPolicy.enabled,readMagicDustBalance]]){
  if(!enabled)continue;
  if(!database||!databaseReady){result.currencies[name].reason='storage_unavailable';continue;}
  try{result[name]=await read(database,accountId);result.currencies[name]={available:true,reason:null};}
  catch{result.currencies[name].reason='storage_unavailable';}
 }
 return result;
}
async function initializeVictoryChests(){
 if(!victoryChestPolicy.enabled||!database||!databaseReady)return;
 try{
  // Preflight only; never create/alter schema on application startup.
  await database.query('SELECT magic_dust FROM hero_auction_magic_dust_wallets LIMIT 0');
  await database.query('SELECT magic_dust_cost FROM hero_auction_upgrade_receipts LIMIT 0');
  await database.query('SELECT delta FROM hero_auction_magic_dust_upgrade_ledger LIMIT 0');
  const recovery=await readVictoryChestRecovery(database,[...rooms.values()].map(victoryMatchId));
  victoryChestStorageReady=true;
  for(const item of recovery){
   let current=rooms.get(item.room_state.code);
   const same=current&&victoryMatchId(current)===item.match_id;
   const newer=!current||Number(item.room_state.created)>Number(current.created)||Number(item.room_state.created)===Number(current.created)&&(item.room_state.matchNumber||1)>(current.matchNumber||1);
   // A durable final outcome repairs an older/unfinished room snapshot, never
   // overwriting a newer match that reused this three-digit room code.
   if(same&&!current.matchSettled||newer){current=preserveCommanderSelectionCapability(current,structuredClone(item.room_state));rooms.set(current.code,current);markRoom(current);}
   const belongs=current&&victoryMatchId(current)===item.match_id;
   if(!item.credited_match_id||belongs&&!current.matchSettled)pendingVictoryChests.set(item.match_id,{room:belongs?current:null,winner:item.winner_seat,accountIds:item.room_state.players.map(p=>p?.accountId).filter(Boolean),intentSaved:true});
  }
  // A room flush may have committed the pending marker just before the intent
  // transaction failed/crashed. Requeue that server-owned final outcome too.
  for(const room of rooms.values()){
   const matchId=victoryMatchId(room);
   if(room.victoryChestPending&&!room.matchSettled&&!room.victoryChestReceipt&&eligibleVictory(room,room.victoryChestWinner)&&!pendingVictoryChests.has(matchId))pendingVictoryChests.set(matchId,{room,winner:room.victoryChestWinner,accountIds:room.players.map(p=>p?.accountId).filter(Boolean),intentSaved:false});
  }
  await flushVictoryChests();
 }catch(error){victoryChestStorageReady=false;console.error('Victory chest storage unavailable:',error.message);}
}
async function flushVictoryChests(){
 if(!victoryChestPolicy.enabled||!victoryChestStorageReady||!databaseReady)return;
 for(const [matchId,job] of [...pendingVictoryChests]){
  if(victoryChestFlights.has(matchId))continue;
  victoryChestFlights.add(matchId);
  try{
   if(!job.intentSaved){await persistVictoryChestIntent({database,room:job.room,winner:job.winner,policy:victoryChestPolicy});job.intentSaved=true;}
   const {receipt}=await creditVictoryChest({database,matchId});
   const room=job.room;
   if(room&&rooms.get(room.code)===room&&victoryMatchId(room)===matchId){
    room.victoryChestReceipt=receipt;room.victoryChestPending=false;
    settleFinishedMatch(room,job.winner);publish(room);
   }
   pendingVictoryChests.delete(matchId);
  }catch(error){victoryChestCreditHealthy=false;console.error('Victory chest settlement pending:',matchId,error.message);}
  finally{victoryChestFlights.delete(matchId);}
 }
 if(!pendingVictoryChests.size)victoryChestCreditHealthy=true;
}
async function rewardedAdStatus(accountId){
  if(!database||!databaseReady)return {enabled:false,rewardGold:REWARDED_AD_GOLD,dailyLimit:REWARDED_AD_DAILY_LIMIT,remaining:0,message:'Reklam ödülleri için veritabanı bağlantısı bekleniyor.'};
  const result=await database.query("SELECT COUNT(*)::int AS used FROM hero_auction_rewarded_claims WHERE account_id=$1 AND reward_day=(NOW() AT TIME ZONE 'UTC')::date",[accountId]);
  const used=Number(result.rows[0]?.used||0);
  return {enabled:rewardedAdsEnabled,rewardGold:REWARDED_AD_GOLD,dailyLimit:REWARDED_AD_DAILY_LIMIT,used,remaining:rewardedAdsEnabled?Math.max(0,REWARDED_AD_DAILY_LIMIT-used):0,message:'Google reklam onayı ve güvenli ödül doğrulaması bekleniyor.'};
}
// Only call this from a future TRUSTED provider-verification handler.
// Never expose it to the browser, and never trust a client-supplied event ID.
async function applyVerifiedReward(accountId,providerEventId){
  if(!rewardedAdsEnabled)error('Ödüllü reklamlar henüz etkin değil.',503);
  if(!database||!databaseReady)error('Altın sistemi geçici olarak kullanılamıyor.',503);
  if(!accountId||!providerEventId||typeof providerEventId!=='string'||providerEventId.length>200)error('Geçersiz reklam ödülü.',400);
  const client=await database.connect();
  try{
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))',[accountId]);
    const duplicate=await client.query('SELECT account_id FROM hero_auction_rewarded_claims WHERE provider_event_id=$1',[providerEventId]);
    if(duplicate.rowCount){await client.query('ROLLBACK');return {credited:false,reason:'duplicate'};}
    const count=await client.query("SELECT COUNT(*)::int AS used FROM hero_auction_rewarded_claims WHERE account_id=$1 AND reward_day=(NOW() AT TIME ZONE 'UTC')::date",[accountId]);
    if(Number(count.rows[0].used)>=REWARDED_AD_DAILY_LIMIT){await client.query('ROLLBACK');return {credited:false,reason:'daily_limit'};}
    await client.query("INSERT INTO hero_auction_rewarded_claims(provider_event_id,account_id,reward_day,amount) VALUES($1,$2,(NOW() AT TIME ZONE 'UTC')::date,$3)",[providerEventId,accountId,REWARDED_AD_GOLD]);
    await client.query('INSERT INTO hero_auction_wallets(account_id,gold) VALUES($1,$2) ON CONFLICT(account_id) DO UPDATE SET gold=hero_auction_wallets.gold+EXCLUDED.gold',[accountId,REWARDED_AD_GOLD]);
    await client.query('COMMIT');
    return {credited:true,amount:REWARDED_AD_GOLD};
  }catch(e){await client.query('ROLLBACK').catch(()=>{});throw e}finally{client.release()}
}
function requireVictoryChestStorage(){if(victoryChestPolicy.requested&&(!victoryChestPolicy.enabled||!victoryChestStorageReady||!victoryChestCreditHealthy))error('Zafer sandığı altyapısı hazırlanıyor; canlı maça giriş geçici olarak kapalı.',503)}
function requireVictoryChestProgression(accountIds){
 if(!victoryChestPolicy.enabled)return;
 const ids=new Set(accountIds.filter(Boolean));
 const inRooms=[...rooms.values()].some(r=>r.victoryChestPending&&r.players.some(p=>ids.has(p?.accountId)));
 const inJobs=[...pendingVictoryChests.values()].some(job=>(job.accountIds||job.room?.players.map(p=>p?.accountId)||[]).some(id=>ids.has(id)));
 if(inRooms||inJobs)error('Önceki maçının sandık ödülü doğrulanıyor. Tamamlanınca yeni maça geçebilirsin.',409);
}
async function chargeEntry(accountIds,matchId){requireVictoryChestStorage();requireVictoryChestProgression(accountIds);const ids=[...new Set(accountIds.filter(Boolean))];if(ids.length!==accountIds.filter(Boolean).length)error('Aynı hesap iki oyuncu olarak katılamaz.');if(previewGuestMode&&!databaseReady){const before=new Map(ids.map(id=>[id,previewGuestWallets.get(id)??500]));if([...before.values()].some(gold=>gold<50))error('Maça katılmak için en az 50 altın gerekli.');for(const [id,gold] of before)previewGuestWallets.set(id,gold-50);return true}if(!database||!databaseReady)error('Altın sistemi şu anda kullanılamıyor.',503);const client=await database.connect();let commitIssued=false;try{await client.query('BEGIN');for(const id of ids.sort()){await client.query('INSERT INTO hero_auction_wallets(account_id,gold) VALUES($1,500) ON CONFLICT DO NOTHING',[id]);const paid=await client.query('UPDATE hero_auction_wallets SET gold=gold-50 WHERE account_id=$1 AND gold>=50 RETURNING gold',[id]);if(!paid.rowCount)error('Maça katılmak için en az 50 altın gerekli.')}commitIssued=true;await client.query('COMMIT');return true}catch(e){await client.query('ROLLBACK').catch(()=>{});if(commitIssued)void paidEntryMaintenance.latchLegacyUncertainty().catch(()=>console.error('Uncertain legacy entry: durable pause could not be confirmed.'));throw e}finally{client.release()}}
async function flushGold(){if(!database||!databaseReady||!pendingGold.size)return;const finishGoldWrite=paidEntryMaintenance.track('goldWrites');try{for(const [id,a] of [...pendingGold]){const client=await database.connect().catch(()=>null);if(!client)break;try{await client.query('BEGIN');const inserted=await client.query('INSERT INTO hero_auction_gold_awards(award_id,account_id,amount) VALUES($1,$2,$3) ON CONFLICT DO NOTHING RETURNING award_id',[id,a.accountId,a.amount]);if(inserted.rowCount){await client.query('INSERT INTO hero_auction_wallets(account_id,gold) VALUES($1,$2) ON CONFLICT(account_id) DO UPDATE SET gold=hero_auction_wallets.gold+$2',[a.accountId,a.amount])}await client.query('COMMIT');pendingGold.delete(id)}catch(e){await client.query('ROLLBACK').catch(()=>{});console.error('Gold reward error:',e.message)}finally{client.release()}}}finally{finishGoldWrite()}}
function onlineStats(){
 const now=Date.now();
 for(const [id,p] of onlineVisitors)if(now-p.seen>45000)onlineVisitors.delete(id);
 const activeRooms=new Set(),waitingRooms=new Set();
 for(const p of onlineVisitors.values()){
  if(!p.code)continue;
  const r=rooms.get(p.code);
  if(!r)continue;
  if(r.phase==='auction')activeRooms.add(r.code);
  else if(['waiting','matching'].includes(r.phase))waitingRooms.add(r.code);
 }
 return {players:onlineVisitors.size,matches:activeRooms.size,waiting:waitingRooms.size};
}

const stablePower=id=>battleRoster.find(hero=>hero.id===id)?.proposedPower||70;
const liveBattleIds=new Set(battleRoster.map(x=>x.id));
function newCards(universe){
 const eligible=[...catalogue.values()].filter(x=>liveBattleIds.has(x.id)&&(universe==='mixed'||x.universe===universe));
 return selectAuctionCards(eligible,{shuffle,powerFor:stablePower});
}
// Only original Hero Auction characters are part of the active catalogue.
const catalogue=new Map(battleRoster.filter(hero=>hero.universe==='original').map(hero=>[hero.id,{id:hero.id,name:hero.name,universe:hero.universe,role:hero.role,rarity:hero.rarity,portrait:hero.portrait}]));
const rand=n=>crypto.randomInt(n);
const shuffle=a=>{for(let i=a.length-1;i>0;i--){const j=rand(i+1);[a[i],a[j]]=[a[j],a[i]];}return a;};
function availableRoomCode(){
 // Visit each three-digit code at most once. Pending persistence also owns its
 // code; reusing it before deletion completes could erase the replacement room.
 const start=crypto.randomInt(100,1000);
 for(let offset=0;offset<900;offset++){
  const id=String(100+(start-100+offset)%900);
  if(!rooms.has(id)&&!roomFlushes.has(id)&&!dirtyRooms.has(id))return id;
 }
 error('Tüm oyun odaları şu anda dolu. Biraz sonra tekrar dene.',503);
}
const token=()=>crypto.randomBytes(24).toString('hex');
const publicRoom=(r,seat)=>({...auctionRevealSnapshot(r),arenaEmotes:arenaEmoteRoomSnapshot(r,seat),presence:{...roomPresence.snapshot(r,{liveArena:liveArenaMatchKeys.has(r.code)}),serverNow:Date.now()},idleClosed:r.idleClosed||null,forfeit:r.disconnectForfeit?{winner:r.disconnectForfeit.winner,reason:'disconnect',deadline:r.disconnectForfeit.deadline}:null,cancellation:r.cancelled?{reason:'admin-entry-refund',refundGoldPerSeat:50}:null,arenaPresentation:roomArenaPresentation(r),...victoryChestView(r,seat),entryPaid:r.entryPaid===true,botSettlement:r.botSettlementReceipt||null,...(seat===0&&r.commanderCampaign?{commanderCampaign:r.commanderCampaign,campaignReceipt:r.campaignReceipt||null}:{}),botSettlementPending:!!r.botSettlementPending,code:r.code,universe:r.universe,phase:r.phase,round:r.round,turn:r.turn,deadline:r.deadline||null,series:r.series||[0,0],seriesLength:r.commanderCampaign?1:(r.seriesLength||1),seriesWins:r.seriesState?.wins||[0,0],seriesRound:r.seriesState?.round||1,rematch:r.rematch||[false,false],mode:r.mode||"friend",difficulty:r.mode==='bot'?(r.difficulty||'medium'):null,rankChange:r.phase==='finished'?(r.rankChange||[0,0]):null,rankBefore:r.phase==='finished'?(r.rankBefore||[null,null]):null,topBid:r.topBid,topSeat:r.topSeat,history:r.history,chat:(r.chat||[]).filter(message=>moderationReady&&seat>=0&&!moderation.blocked(r.players[seat]?.accountId,r.players[message.seat]?.accountId)),players:r.players.map((p,i)=>p?{name:p.name,commander:null,credits:p.credits,team:p.team.map(x=>({name:x.name,universe:x.universe,cost:x.cost,rarity:rarityForPower(x.power),...(x.stars?{stars:x.stars}:{})})),connected:roomPresence.snapshot(r).seats[i]?.connected===true,seat:i,playerId:seat>=0&&p.accountId?friends.playerId(p.accountId):null}:null),card:r.phase==='auction'?{name:r.cards[r.round].name,universe:r.cards[r.round].universe,rarity:rarityForPower(r.cards[r.round].power)}:null,final:r.phase==='finished'?r.players.map(p=>({name:p.name,score:Math.round(p.team.reduce((a,c)=>a+c.power,0)*(1+p.credits*0.01)*100)/100,credits:p.credits,team:p.team.map(c=>({name:c.name,universe:c.universe,cost:c.cost,power:c.power,rarity:rarityForPower(c.power)}))})):null,me:seat,catalogueCount:catalogue.size});
function publish(r){roomPresenceSignatures.set(r,roomPresenceSignature(r));r.revision=(Number.isSafeInteger(r.revision)?r.revision:0)+1;markRoom(r);for(const client of listeners.get(r.code)||[]){try{client.res.write(`data: ${JSON.stringify(publicRoom(r,client.seat))}\n\n`)}catch{}}}
function log(r,msg){r.history.push(msg);if(r.history.length>30)r.history.shift();}
function forcedCardCost(card){return ({common:2,advanced:3,rare:4,legendary:5})[rarityForPower(card.power)]||2}
function finishUnbidCard(r){const {seat,card,cost}=awardUnbidCard(r,forcedCardCost);log(r,`${r.players[seat].name} ${card.name} karakterini iki pas sonrası ${cost} krediye aldı.`);advanceRound(r)}
function advanceRound(r){
 r.deadline=null;
 r.tailAwards??=[];
 while(r.round<10){
  const open=r.players.map((p,i)=>p.team.length<5?i:-1).filter(i=>i>=0);
  if(!open.length)break;
  if(open.length===1){
   const seat=open[0],card=r.cards[r.round],cost=forcedCardCost(card);
   r.players[seat].credits-=cost;
   r.players[seat].team.push({...card,cost});
   recordTailAward(r,seat,card,cost);
   log(r,`${r.players[seat].name} ${card.name} karakterini zorunlu alımda ${cost} krediye aldı.`);
   r.round++;continue;
  }
  const funded=open.filter(i=>r.players[i].credits>0);
  if(!funded.length){
   const seat=open.reduce((best,i)=>best<0||r.players[i].team.length<r.players[best].team.length?i:best,-1);
   const card=r.cards[r.round],cost=forcedCardCost(card);
   r.players[seat].credits-=cost;r.players[seat].team.push({...card,cost});
   recordTailAward(r,seat,card,cost);
   log(r,`${r.players[seat].name} ${card.name} karakterini ${cost} krediye aldı (eksi bakiye uygulanabilir).`);
   r.round++;continue;
  }
  if(funded.length===1){
   const seat=funded[0],card=r.cards[r.round],cost=forcedCardCost(card);
   r.players[seat].credits-=cost;r.players[seat].team.push({...card,cost});
   recordTailAward(r,seat,card,cost);
   log(r,`${r.players[seat].name} ${card.name} karakterini ${cost} krediye aldı.`);
   r.round++;continue;
  }
  r.topBid=0;r.topSeat=null;r.openingPassSeat=null;
  r.turn=funded.includes(r.round%2)?r.round%2:funded[0];
  r.deadline=Date.now()+20000;
  log(r,`${r.round+1}. kart açıldı. İlk teklif: ${r.players[r.turn].name}`);
  return;
 }
 endGame(r);log(r,'Açık artırma tamamlandı.');
}
function settleFinishedMatch(r,winner,scores){
 if(r.matchSettled)return;
 if(r.botEntry&&!r.botSettlementReceipt){queueBotSettlement(r,winner);return;}
 if(r.victoryChestReceipt&&r.victoryChestReceipt.matchId!==victoryMatchId(r))throw Error('Chest receipt belongs to another match');
 if(r.phase!=='finished')throw Error('Match must finish before settlement');
 if(winner!==null&&winner!==0&&winner!==1)throw Error('Invalid match winner');
 if(victoryChestPolicy.enabled&&eligibleVictory(r,winner)&&!r.victoryChestReceipt){
  r.victoryChestWinner=winner;r.victoryChestPending=true;
  const matchId=victoryMatchId(r);
  if(!pendingVictoryChests.has(matchId))pendingVictoryChests.set(matchId,{room:r,winner,accountIds:r.players.map(p=>p?.accountId).filter(Boolean),intentSaved:false});
  markRoom(r);void flushVictoryChests();return;
 }
 r.matchSettled=true;
 if(r.seriesState&&r.seriesState.phase!=='done'){r.seriesState.phase='done';r.seriesState.winner=winner;r.seriesState.deadline=null;}
 const rankedScores=winner===null?[0,0]:winner===0?[1,0]:[0,1];
 recordMatch(r,rankedScores);
 if(winner!==null){
  r.series[winner]++;
  const accountId=r.players[winner].accountId;
  if(r.victoryChestReceipt){
   log(r,'🏆 Zafer sandığı ödülleri hesabına eklendi.');
  }else if(accountId&&r.entryPaid&&r.mode!=='bot'){
   r.goldAward={id:r.code+':'+(r.matchNumber||1)+':'+(r.created||0),accountId,amount:MATCH_WIN_GOLD};queueGoldAward(r);
   log(r,`🏆 Savaşı kazanan oyuncu ${MATCH_WIN_GOLD} altın kazandı!`);
  }
 }else if(r.entryPaid&&r.mode!=='bot'){
  for(let i=0;i<2;i++){
   const accountId=r.players[i].accountId;
   if(accountId){const award={id:r.code+':refund:'+i+':'+(r.matchNumber||1)+':'+(r.created||0),accountId,amount:50};pendingGold.set(award.id,award);(r.goldRefunds??=[]).push(award)}
  }
 }
 markRoom(r);
}

// ---- Best-of-N series between battles ----
const seriesPool=()=>[...catalogue.keys()].filter(id=>liveBattleIds.has(id));
function seriesHeroInfo(id){const hero=battleRoster.find(h=>h.id===id),card=catalogue.get(id);return {id,name:hero?.name||card?.name||id,role:hero?.role||card?.role,displayRole:hero?.displayRole||hero?.role,universe:hero?.universe,power:stablePower(id),rarity:rarityForPower(stablePower(id)),laneModifiers:hero?.laneModifiers||null}}
const seriesCurrencyEnabled=()=>!!database&&databaseReady&&diamondPolicy.enabled&&magicDustPolicy.enabled;
const pendingSeriesCurrency=new Map();
function queueSeriesRewards(room){
 const plan=room.seriesRewards;if(!plan)return;
 for(const award of plan.gold)if(!plan.credited?.includes(award.id))pendingGold.set(award.id,{id:award.id,accountId:award.accountId,amount:award.amount});
 for(const award of plan.currency)if(!plan.currencyCredited?.includes(award.id))pendingSeriesCurrency.set(award.id,{...award,roomCode:room.code});
}
function grantSeriesRewards(room,winner){
 if(room.seriesRewards)return;
 const plan=planSeriesRewards(room,winner,{matchId:victoryMatchId(room),currencyEnabled:seriesCurrencyEnabled()});
 if(!plan)return;
 room.seriesRewards=plan;queueSeriesRewards(room);
 if(plan.gold.length||plan.currency.length)log(room,`🏆 Seri ödülü: ${plan.length} turluk seri.`);
 markRoom(room);
}
let seriesCurrencyFlushing=false;
let seriesCurrencyTableReady=false;
async function flushSeriesCurrency(){
 if(seriesCurrencyFlushing||!pendingSeriesCurrency.size||!database||!databaseReady)return;
 seriesCurrencyFlushing=true;
 try{if(!seriesCurrencyTableReady){await database.query(SERIES_CURRENCY_TABLE);seriesCurrencyTableReady=true}for(const [id,award] of [...pendingSeriesCurrency]){try{await creditSeriesCurrency(database,award);pendingSeriesCurrency.delete(id);const room=rooms.get(award.roomCode);if(room?.seriesRewards){(room.seriesRewards.currencyCredited??=[]).push(id);markRoom(room)}}catch(e){console.error('Series reward error:',e.message);break}}}
 finally{seriesCurrencyFlushing=false}
}
// Returns true once the whole series is decided (the match is then settled).
function finishSeriesBattle(room,battleWinner){
 if(room.matchSettled)return true;
 const outcome=recordSeriesBattle(room,battleWinner,{pool:seriesPool(),powerOf:stablePower});
 if(!outcome.decided){
  const state=room.seriesState,name=seat=>room.players[seat]?.name||'Oyuncu';
  log(room,battleWinner===0||battleWinner===1?`${state.battles}. savaşı ${name(battleWinner)} kazandı. Seri ${state.wins[0]}-${state.wins[1]}.`:`${state.battles}. savaş berabere bitti. Seri ${state.wins[0]}-${state.wins[1]}.`);
  markRoom(room);return false;
 }
 // A drawn last battle can still end a capped series for the leader.
 if(room.seriesState?.length>1&&room.battleSync?.result)room.battleSync.result.seriesWinner=outcome.winner;
 settleFinishedMatch(room,outcome.winner);
 grantSeriesRewards(room,outcome.winner);
 return true;
}
function startNextSeriesBattle(room){
 const state=room.seriesState,sync=room.battleSync;
 if(!state||state.phase!=='choice'||room.matchSettled)return false;
 const previous=[0,1].map(seat=>{const formation=sync?.ready?.[seat]||sync?.drafts?.[seat];return formation?copyPreparationFormation(formation):null});
 state.commanders=(sync?.commanderChoices||[null,null]).map(profile=>profile?structuredClone(profile):null);
 const applied=applySeriesChoices(room,{cardFor:id=>({...catalogue.get(id),power:stablePower(id)}),previousFormations:previous});
 if(!applied)return false;
 const key=liveArenaMatchKeys.get(room.code);
 if(key){liveArenaLifecycle.end(key);liveArenaMatchKeys.delete(room.code)}
 room.botBattle=null;room.battleCompleted=[false,false];
 // A new preparation starts a fresh idle window, even after a timed-out choice.
 if(room.playerActivity&&Number.isSafeInteger(room.playerActivity.at))room.playerActivity.at=Math.max(room.playerActivity.at,Date.now());
 const hero=id=>seriesHeroInfo(id).name;
 applied.forEach((choice,seat)=>{if(!choice)return;const who=room.players[seat].name;log(room,choice.type==='replace'?`${who}: ${hero(choice.outId)} yerine ${hero(choice.offerId)} takıma katıldı.`:`${who}: ${hero(choice.heroId)} güçlendi (${choice.stars} yıldız).`)});
 log(room,`${state.round}. savaş hazırlanıyor.`);
 publish(room);
 return true;
}
function endGame(r){
 if(r.phase==='finished')return;
 r.phase='finished';r.turn=null;r.deadline=null;r.topBid=0;r.topSeat=null;
 // Real-player five-card auctions must be decided by the authoritative 2.0 battle.
 // Unsupported rosters retain the classic scoring path until the adapter supports them.
 if(r.players.every(p=>p?.team?.length===5)){
  try{prepareBattleTeams(auctionRoomToBattleState(r));r.battleSettlementPending=true;markRoom(r);return}
  catch(e){log(r,'2.0 savaş havuzu desteklenmiyor; klasik sonuç uygulanıyor.')}
 }
 const scores=r.players.map(p=>Math.round(p.team.reduce((sum,c)=>sum+c.power,0)*(1+p.credits*0.01)*100)/100);
 const winner=scores[0]===scores[1]?null:scores[0]>scores[1]?0:1;
 settleFinishedMatch(r,winner,scores);
}

function finishAuction(r){
  const winner=r.topSeat,price=r.topBid,card=r.cards[r.round];
  if(winner===null||price<1)error('Kazanan teklif yok.');
  if(r.players[winner].team.length>=5)error('Takımında zaten 5 kahraman var.');
  r.players[winner].credits-=price;
  r.players[winner].team.push({...card,cost:price});
  log(r,`${r.players[winner].name} ${card.name} karakterini ${price} krediye kazandı.`);
  r.round++;r.topBid=0;r.topSeat=null;
  advanceRound(r);
}
function error(message,status=400){const e=new Error(message);e.status=status;throw e}
function authorize(body,{allowClosed=false}={}){const r=rooms.get(String(body.code||'').toUpperCase());if(!r)error('Oda bulunamadı.',404);if(!allowClosed)requireRoomOpen(r);const seat=r.players.findIndex(p=>p&&p.token===body.token);if(seat<0||r.players[seat].accountId!==readLogin(body.authToken)?.sub)error('Oyuncu yetkisi geçersiz.',403);return{r,seat}}
async function registerVerifiedDiamondMember(user,provider){
 if(!diamondSignupPolicy.enabled)return;
 if(!database||!databaseReady)error('Üyelik hediyesi geçici olarak kullanılamıyor.',503);
 // Called only after provider verification, before the normal profile upsert.
 // Guest/session-check routes do not invoke this registration hook.
 await registerDiamondMember({database,accountId:user.sub,provider,policy:diamondSignupPolicy});
}
async function rememberDisplayName(user){if(user?.name){try{user.name=assertModeratedText(user.name,{kind:'name'})}catch{user.name='Oyuncu'}}if(user?.sub&&(!database||databaseReady))await friends.register(user.sub,user.name);if(database&&databaseReady&&user?.sub&&user?.name)await database.query('INSERT INTO hero_auction_user_profiles(account_id,display_name) VALUES($1,$2) ON CONFLICT(account_id) DO UPDATE SET display_name=EXCLUDED.display_name,updated_at=NOW()',[user.sub,user.name]);}
const googleAdsReporter=createGoogleAdsReporter();
async function adminApi(url,b,requestContext){
 const user=readLogin(b.authToken);
 if(!user||!ADMIN_GOOGLE_EMAIL||user.email!==ADMIN_GOOGLE_EMAIL||!isOwnerAdmin(user,ADMIN_GOOGLE_EMAIL))error('Yönetici yetkisi gerekli.',403);
 if(!database||!databaseReady)error('Veritabanı kullanılamıyor.',503);
 if(url==='/api/admin/google-ads-report')return googleAdsReporter.read({days:b.days??7});
 if(url==='/api/admin/campaign-funnel'){if(!campaignStorageReady)return {available:false,reason:'storage_unavailable',campaigns:[]};return readCampaignFunnel({database,policy:campaignPolicy,days:b.days??7});}
 if(url==='/api/admin/location-status')return {available:playerLocationsStorageReady&&playerLocationResolver.available,buildDate:playerLocationResolver.buildDate||null,proxyMode:playerLocationResolver.proxyMode||null,location:playerLocationsStorageReady?playerLocationResolver.lookup(requestContext):null};
 if(url==='/api/admin/wallet/credit')return creditAdminWallet({database,user,ownerEmail:ADMIN_GOOGLE_EMAIL,request:b,policy:adminWalletCreditPolicy});
 if(url==='/api/admin/wallet/receipt')return readAdminWalletCreditReceipt({database,user,ownerEmail:ADMIN_GOOGLE_EMAIL,requestId:b.requestId});
 if(url==='/api/admin/economy/status')return paidEntryDrainStatus();
 if(url==='/api/admin/economy/cancellations/preview')return cancellationPreview();
 if(url==='/api/admin/economy/cancellations/execute')return executeCancellations(b,user);
 if(url==='/api/admin/economy/pause'){if(b.paused===false&&cancellationReservations.size)error('Önce bekleyen iptal işlemini doğrulayın.',409);await paidEntryMaintenance.setPaused(b.paused,b.expectedBootId,b.expectedRevision);return paidEntryDrainStatus();}
 if(url==='/api/admin/moderation/list'||url==='/api/admin/moderation/review'){if(!moderationReady)error('Denetim sistemi geçici olarak kullanılamıyor.',503);return url.endsWith('/list')?moderation.adminList(user):moderation.review(user,b)}
 if(url==='/api/admin/daily-sessions')return readDailySessionSummary({database,policy:playerAnalyticsPolicy,days:b.days??7});
 if(url==='/api/admin/session-report')return readAdminSessionReport({database,policy:playerAnalyticsPolicy,request:b,locationsAvailable:playerLocationsStorageReady});
 if(url==='/api/admin/matches')return listAdminMatches({records:matchRecords,request:b});
 if(url==='/api/admin/match'){
  if(b.reportId&&!moderationReady)error('Denetim sistemi geçici olarak kullanılamıyor.',503);
  const report=b.reportId?moderation.adminGet(user,b.reportId):null;
  return readAdminMatch({records:matchRecords,rooms,request:b,report});
 }
 if(url==='/api/admin/list'){
  const search=String(b.search||'').trim().slice(0,100),offset=b.offset??0;
  const activity=b.activity??'all',state=b.state??'all';
  if(!Number.isSafeInteger(offset)||offset<0||offset>100000||!['all','today','week','month'].includes(activity)||!['all','active','banned'].includes(state))error('Geçersiz oyuncu filtresi.',400);
  const rows=await database.query(`SELECT w.account_id,COALESCE(p.display_name,w.account_id) AS display_name,w.gold,COALESCE(a.banned,false) AS banned,COUNT(*) OVER()::int AS total_count
   FROM hero_auction_wallets w LEFT JOIN hero_auction_admin_accounts a ON a.account_id=w.account_id LEFT JOIN hero_auction_user_profiles p ON p.account_id=w.account_id
   WHERE ($1='' OR strpos(lower(w.account_id),lower($1))>0 OR strpos(lower(COALESCE(p.display_name,'')),lower($1))>0)
   AND ($2='all' OR COALESCE(a.banned,false)=($2='banned'))
   AND ${playerAnalyticsStorageReady?`($3='all' OR EXISTS(SELECT 1 FROM hero_auction_player_activity x WHERE x.account_id=w.account_id AND x.last_seen_at>=
    ((date_trunc('day',clock_timestamp() AT TIME ZONE 'Europe/Istanbul') - (CASE $3 WHEN 'week' THEN 6 WHEN 'month' THEN 29 ELSE 0 END)*interval '1 day') AT TIME ZONE 'Europe/Istanbul')))`:`($3='all')`}
   ORDER BY p.display_name NULLS LAST,w.account_id LIMIT 50 OFFSET $4`,[search,state,activity,offset]);
  const ids=rows.rows.map(row=>row.account_id);
  const [balances,creditStorage,analytics]=await Promise.all([
   readAdminWalletBalances(database,ids,adminWalletCreditPolicy),adminWalletCreditStorageReady(database),
   readPlayerAnalytics({database,policy:playerAnalyticsPolicy,accountIds:ids})
  ]);
  const walletCredits=adminWalletCreditView(adminWalletCreditPolicy);
  walletCredits.available=walletCredits.enabled&&creditStorage;
  walletCredits.legacyGoldSetAvailable=true; // Preserve the existing gold workflow independently of new grants.
  for(const currency of ['gold','diamonds','magicDust']){
   if(walletCredits.currencies[currency].available&&(!creditStorage||(currency!=='gold'&&!balances.currencies[currency].available)))walletCredits.currencies[currency]={available:false,reason:'storage_unavailable'};
  }
  const currencyAvailability={gold:{available:true,reason:null},...balances.currencies};
  const accounts=rows.rows.map(row=>{const known=ratings.get(row.account_id)?.name;return {...row,...balances.byAccount[row.account_id],currencyAvailability,analytics:analytics.accounts[row.account_id]??null,display_name:row.display_name===row.account_id&&known&&known!=='Oyuncu'?known:row.display_name}});
  return {accounts,pagination:{offset,limit:50,total:rows.rows[0]?.total_count??0,hasMore:offset+accounts.length<(rows.rows[0]?.total_count??0)},viewer:{accountId:user.sub},walletCredits,playerAnalytics:{enabled:analytics.enabled,available:analytics.available,retentionDays:analytics.retentionDays}};
 }
 if(url==='/api/admin/history'){
  const rows=await database.query('SELECT account_id,action,old_gold,new_gold,created_at FROM hero_auction_admin_audit ORDER BY id DESC LIMIT 100');
  const creditsAvailable=await adminWalletCreditStorageReady(database);
  const credits=creditsAvailable?(await readAdminWalletCredits({database,user,ownerEmail:ADMIN_GOOGLE_EMAIL})).credits:[];
  return {history:rows.rows,credits,creditsAvailable};
 }
 if(url==='/api/admin/gold'||url==='/api/admin/ban'){
  const id=String(b.accountId||'').trim();
  if(!id||id.length>150)error('Geçersiz hesap.',400);if(url==='/api/admin/ban'&&id===user.sub)error('Yönetici kendi hesabını askıya alamaz.',400);
  const client=await database.connect();
  try{
   await client.query('BEGIN');
   const old=await client.query('SELECT gold FROM hero_auction_wallets WHERE account_id=$1 FOR UPDATE',[id]);
   if(!old.rowCount)error('Hesap bulunamadı.',404);
   const oldGold=Number(old.rows[0].gold);
   let gold=oldGold,action='';
   if(url==='/api/admin/gold'){
    if(b.expectedGold!==undefined&&(!Number.isSafeInteger(b.expectedGold)||b.expectedGold!==oldGold))error('Bakiye değişti. Oyuncuyu yenileyip işlemi tekrar inceleyin.',409);
    gold=b.gold;
    if(!Number.isSafeInteger(gold)||gold<0||gold>100000000)error('Geçersiz altın miktarı.',400);
    await client.query('UPDATE hero_auction_wallets SET gold=$2 WHERE account_id=$1',[id,gold]);
    action='gold';
   }else{
    if(typeof b.banned!=='boolean')error('Geçersiz işlem.',400);
    await client.query('INSERT INTO hero_auction_admin_accounts(account_id,banned) VALUES($1,$2) ON CONFLICT(account_id) DO UPDATE SET banned=$2',[id,b.banned]);
    action=b.banned?'ban':'unban';
   }
   await client.query('INSERT INTO hero_auction_admin_audit(account_id,actor_id,action,old_gold,new_gold) VALUES($1,$2,$3,$4,$5)',[id,user.sub,action,oldGold,gold]);
   await client.query('COMMIT');
   return {ok:true,gold,action};
  }catch(e){await client.query('ROLLBACK').catch(()=>{});throw e}finally{client.release()}
 }
 error('Bilinmeyen işlem.',404);
}
function sameSeat(a,b){return !!a&&!!b&&a.code===b.code&&a.created===b.created&&a.matchNumber===b.matchNumber&&a.seat===b.seat}
function seatRoom(pointer){const r=pointer&&rooms.get(pointer.code);return r&&r.created===pointer.created&&(r.matchNumber||1)===pointer.matchNumber?r:null}
function seatUnsettled(pointer){if(pointer?.ambiguous)return true;const r=seatRoom(pointer);return !!r&&(r.phase==='auction'||(r.phase==='finished'&&!r.matchSettled))}
function inviteCanJoin(invite){if(moderation.blocked(invite.from,invite.to))return false;const current=activeSeats.get(invite.to);return !seatUnsettled(invite.source)&&!seatUnsettled(current)}
function validInviteRoom(invite){const r=rooms.get(invite.code);return r&&!r.idleClosed&&!idleRoomJobs.has(r.code)&&r.created===invite.created&&r.phase==='waiting'&&r.mode==='friend'&&r.players[0]?.accountId===invite.from&&!r.players[1]&&activeSeats.get(invite.from)?.code===r.code&&activeSeats.get(invite.from)?.created===r.created?r:null}
function invitationView(account){
 const view=i=>{
  // Older persisted invitations predate the snapshot. Never borrow settings from a reused code.
  const source=rooms.get(i.code);
  const seriesLength=source?.created===i.created?normalizeSeriesLength(source?.seriesLength,1):i.seriesLength;
  const entry={id:i.id,seriesLength,from:friends.publicPlayer(i.from),to:friends.publicPlayer(i.to),code:i.code,status:i.status,expiresAt:i.expiresAt,...(i.reason?{reason:i.reason}:{})};
  if(i.to===account&&i.status==='joined'&&!i.delivered){const r=rooms.get(i.code);if(r&&r.created===i.created&&r.players[1]?.accountId===account&&r.players[1]?.token===i.joinedToken&&sameSeat(activeSeats.get(account),{code:r.code,created:r.created,matchNumber:r.matchNumber||1,seat:1})&&roomPresence.canAutoReturn(r,1)){entry.token=i.joinedToken;entry.room=publicRoom(r,1)}else{entry.status='failed';entry.reason='Davet edilen maç artık kullanılamıyor.'}}
  return entry};
 const all=[...roomInvites.items.values()];return{incoming:all.filter(i=>i.to===account).map(view),outgoing:all.filter(i=>i.from===account).map(view)};
}
function applyInvitationReceipt(invite,receipt){
 Object.assign(invite,receipt.invite);
 const r=rooms.get(receipt.room.code);
 if(r&&(idleRoomJobs.has(r.code)||r.idleClosed))return false;
 if(r&&r.created===receipt.room.created){
  // Recovery must never rewind an auction that has progressed since its receipt.
  if(r.phase==='waiting'&&!r.players[1])Object.assign(r,preserveCommanderSelectionCapability(r,receipt.room));
  if(r.players[1]?.token===receipt.invite.joinedToken&&r.players[1]?.accountId===invite.to){const current=activeSeats.get(invite.to),target={code:r.code,created:r.created,matchNumber:r.matchNumber||1,seat:1};if(current===undefined||sameSeat(current,invite.source)||sameSeat(current,target)||(!current&&!invite.source))activeSeats.set(invite.to,target);publish(r)}
 }
 return true;
}
async function commitInvitationJoin(invite,r,user){
 requireRoomOpen(r);
 if(paidEntryMaintenance.isPaused()){
  if(database&&databaseReady){const existing=await database.query('SELECT state FROM hero_auction_invite_joins WHERE invite_id=$1',[invite.id]);if(existing.rows[0])return applyInvitationReceipt(invite,existing.rows[0].state);}
  return false;
 }
 requireVictoryChestStorage();requireVictoryChestProgression([invite.from,invite.to]);
 // Reserve before awaiting DB: normal /join cannot pass its existing joinPending check.
 if(r.joinPending&&!r.inviteUncertain)return false;
 const finishAdmission=paidEntryMaintenance.beginAdmission();
 r.joinPending=true;r.inviteJoining=true;
 const before={...invite},beforeSeat=activeSeats.get(user.sub);const joined=structuredClone(r);delete joined.inviteJoining;delete joined.joinPending;
 const t=token();joined.entryPaid=true;joined.players[1]={name:user.name,token:t,accountId:user.sub,credits:20,team:[]};joined.phase='auction';joined.auctionStarted=true;initializeRoomActivity(joined);recordRoomAction(joined,{action:'join',seat:1});joined.turn=0;joined.deadline=Date.now()+20000;
 log(joined,`Oyun başladı. 1. kart için açılış: ${joined.players[0].name}`);
 let client,commitIssued=false,keepReserved=false;
 const restoreReceipt=receipt=>applyInvitationReceipt(invite,receipt);
 try{
  await roomFlushes.get(r.code);
  invite.status='joined';invite.joinedToken=t;activeSeats.set(user.sub,{code:r.code,created:r.created,matchNumber:r.matchNumber||1,seat:1});
  if(previewGuestMode&&!databaseReady){await chargeEntry([invite.from,invite.to],invite.id)}
  else{
   if(!database||!databaseReady)error('Altın sistemi şu anda kullanılamıyor.',503);
   client=await database.connect();await client.query('BEGIN');
   const receipt={invite:{...invite},room:joined};
   const inserted=await client.query('INSERT INTO hero_auction_invite_joins(invite_id,state) VALUES($1,$2) ON CONFLICT DO NOTHING RETURNING invite_id',[invite.id,JSON.stringify(receipt)]);
   if(!inserted.rowCount){const existing=await client.query('SELECT state FROM hero_auction_invite_joins WHERE invite_id=$1',[invite.id]);await client.query('ROLLBACK');return restoreReceipt(existing.rows[0].state)}
   // Wallet debit, durable room tokens, and invitation receipt are one commit.
   // A lost response/restart restores joined status instead of charging again.
   for(const id of [invite.from,invite.to].sort()){
    await client.query('INSERT INTO hero_auction_wallets(account_id,gold) VALUES($1,500) ON CONFLICT DO NOTHING',[id]);
    const paid=await client.query('UPDATE hero_auction_wallets SET gold=gold-50 WHERE account_id=$1 AND gold>=50 RETURNING gold',[id]);if(!paid.rowCount)error('Maça katılmak için en az 50 altın gerekli.');
   }
   await client.query('INSERT INTO hero_auction_rooms(code,state,updated_at) VALUES($1,$2,NOW()) ON CONFLICT(code) DO UPDATE SET state=EXCLUDED.state,updated_at=NOW()',[r.code,JSON.stringify(joined)]);
   await client.query('INSERT INTO hero_auction_social(id,state) VALUES($1,$2) ON CONFLICT(id) DO UPDATE SET state=$2',['global',JSON.stringify({ratings:[...ratings],matches:[...matchRecords],friendships:friends.snapshot(),roomInvites:roomInvites.snapshot(),activeSeats:[...activeSeats]})]);
   commitIssued=true;await client.query('COMMIT');
  }
  Object.assign(r,preserveCommanderSelectionCapability(r,joined));publish(r);return true;
 }catch(e){
  if(client)await client.query('ROLLBACK').catch(()=>{});
  if(commitIssued||r.inviteUncertain){
   try{const found=await database.query('SELECT state FROM hero_auction_invite_joins WHERE invite_id=$1',[invite.id]);if(found.rows[0])return restoreReceipt(found.rows[0].state)}catch{keepReserved=true;r.inviteUncertain=true;e.uncertain=true}
  }
  for(const key of Object.keys(invite))delete invite[key];Object.assign(invite,before);if(beforeSeat!==undefined)activeSeats.set(user.sub,beforeSeat);else activeSeats.delete(user.sub);throw e;
 }finally{client?.release();if(!keepReserved){delete r.inviteJoining;delete r.joinPending;delete r.inviteUncertain}finishAdmission();}

}
async function invitationApi(url,b){
 const user=readLogin(b.authToken);if(database&&!databaseReady)error('Arkadaş sistemi geçici olarak kullanılamıyor.',503);
 await friends.register(user.sub,user.name);
 return friends.afterMutations(async()=>{
  requireModerationForInteraction(moderationReady,url);
  const before=roomInvites.snapshot();let joined=false;
  try{
   // Resolve any uncertain previous commit before allowing cancellation or another debit.
   for(const i of roomInvites.items.values())if(i.status==='queued'&&(i.to===user.sub||i.from===user.sub)){
    if(database&&databaseReady){const receipt=await database.query('SELECT state FROM hero_auction_invite_joins WHERE invite_id=$1',[i.id]);if(receipt.rows[0]){joined=applyInvitationReceipt(i,receipt.rows[0].state);continue}}
    const r=rooms.get(i.code);if(r?.inviteUncertain){if(i.to!==user.sub)error('Davet işlemi doğrulanıyor. Biraz sonra tekrar dene.',503);joined=await commitInvitationJoin(i,r,user);}
   }
   roomInvites.prune(i=>i.status==='queued'&&(rooms.get(i.code)?.inviteUncertain||![i.from,i.to].includes(user.sub)));
   for(const i of roomInvites.items.values())if(roomInvites.pending(i)&&(i.to===user.sub||i.from===user.sub)&&(moderation.blocked(i.from,i.to)||!friends.accepted(i.from,i.to)||!validInviteRoom(i))){i.status='failed';i.reason='Davet odası artık açık değil veya arkadaşlık sona erdi.'}
   if(url==='/api/friend/invite'){
    const {r,seat}=authorize(b);const other=friends.accountFor(b.playerId);
    if(seat!==0||r.phase!=='waiting'||r.mode!=='friend'||r.players[1]||r.joinPending||activeSeats.get(user.sub)?.code!==r.code||activeSeats.get(user.sub)?.created!==r.created)error('Davet için boş bir oda oluştur.',409);
    if(!other||moderation.blocked(user.sub,other)||!friends.accepted(user.sub,other))error('Yalnızca arkadaşlarını davet edebilirsin.',403);
    roomInvites.create(user.sub,other,r);
   }else if(url==='/api/friend/invite/respond'){
    const item=roomInvites.items.get(String(b.inviteId));
    if(b.response==='accept'&&item?.status==='pending'){
     if(activeSeats.get(user.sub)?.ambiguous)error('Birden fazla eski aktif odan var. Davet şu anda işlenemiyor.',409);
     if(b.expectedCost!==50)error('Davet için 50 altın giriş ücretini onayla.',400);
     if(b.sourceCode||b.sourceToken){const {r,seat}=authorize({...b,code:b.sourceCode,token:b.sourceToken});const pointer=activeSeats.get(user.sub);if(!pointer||pointer.code!==r.code||pointer.created!==r.created||pointer.seat!==seat)error('Aktif odan değişti. Daveti yeniden aç.',409)}
     item.source=activeSeats.get(user.sub)?{...activeSeats.get(user.sub)}:null;
    }
    roomInvites.respond(user.sub,b.inviteId,b.response,b.consent);
   }
   else if(url==='/api/friend/invite/cancel')roomInvites.cancel(user.sub,b.inviteId);
   else if(url==='/api/friend/invite/ack'){const item=roomInvites.items.get(String(b.inviteId));if(!item||item.to!==user.sub||item.status!=='joined')error('Davet bulunamadı.',404);item.delivered=true}
   // Only the recipient's authenticated request can deliver its room credential.
   const queued=[...roomInvites.items.values()].find(i=>i.to===user.sub&&i.status==='queued');
   if(queued&&inviteCanJoin(queued)){
    const r=validInviteRoom(queued);
    if(r){try{joined=await commitInvitationJoin(queued,r,user)}catch(e){if(e.uncertain)throw e;queued.status='failed';queued.reason=e.status?e.message:'Davete katılma işlemi tamamlanamadı.'}}
   }
   if(JSON.stringify(before)!==JSON.stringify(roomInvites.snapshot())){if(joined)await saveSocial(true).catch(e=>console.error('Invitation receipt persistence:',e.message));else await saveSocial(true);}
   if(joined){const pointer=activeSeats.get(user.sub),room=pointer&&rooms.get(pointer.code);if(room){auctionAdmissions.add(room);try{await refreshAuctionCommanders(room);if(room.phase==='auction'&&room.round===0&&!room.topBid)room.deadline=Date.now()+20000;publish(room)}finally{auctionAdmissions.delete(room)}}}
   return invitationView(user.sub);
  }catch(e){if(!joined&&!e.uncertain)roomInvites.restore(before);throw e}
 });
}
async function api(url,b,requestContext){
 const requested=rooms.get(String(b.code||'').toUpperCase());
 if(requested){if(!['/api/state','/api/room/detach'].includes(url))requireRoomOpen(requested);roomRequestFlights.set(requested,(roomRequestFlights.get(requested)||0)+1);}
 try{
  // Automatic navigation must check absence before a state poll refreshes presence.
  // Ordinary state/result reads and settlement remain available to connected players.
  if(b.automaticReturn===true&&(url==='/api/room/current'||url==='/api/state')){
   const user=readLogin(b.authToken);if(!user)error('Odaya erişmek için giriş yapmalısın.',401);
   const pointer=activeSeats.get(user.sub);
   if(pointer?.detached)return{room:null,returnExpired:true};
   const found=resolveAccountRoom({accountId:user.sub,pointer,rooms});
   if(url==='/api/room/current'){
    if(found&&!roomPresence.canAutoReturn(found.room,found.seat))return{room:null,returnExpired:true};
   }else{
    const {r,seat}=authorize(b,{allowClosed:true});
    if((found&&found.room!==r)||!roomPresence.canAutoReturn(r,seat))return{room:null,returnExpired:true};
   }
  }
  // Latch a capable seat before any awaited work can race an old Ready request.
  if(url==='/api/room/current'&&requestContext){const user=readLogin(b.authToken);if(user){const found=resolveAccountRoom({accountId:user.sub,pointer:activeSeats.get(user.sub),rooms});if(found)noteCommanderSelectionClient(found.room,found.seat,requestContext,{body:b});}}
  if(requested&&requestContext){const user=readLogin(b.authToken),seat=requested.players.findIndex(p=>p&&p.token===b.token&&p.accountId===user?.sub);if(seat>=0)noteCommanderSelectionClient(requested,seat,requestContext,{body:b});}
  const result=await apiInner(url,b,requestContext);
  const room=result?.room&&rooms.get(result.room.code)||requested;
  if(room&&requestContext){const user=readLogin(b.authToken),seat=room.players.findIndex(p=>p?.accountId===user?.sub);if(seat>=0)noteCommanderSelectionClient(room,seat,requestContext,{body:b});}
  const action=({'/api/create':'create','/api/join':'join','/api/match':'match','/api/bot':'bot','/api/bot-accept':'bot-accept','/api/rematch':'rematch','/api/bid':'bid','/api/pass':'pass','/api/chat':'chat','/api/friend/invite':'invite'})[url];
  if(room&&(action||url==='/api/state')&&!room.idleClosed&&!idleRoomJobs.has(room.code)){const user=readLogin(b.authToken),seat=room.players.findIndex(p=>p?.accountId===user?.sub);if(seat>=0)roomPresence.touch(room,seat,Date.now(),Boolean(action)||b.foreground===true&&!b.automaticReturn);}
  if(room&&action&&!room.idleClosed&&!room.matchSettled&&!idleRoomJobs.has(room.code)){const user=readLogin(b.authToken),seat=room.players.findIndex(p=>p?.accountId===user?.sub);if(recordRoomAction(room,{action,seat}))markRoom(room);}
  return result;
 }finally{if(requested){const n=(roomRequestFlights.get(requested)||1)-1;if(n)roomRequestFlights.set(requested,n);else roomRequestFlights.delete(requested);}}
}
async function apiInner(url,b,requestContext){
 requireModerationForInteraction(moderationReady,url);
 if(url.startsWith('/api/moderation/'))return moderationApi(url,b);
 const entryRoutes=['/api/create','/api/join','/api/match','/api/bot','/api/bot-accept','/api/rematch'];
 if(!entryRoutes.includes(url)&&url!=='/api/room/detach'){
  const commanderRoute=['/api/commander/get','/api/commander/select','/api/commander/change','/api/commander/upgrade'].includes(url);
  // Preflight diamond reads BEFORE gold-only selection/change can commit. A
  // missing unapplied schema must not turn a successful mutation into a 503.
  let diamonds=null,magicDust=null;
  if(commanderRoute&&diamondPolicy.enabled){
   const user=readLogin(b.authToken);if(!user)error('Odaya erişmek için giriş yapmalısın.',401);
   diamonds=database&&databaseReady?await readDiamondBalance(database,user.sub):0;
  }
  if(commanderRoute&&magicDustPolicy.enabled){const user=readLogin(b.authToken);if(!user)error('Giriş gerekli.',401);if(!database||!databaseReady)error('Büyü tozu altyapısı kullanılamıyor.',503);magicDust=await readMagicDustBalance(database,user.sub);}
  const result=await apiAction(url,b,requestContext);
  if(commanderRoute){
   result.changeCost=COMMANDER_CHANGE_COST;
   if(['/api/commander/select','/api/commander/change'].includes(url))updateAuctionCommandersForAccount(readLogin(b.authToken).sub,result.profile);
   const exchange=diamondExchangeView(diamondExchangePolicy);
   const welcomeBonus={enabled:diamondSignupPolicy.enabled,amount:10,eligibleProviders:['google']};
   if(result.progression)return{...result,exchange,progression:{...result.progression,welcomeBonus}}; // Already constructed under transaction locks.
   return{...result,diamonds,magicDust,exchange,progression:{...commanderProgression(result.profile||(b.developmentOnly===true?createCommanderProfile('attack'):null),{gold:result.gold,diamonds,magicDust},diamondPolicy,magicDustPolicy),welcomeBonus}};
  }
  return result;
 }
 const user=readLogin(b.authToken);if(!user)error('Odaya erişmek için giriş yapmalısın.',401);
 await friends.register(user.sub,user.name);
 return friends.afterMutations(async()=>{
  const paidRoute=['/api/join','/api/match','/api/bot','/api/bot-accept','/api/rematch'].includes(url);
  const finishAdmission=paidRoute?paidEntryMaintenance.beginAdmission():null;
  try{
  requireModerationForInteraction(moderationReady,url);
  if([...roomInvites.items.values()].some(i=>[i.from,i.to].includes(user.sub)&&i.status==='queued'&&rooms.get(i.code)?.inviteUncertain))error('Davet işlemi doğrulanıyor. Biraz sonra tekrar dene.',503);
  if([...roomInvites.items.values()].some(i=>i.to===user.sub&&i.status==='joined'&&!i.delivered&&activeSeats.get(user.sub)?.code===i.code&&activeSeats.get(user.sub)?.created===i.created&&rooms.has(i.code)&&roomPresence.canAutoReturn(rooms.get(i.code),1)))error('Davet odasına geçiş tamamlanıyor. Biraz sonra tekrar dene.',409);
  if(url==='/api/room/detach'){
   // A terminal timeout result must still let its authenticated owner leave the
   // result screen. Pending decisions remain protected and no settlement changes.
   const {r,seat}=authorize(b,{allowClosed:true});if(!r.idleClosed||idleRoomJobs.has(r.code))requireRoomOpen(r);
   roomPresence.leave(r,seat);const pointer=activeSeats.get(user.sub),beforeInvites=roomInvites.snapshot();
   if(['matching','bot_offer'].includes(r.phase)){waiting.delete(r.code);r.phase='cancelled';r.deadline=null;publish(r);}
   if(pointer?.code===r.code&&pointer.created===r.created&&pointer.seat===seat)activeSeats.set(user.sub,{detached:true,at:Date.now()});
   for(const i of roomInvites.items.values())if(i.from===user.sub&&i.code===r.code&&i.created===r.created&&roomInvites.pending(i))i.status='cancelled';
   try{await saveSocial(true)}catch(e){if(pointer===undefined)activeSeats.delete(user.sub);else activeSeats.set(user.sub,pointer);roomInvites.restore(beforeInvites);throw e}return{ok:true};
  }
  if([...roomInvites.items.values()].some(i=>i.to===user.sub&&i.status==='queued'&&i.expiresAt>Date.now()))error('Önce kabul ettiğin daveti tamamla veya iptal et.',409);
  if(url==='/api/rematch'){const {r}=authorize(b);if(moderation.blocked(r.players[0]?.accountId,r.players[1]?.accountId))error('Bu oyuncuyla etkileşim kullanılamıyor.',403);if(r.players.some(p=>[...roomInvites.items.values()].some(i=>i.to===p?.accountId&&i.status==='queued'&&i.expiresAt>Date.now())))error('Bir oyuncu kabul ettiği daveti bekliyor.',409)}
  requireVictoryChestProgression([user.sub]);
  const result=await apiAction(url,b,requestContext);
  const r=result.room&&rooms.get(result.room.code);if(r&&['/api/create','/api/join','/api/match','/api/bot','/api/bot-accept','/api/rematch'].includes(url)){const seat=r.players.findIndex(p=>p?.accountId===user.sub);if(seat>=0)activeSeats.set(user.sub,{code:r.code,created:r.created,matchNumber:r.matchNumber||1,seat});
   if(url==='/api/rematch')r.players.forEach((p,index)=>{if(p?.accountId&&activeSeats.get(p.accountId)?.code===r.code)activeSeats.set(p.accountId,{code:r.code,created:r.created,matchNumber:r.matchNumber||1,seat:index})});
   // Keep the match response successful if the secondary pointer write fails.
   // The room itself remains the source of truth for bootstrap recovery.
   await saveSocial(true).catch(e=>console.error('Current room persistence:',e.message));
  }
  return result;
  }finally{finishAdmission?.();}
 });
}
async function apiAction(url,b,requestContext){if(url.startsWith('/api/admin/'))return adminApi(url,b,requestContext);if(url==='/api/auth/check'){const user=readLogin(b.authToken);if(!user)error('Oturumun sona erdi. Yeniden giriş yap.',401);await rememberDisplayName(user);return{user:{sub:user.sub,name:user.name,provider:user.provider},gold:await goldBalance(user.sub)}}if(url==='/api/auth/crazygames'){const user=await verifyCrazyGamesToken(b.credential);user.provider='crazygames';await rememberDisplayName(user);for(const r of rooms.values()){if(idleRoomJobs.has(r.code)||r.idleClosed)continue;let changed=false;for(const p of r.players){if(p?.accountId===user.sub&&p.name!==user.name){p.name=user.name;changed=true}}if(changed)publish(r)}return{user,authToken:signLogin(user),gold:await goldBalance(user.sub)}}if(url==='/api/auth/guest'){const name=assertModeratedText(b.name||'Oyuncu',{kind:'name'});const user={sub:'guest:'+crypto.randomUUID(),name,provider:'guest'};await rememberDisplayName(user);return{user:{sub:user.sub,name,provider:user.provider},authToken:signLogin(user),gold:await goldBalance(user.sub)}}
if(!url.startsWith('/api/auth/')){const user=readLogin(b.authToken);if(!user)error('Odaya erişmek için giriş yapmalısın.',401);if(databaseReady){const block=await database.query('SELECT banned FROM hero_auction_admin_accounts WHERE account_id=$1',[user.sub]);if(block.rows[0]?.banned)error('Hesap askıya alınmıştır.',403)}}
if(url==='/api/commander-campaign/progress'){
 const user=readLogin(b.authToken);
 if(user.provider!=='google')error('Sefer ödülleri için Google hesabıyla giriş yapmalısın.',403);
 if(!commanderCampaignAvailable())error('Sefer henüz kullanılamıyor.',503);
 return campaignProgress(database,user.sub);
}
if(url==='/api/room/current'){const found=resolveAccountRoom({accountId:readLogin(b.authToken).sub,pointer:activeSeats.get(readLogin(b.authToken).sub),rooms});return found?{token:found.room.players[found.seat].token,room:publicRoom(found.room,found.seat),resumeStage:found.stage}:{room:null};}
if(url.startsWith('/api/campaign/')){
 if(!campaignPolicy.enabled||!campaignStorageReady||!database||!databaseReady)error('Kampanya ölçümü etkin değil.',503);
 const identity=readLogin(b.authToken);
 if(url==='/api/campaign/attribute')return attributeCampaign({database,policy:campaignPolicy,identity,request:{campaignId:b.campaignId}});
 if(url==='/api/campaign/event')return recordCampaignIntro({database,policy:campaignPolicy,identity,request:{event:b.event}});
 error('Bilinmeyen işlem.',404);
}
if(url.startsWith('/api/player-sessions/')){
 const event=url.slice('/api/player-sessions/'.length);
 if(!['start','heartbeat','end'].includes(event))error('Bilinmeyen işlem.',404);
 if(!playerAnalyticsPolicy.enabled||!playerAnalyticsStorageReady||!database||!databaseReady)error('Oturum ölçümü etkin değil.',503);
 // Identity and approximate location are server-derived; client geo/IP fields are ignored.
 return recordPlayerSession({database,identity:readLogin(b.authToken),policy:playerAnalyticsPolicy,location:event==='start'&&playerLocationsStorageReady?playerLocationResolver.lookup(requestContext):null,request:{sessionId:b.sessionId,sequence:b.sequence,event,foreground:b.foreground,reset:b.reset===true,source:b.source,platform:b.platform,device:b.device}});
}
if(b.code&&url!=='/api/state'){const selectedRoom=rooms.get(String(b.code).toUpperCase());if(selectedRoom&&(isCancellationReserved(selectedRoom)||idleRoomJobs.has(selectedRoom.code)||selectedRoom.idleClosed))error('Bu maçın iptal işlemi doğrulanıyor.',503);}
if(url==='/api/store/status'){
 const user=readLogin(b.authToken),storageReady=!!database&&databaseReady;
 // Capability/status reads never create a wallet, streak or reward receipt.
 const gold=storageReady?Number((await database.query('SELECT gold FROM hero_auction_wallets WHERE account_id=$1',[user.sub])).rows[0]?.gold):previewGuestMode?previewGuestWallets.get(user.sub):null;
 const diamonds=diamondPolicy.enabled&&storageReady?await readDiamondBalance(database,user.sub):null;
 const exchange=diamondExchangeView(diamondExchangePolicy);
 return{gold:Number.isSafeInteger(gold)?gold:null,diamonds,diamondsEnabled:diamondPolicy.enabled,
  purchase:{available:false,reason:'provider_not_configured'},
  rewardedAds:await rewardedAdStatus(user.sub),
  exchange:storageReady?exchange:{...exchange,available:false,reason:exchange.enabled?'storage_unavailable':exchange.reason},
  loginRewards:await readLoginRewardStatus({database:storageReady?database:null,identity:user,policy:loginRewardPolicy})};
}
if(url==='/api/login-rewards/claim'){
 return claimLoginReward({database:database&&databaseReady?database:null,identity:readLogin(b.authToken),policy:loginRewardPolicy,request:{rewardDate:b.rewardDate}});
}
if(url==='/api/diamonds/exchange'){
 const user=readLogin(b.authToken);
 if(!diamondPolicy.enabled||!diamondExchangePolicy.enabled)error('Elmas-altın dönüşümü etkin değil.',503);
 if(!database||!databaseReady)error('Elmas-altın dönüşümü geçici olarak kullanılamıyor.',503);
 return exchangeDiamondsForGold({database,accountId:user.sub,request:b,policy:diamondExchangePolicy});
}
if(previewGuestMode&&url==='/api/commander/get'){
 const user=readLogin(b.authToken);
 return {profile:previewCommanderProfiles.get(user.sub)||null,gold:await goldBalance(user.sub)};
}
if(previewGuestMode&&url==='/api/commander/select'){
 const user=readLogin(b.authToken);
 if(previewCommanderProfiles.has(user.sub))error('Komutanın zaten seçilmiş.',409);
 const profile=createCommanderProfile(String(b.commanderId||''));
 previewCommanderProfiles.set(user.sub,profile);
 return {profile,gold:await goldBalance(user.sub)};
}
if(previewGuestMode&&url==='/api/commander/change'){
 const user=readLogin(b.authToken);
 if(!previewCommanderProfiles.has(user.sub))error('Önce komutan seçmelisin.',409);
 const commanderId=String(b.commanderId||'');
 if(!resolveCommander(commanderId))error('Geçersiz komutan.',400);
 const old=previewCommanderProfiles.get(user.sub);
 const profile={commanderId,levels:{...old.levels}};
 previewCommanderProfiles.set(user.sub,profile);
 return {profile,gold:await goldBalance(user.sub),cost:0};
}
if(url==='/api/commander/get'){
 const user=readLogin(b.authToken);
 if(!database||!databaseReady)error('Komutan sistemi geçici olarak kullanılamıyor.',503);
 const found=await database.query('SELECT profile FROM hero_auction_commanders WHERE account_id=$1',[user.sub]);
 return{profile:found.rows[0]?.profile||null,gold:await goldBalance(user.sub)};
}
if(url==='/api/commander/select'){
 const user=readLogin(b.authToken);
 if(!database||!databaseReady)error('Komutan sistemi geçici olarak kullanılamıyor.',503);
 const profile=createCommanderProfile(String(b.commanderId||''));
 const result=await database.query('INSERT INTO hero_auction_commanders(account_id,profile) VALUES($1,$2::jsonb) ON CONFLICT(account_id) DO NOTHING RETURNING profile',[user.sub,JSON.stringify(profile)]);
 if(!result.rows.length)error('Komutanın zaten seçilmiş. Değiştirilemez.',409);
 return{profile:result.rows[0].profile,gold:await goldBalance(user.sub)};
}
if(url==='/api/commander/change'){
 const user=readLogin(b.authToken);
 if(!database||!databaseReady)error('Komutan sistemi geçici olarak kullanılamıyor.',503);
 const newCommanderId=String(b.commanderId||'');
 if(!resolveCommander(newCommanderId))error('Geçersiz komutan.',400);
 const client=await database.connect();
 try{
  await client.query('BEGIN');
  const existing=await client.query('SELECT profile FROM hero_auction_commanders WHERE account_id=$1 FOR UPDATE',[user.sub]);
  if(!existing.rows.length)error('Önce bir komutan seçmelisin.',409);
  const profile=validateCommanderProfile(existing.rows[0].profile);
  if(profile.commanderId===newCommanderId)error('Bu komutan zaten seçili.',409);
  // Changing the preferred commander is free; only upgrades spend currency.
  const changed={commanderId:newCommanderId,levels:{...profile.levels}};
  await client.query('UPDATE hero_auction_commanders SET profile=$2::jsonb,updated_at=NOW() WHERE account_id=$1',[user.sub,JSON.stringify(changed)]);
  // Stay on this transaction's connection; a second pool read could deadlock
  // concurrent switches and must not fail after the preference has committed.
  await client.query('INSERT INTO hero_auction_wallets(account_id,gold) VALUES($1,500) ON CONFLICT DO NOTHING',[user.sub]);
  const wallet=await client.query('SELECT gold FROM hero_auction_wallets WHERE account_id=$1',[user.sub]);
  const gold=Number(wallet.rows[0]?.gold||0);
  await client.query('COMMIT');
  return{profile:changed,gold,cost:0};
 }catch(e){await client.query('ROLLBACK');throw e}finally{client.release()}
}
if(url==='/api/commander/upgrade'){
 const user=readLogin(b.authToken);
 if(!database||!databaseReady)error('Komutan sistemi geçici olarak kullanılamıyor.',503);
 if(diamondPolicy.enabled)return upgradeCommanderWithDiamonds({database,accountId:user.sub,request:b,policy:diamondPolicy,magicDustPolicy});
 const stat=String(b.stat||'');
 if(!COMMANDER_STATS.includes(stat))error('Geçersiz geliştirme alanı.',400);
 const client=await database.connect();
 try{
  await client.query('BEGIN');
  if(b.developmentOnly===true)await client.query('INSERT INTO hero_auction_commanders(account_id,profile) VALUES($1,$2::jsonb) ON CONFLICT(account_id) DO NOTHING',[user.sub,JSON.stringify(createCommanderProfile('attack'))]);
  const existing=await client.query('SELECT profile FROM hero_auction_commanders WHERE account_id=$1 FOR UPDATE',[user.sub]);
  if(!existing.rows.length)error('Önce komutan seçmelisin.',409);
  const profile=validateCommanderProfile(existing.rows[0].profile);
  if((b.developmentOnly!==true&&b.commanderId!==undefined&&b.commanderId!==profile.commanderId)||(b.expectedCurrentLevel!==undefined&&b.expectedCurrentLevel!==profile.levels[stat]))error('Komutan seviyesi değişti. Profili yenileyip tekrar dene.',409);
  if(profile.levels[stat]>=commanderLevelCap(profile.commanderId,stat))error('Bu dal maksimum seviyede.',409);
  const cost=commanderUpgradeCost(profile.levels[stat]);
  const wallet=await client.query('UPDATE hero_auction_wallets SET gold=gold-$2 WHERE account_id=$1 AND gold >= $2 RETURNING gold',[user.sub,cost]);
  if(!wallet.rows.length)error('Yetersiz altın.',409);
  const upgraded=previewCommanderUpgrade(profile,stat,cost).profile;
  await client.query('UPDATE hero_auction_commanders SET profile=$2::jsonb,updated_at=NOW() WHERE account_id=$1',[user.sub,JSON.stringify(upgraded)]);
  await client.query('COMMIT');
  return{profile:upgraded,gold:Number(wallet.rows[0].gold),cost};
 }catch(e){await client.query('ROLLBACK');throw e}finally{client.release()}
}
if(url==='/api/profile'){const u=readLogin(b.authToken);return{profile:{...profileOf(u.sub),name:u.name},history:[...matchRecords.values()].filter(m=>m.participants.some(p=>p.id===u.sub)).reverse().slice(0,20)}}
if(url==='/api/leaderboard'){return{players:[...ratings.entries()].map(([id,p])=>({playerId:friends.playerId(id),...profileOf(id)})).sort((a,b)=>b.rating-a.rating).slice(0,30)}}
if(['/api/friend/invite','/api/friend/invite/respond','/api/friend/invite/cancel','/api/friend/invite/ack','/api/friend/invitations'].includes(url))return invitationApi(url,b);
if(url==='/api/friends'||url.startsWith('/api/friend/')||url==='/api/friends/presence'){
 const u=readLogin(b.authToken);
 if(database&&!databaseReady)error('Arkadaş sistemi geçici olarak kullanılamıyor.',503);
 await friends.register(u.sub,u.name);
 if(url==='/api/friends'){const state=friends.state(u.sub);for(const key of ['friends','incoming','outgoing'])state[key]=state[key].filter(p=>!moderation.blocked(u.sub,friends.accountFor(p.playerId)));return{...state,persistent:Boolean(databaseReady),guest:u.sub.startsWith('guest:')};}
 if(url==='/api/friends/presence')return friends.heartbeat(u.sub,b.sessionId,b.online);
 const action=url.slice('/api/friend/'.length);
 return await friends.action(u.sub,action,b.playerId);
}
if(url==='/api/spectate/list'){return{matches:[...rooms.values()].filter(r=>r.phase==='auction'&&r.mode!=='bot'&&!r.players.some(p=>moderation.blocked(readLogin(b.authToken).sub,p?.accountId))).map(r=>({code:r.code,universe:r.universe,round:r.round,players:r.players.map(p=>p?.name||'Bekleniyor')})).slice(0,30)}}
if(url==='/api/spectate'){const r=rooms.get(String(b.code||''));if(!r||r.phase!=='auction'||r.mode==='bot'||r.players.some(p=>moderation.blocked(readLogin(b.authToken).sub,p?.accountId)))error('İzlenebilir maç bulunamadı.',404);return{room:publicRoom(r,-1)}}
if(url==='/api/rewarded/status'){return await rewardedAdStatus(readLogin(b.authToken).sub)}
if(url==='/api/rewarded/claim'){error('Ödüllü reklam sistemi henüz etkin değil.',503)}
if(url==='/api/wallet'){return walletSummary(readLogin(b.authToken).sub)}
if(url==='/api/auth/google'){const credential=String(b.credential||'');if(credential.length<100||credential.length>8000)error('Geçersiz Google kimliği.');const response=await fetch('https://oauth2.googleapis.com/tokeninfo?id_token='+encodeURIComponent(credential),{signal:AbortSignal.timeout(8000)});if(!response.ok)error('Google kimliği doğrulanamadı.',401);const claims=await response.json();if(claims.aud!==GOOGLE_CLIENT_ID||!['accounts.google.com','https://accounts.google.com'].includes(claims.iss)||(!Number.isFinite(Number(claims.exp))||Number(claims.exp)*1000<=Date.now())||typeof claims.sub!=='string'||!claims.sub.length||claims.sub.length>200||/[\u0000-\u0020\u007f:]/.test(claims.sub)||claims.email_verified!=='true')error('Google kimliği doğrulanamadı.',401);const user={sub:claims.sub,provider:'google',name:String(claims.name||claims.given_name||'Oyuncu').slice(0,24),email:String(claims.email||'').toLowerCase()};await registerVerifiedDiamondMember(user,'google');await rememberDisplayName(user);return{user,authToken:signLogin(user),gold:await goldBalance(user.sub)}}
if(url==='/api/create'){const name=chosenName(b,'Oyuncu 1');const universe='mixed';const cards=newCards(universe);const id=availableRoomCode();const t=token();const accountId=readLogin(b.authToken).sub;const r={code:id,universe,cards,round:0,phase:'waiting',turn:0,topBid:0,topSeat:null,players:[{name,token:t,accountId,credits:20,team:[]},null],history:[],created:Date.now(),series:[0,0],rematch:[false,false],deadline:null,mode:'friend',seriesLength:normalizeSeriesLength(b.seriesLength,1)};startRoomArenaTheme(r);initializeRoomActivity(r);r.auctionStarted=false;rooms.set(id,r);markRoom(r);await refreshAuctionCommanders(r);if(r.phase==='auction')r.deadline=Date.now()+20000;return{token:t,room:publicRoom(r,0)}}
if(url==='/api/join'){const r=rooms.get(String(b.code||'').toUpperCase());if(!r)error('Oda bulunamadı.',404);if(moderation.blocked(readLogin(b.authToken).sub,r.players[0]?.accountId))error('Bu oyuncuyla etkileşim kullanılamıyor.',403);if(r.players[1]||r.joinPending||auctionAdmissions.has(r))error('Oda dolu.');if(r.phase!=='waiting'||r.mode!=='friend'||activeSeats.get(r.players[0]?.accountId)?.code!==r.code||activeSeats.get(r.players[0]?.accountId)?.created!==r.created)error('Davet odası artık açık değil.',409);
 if(b.expectedSeriesLength!==undefined&&b.expectedSeriesLength!==normalizeSeriesLength(r.seriesLength,1))error('Davet bağlantısındaki tur sayısı odayla eşleşmiyor. Yeni bağlantı iste.',409);
 auctionAdmissions.add(r);try{await chargeEntry([r.players[0].accountId,readLogin(b.authToken).sub],r.code);const t=token();r.entryPaid=true;r.players[1]={name:chosenName(b,'Oyuncu 2'),token:t,accountId:readLogin(b.authToken).sub,credits:20,team:[]};r.phase='auction';r.auctionStarted=true;r.turn=0;r.deadline=Date.now()+20000;log(r,`Oyun başladı. 1. kart için açılış: ${r.players[0].name}`);markRoom(r);await refreshAuctionCommanders(r);r.deadline=Date.now()+20000;publish(r);return{token:t,room:publicRoom(r,1)}}finally{auctionAdmissions.delete(r)}}
if(url==='/api/rematch'){
 const{r,seat}=authorize(b);
 if(r.mode==='bot')return startPaidBot(b,r,'rematch');
 if(b.expectedMatchId!==undefined&&b.expectedMatchId!==victoryMatchId(r))error('Maç değişti. Yeniden onayla.',409);
 if(r.rematchPending)error('Rövanş hazırlanıyor.',409);
 if((r.battleSettlementPending||r.victoryChestPending)&&!r.matchSettled)error('Savaş sonucu ve ödülleri henüz kesinleşmedi.');
 if(r.players.every(p=>p?.team?.length===5)&&r.battleSync?.result&&!r.battleCompleted?.[seat])error('Önce 2.0 savaşını tamamlamalısın.');
 if(r.phase!=='finished')error('Maç henüz bitmedi.');
 r.rematch[seat]=true;if(r.mode==='bot')r.rematch[1]=true;
 if(r.rematch.every(Boolean)){
  r.rematchPending=true;auctionAdmissions.add(r);
  try{
   if(r.mode!=='bot'){try{await chargeEntry(r.players.map(p=>p.accountId),r.code);}catch(e){r.rematch=[false,false];throw e}}
   liveArenaLifecycle.endRoom(r.code);liveArenaMatchKeys.delete(r.code);
   if(r.mode==='bot')assignBotCommander(r);
   r.entryPaid=r.mode!=='bot';r.goldRefunds=null;r.matchNumber=(r.matchNumber||1)+1;
   r.goldAward=null;r.seriesRewards=null;r.seriesState=null;r.victoryChestReceipt=null;r.victoryChestPending=false;r.victoryChestWinner=null;r.rankChange=null;r.rankBefore=null;r.cards=newCards(r.universe);
   r.round=0;r.phase='auction';r.auctionStarted=true;r.turn=0;r.deadline=Date.now()+20000;r.topBid=0;r.topSeat=null;
   r.history=[];r.openingPassSeat=null;r.rematch=[false,false];r.battleCompleted=[false,false];
   r.tailAwards=[];r.revision=0;
   r.cancelled=null;r.matchSettled=false;r.battleSettlementPending=false;r.battleSync=null;r.created=Date.now();r.lastActivity=Date.now();r.playerActivity=null;r.idleClosed=null;r.disconnectForfeit=null;initializeRoomActivity(r);
   startRoomArenaTheme(r);
   for(const p of r.players){p.credits=20;p.team=[];}
   log(r,'Rövanş başladı!');markRoom(r);await refreshAuctionCommanders(r);r.deadline=Date.now()+20000;
  }finally{r.rematchPending=false;auctionAdmissions.delete(r)}
 }
 publish(r);return{room:publicRoom(r,seat)};
}
if(url==='/api/bot')return startPaidBot(b);
if(url==='/api/bot-accept'){const {r}=authorize(b);return startPaidBot(b,r,'fallback');}
if(url==='/api/match'){const universe='mixed';const name=chosenName(b,'Oyuncu');for(const [key,item] of waiting){if(item.universe!==universe||Date.now()-item.created>60000)continue;const r=rooms.get(item.code);if(r&&(r.seriesLength||1)!==normalizeSeriesLength(b.seriesLength,1))continue;if(r&&moderation.blocked(readLogin(b.authToken).sub,r.players[0]?.accountId))continue;if(r&&(auctionAdmissions.has(r)||idleRoomJobs.has(r.code)||r.idleClosed))continue;if(!r||r.players[1]||r.joinPending||activeSeats.get(r.players[0]?.accountId)?.code!==r.code||activeSeats.get(r.players[0]?.accountId)?.created!==r.created){waiting.delete(key);continue;}auctionAdmissions.add(r);try{await chargeEntry([r.players[0].accountId,readLogin(b.authToken).sub],r.code);const t=token();r.entryPaid=true;r.players[1]={name,token:t,accountId:readLogin(b.authToken).sub,credits:20,team:[]};r.phase='auction';r.auctionStarted=true;r.turn=0;r.deadline=Date.now()+20000;r.mode='random';waiting.delete(key);markRoom(r);await refreshAuctionCommanders(r);r.deadline=Date.now()+20000;publish(r);return{token:t,room:publicRoom(r,1)}}finally{auctionAdmissions.delete(r)}}const id=availableRoomCode();const t=token();const r={code:id,universe,cards:newCards(universe),round:0,phase:'matching',turn:0,deadline:null,topBid:0,topSeat:null,players:[{name,token:t,accountId:readLogin(b.authToken).sub,credits:20,team:[]},null],history:[],created:Date.now(),series:[0,0],rematch:[false,false],mode:'random',seriesLength:normalizeSeriesLength(b.seriesLength,1)};startRoomArenaTheme(r);initializeRoomActivity(r);r.auctionStarted=false;rooms.set(id,r);markRoom(r);waiting.set(id,{code:id,universe,created:Date.now()});await refreshAuctionCommanders(r);return{token:t,room:publicRoom(r,0)}}
if(url==='/api/chat'){const{r,seat}=authorize(b);if(moderation.blocked(r.players[0]?.accountId,r.players[1]?.accountId))error('Bu oyuncuyla sohbet kullanılamıyor.',403);if(r.mode==='bot')error('Sohbet yalnızca gerçek oyuncularla kullanılabilir.');const message=assertModeratedText(b.message);if(!message||message.length>240)error('Mesaj 1–240 karakter olmalı.');if(Date.now()-(r.lastChatAt?.[seat]||0)<1000)error('Yeni mesaj için bir saniye bekle.');r.lastChatAt??=[0,0];r.lastChatAt[seat]=Date.now();r.chat??=[];r.chat.push({seat,name:r.players[seat].name,message,time:Date.now()});if(r.chat.length>60)r.chat.shift();r.lastActivity=Date.now();publish(r);return{room:publicRoom(r,seat)}}
if(url==='/api/state'){const{r,seat}=authorize(b,{allowClosed:true});if(!r.idleClosed&&!idleRoomJobs.has(r.code))await hydrateAuctionCommanders(r);return{room:publicRoom(r,seat)}}
if(url==='/api/bid'){const{r,seat}=authorize(b);if(r.phase!=='auction')error('İhale aktif değil.');if(r.turn!==seat)error('Teklif sırası sende değil.');const amount=Number(b.amount);if(!Number.isInteger(amount)||amount<=r.topBid||amount>r.players[seat].credits)error('Teklif tutarı geçersiz.');if(r.players[seat].team.length>=5)error('Takımın tamamlandı.');recordRoomAction(r,{action:'bid',seat});r.topBid=amount;r.topSeat=seat;r.openingPassSeat=null;log(r,`${r.players[seat].name} ${amount} kredi teklif etti.`);const other=1-seat;if(r.players[other].credits<=amount||r.players[other].team.length>=5){finishAuction(r);}else{r.turn=other;r.deadline=Date.now()+20000;}publish(r);return{room:publicRoom(r,seat)}}
if(url==='/api/pass'){const{r,seat}=authorize(b);if(r.phase!=='auction'||r.turn!==seat)error('Şu an çekilemezsin.');recordRoomAction(r,{action:'pass',seat});if(r.topSeat===null){if(r.openingPassSeat===1-seat){finishUnbidCard(r);}else{r.openingPassSeat=seat;r.turn=1-seat;r.deadline=Date.now()+20000;log(r,r.players[seat].name+' pas geçti.');}}else finishAuction(r);publish(r);return{room:publicRoom(r,seat)}}
error('Bilinmeyen işlem.',404)}
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.mp3':'audio/mpeg','.ico':'image/vnd.microsoft.icon','.txt':'text/plain; charset=utf-8','.xml':'application/xml; charset=utf-8'};
// Only locally hosted artwork belonging to the active original roster is served.
async function lookupCharacterInfo(universe,name){
 const hero=battleRoster.find(h=>h.universe===universe&&h.name.toLocaleLowerCase('tr-TR')===name.toLocaleLowerCase('tr-TR'));
 const portrait=hero?.portrait;
 const url=portrait&&fs.existsSync(path.join(root,'public',portrait.slice(1)))?portrait:null;
 return {url,source:null,description:hero?.name||null,role:hero?.role,laneModifiers:hero?.laneModifiers};
}
// Isolated two-player preview sessions; no classic rooms or wallet effects.
const battleSessions=new Map();
setInterval(()=>{for(const [code,s] of battleSessions)if(Date.now()-s.created>2*3600_000)battleSessions.delete(code)},60000).unref();
const battleIdsA=["original:01", "original:02", "original:03", "original:04", "original:05"];
const battleIdsB=["original:06", "original:07", "original:08", "original:09", "original:10"];
function battleSessionView(session,token){const seat=session.players.findIndex(p=>p?.token===token);if(seat<0||session.players[seat].left)return null;return {code:session.code,seat,arenaPresentation:roomArenaPresentation(session),ready:session.players.map(p=>Boolean(p?.ready)),joined:session.players.map(Boolean),started:Boolean(session.result),result:session.result,created:session.created};}
// Draft formation belongs to the completed auction, not a browser or account profile.
// Creation does not imply Ready; both existing confirmation gates remain unchanged.
function preparationTeams(teams){return teams.map(team=>team.map(card=>{const hero=battleRoster.find(hero=>hero.id===card.id);return {...card,role:hero.role,laneModifiers:hero.laneModifiers}}))}
function ensureBattlePreparation(room,teams){
 requireBattleNotCancelled(room);
 const matchKey=(String(room.matchNumber||1)+':'+String(room.created)+(room.seriesState?.round>1?':r'+room.seriesState.round:''));
 let changed=false;
 if(room.battleSync?.key!==matchKey){room.battleSync={key:matchKey,ready:[null,null],result:null};changed=true;
  // Later series battles keep last battle's slots and lanes as the draft.
  if(room.seriesState?.carry)for(let seat=0;seat<2;seat++){const carried=carriedFormation(room,seat,teams[seat]);if(carried&&validateFormation(carried,teams[seat]))(room.battleSync.drafts??=[null,null])[seat]=carried;}
 }
 const sync=room.battleSync;
 if(!Array.isArray(sync.commanderChoices)){sync.commanderChoices=sync.result?.commanders?.map(p=>p?structuredClone(p):null)||[null,null];changed=true;}
 if(!Array.isArray(sync.commanderChoiceSources)){sync.commanderChoiceSources=sync.commanderChoices.map(profile=>profile?'explicit':null);changed=true;}
 if(!Array.isArray(sync.drafts)){sync.drafts=[null,null];changed=true;}
 for(let seat=0;seat<2;seat++)if(!sync.drafts[seat]){sync.drafts[seat]=sync.ready[seat]||buildDefaultFormation(teams[seat]);changed=true;}
 if(changed)markRoom(room);
 return sync;
}
function preparationView(sync,seat){
 const formation=sync.ready[seat]||sync.drafts[seat];
 return {matchKey:sync.key,positions:[...formation.positions],lanes:[...formation.lanes],roles:[...formation.roles],ready:Boolean(sync.ready[seat])};
}

// Reserved cancellation/forfeit proofs include the entire room. Keep capability
// observations outside that frozen snapshot until the reservation is released.
const deferredCommanderSelections=new WeakMap();
function commanderSelectionReservation(room){return idleRoomJobs.has(room.code)||isCancellationReserved(room);}
function deferredCommanderSelectionRequired(room,seat){
 const pending=deferredCommanderSelections.get(room)?.get(seat),player=room.players[seat];
 return !!pending&&player?.accountId===pending.accountId&&player?.token===pending.token;
}
function applyCommanderSelectionRequirement(room,seat){
 const player=room.players[seat];if(!player)return;
 let changed=false;
 if(player.matchCommanderSelection!==1){player.matchCommanderSelection=1;changed=true;}
 const sync=room.battleSync;
 // An upgraded/reconnected client still gets its choice if combat has not
 // begun. Never rewrite an explicit choice or an already-running battle.
 if(sync&&!sync.result&&sync.commanderChoiceSources?.[seat]==='legacy'){
  sync.commanderChoices[seat]=null;sync.commanderChoiceSources[seat]=null;changed=true;
 }
 if(changed)markRoom(room);
}
function flushDeferredCommanderSelections(room){
 if(rooms.get(room.code)!==room||commanderSelectionReservation(room))return;
 const pending=deferredCommanderSelections.get(room);if(!pending)return;
 for(const seat of pending.keys())if(deferredCommanderSelectionRequired(room,seat))applyCommanderSelectionRequirement(room,seat);
 deferredCommanderSelections.delete(room);
}
function noteCommanderSelectionClient(room,seat,request,input={},forceSelection=false){
 const mode=forceSelection?'selection':commanderSelectionClient(request,input),player=room.players[seat];
 if(commanderSelectionReservation(room)){
  if(mode==='selection'&&typeof player?.accountId==='string'&&player.accountId&&typeof player.token==='string'&&player.token){
   let pending=deferredCommanderSelections.get(room);if(!pending){pending=new Map();deferredCommanderSelections.set(room,pending);}
   pending.set(seat,{accountId:player.accountId,token:player.token});
  }
  return mode;
 }
 flushDeferredCommanderSelections(room);
 if(mode==='selection'&&player)applyCommanderSelectionRequirement(room,seat);
 return mode;
}

function copyPreparationFormation(formation){return {positions:[...formation.positions],lanes:[...formation.lanes],roles:[...formation.roles]};}
function samePreparationFormation(a,b){return ['positions','lanes','roles'].every(key=>a[key].length===b[key].length&&a[key].every((value,index)=>value===b[key][index]));}
function orderedPreparationTeams(teams,sync){
 return teams.map((team,i)=>{const formation=sync.ready[i]||sync.drafts[i];return formation.positions.map((index,slot)=>({...team[index],lane:formation.lanes[slot],role:formation.roles[slot]}));});
}
function startSelectedCommanderBattle(room,sync,teams,state){
 requireBattleNotCancelled(room);
 if(sync.result||!sync.ready.every(Boolean)||!sync.commanderChoices.every(Boolean))return;
 const matchKey=sync.key,ordered=orderedPreparationTeams(teams,sync);
 const commanderProfiles=sync.commanderChoices.map(profile=>structuredClone(validateCommanderProfile(profile)));
 sync.commanderInput={cards:ordered,commanders:commanderProfiles,remainingCredits:[state.remainingCreditsA,state.remainingCreditsB]};
 let result;
 if(commanderProfiles.every(Boolean)){
  const liveKey=room.code+':'+matchKey;
  const liveTeams=prepareLiveArenaTeams(ordered[0],ordered[1],{remainingCredits:[state.remainingCreditsA,state.remainingCreditsB],commanders:commanderProfiles,cardAdapter:'auction'});
  const combat=createLiveCommanderCombat({abilities:createLiveCommanderAbilities({matchKey:liveKey}),teams:liveTeams,commanders:commanderProfiles});
  liveArenaLifecycle.begin({matchKey:liveKey,tokens:room.players.map(p=>p.token),combat,options:{parity:true,specialHealing:true,energySplash:true,shieldDrain:true,statSpecial:true,executeSpecial:true,thornsPassive:true,roundPassives:true,damageSpecial:true}});
  liveArenaMatchKeys.set(room.code,liveKey);
  if(room.mode==='bot')room.botBattle={startedAt:Date.now(),lastCastAt:0,sequence:0};
 }
 if(liveArenaMatchKeys.get(room.code)===room.code+':'+matchKey){
  const live=liveArenaLifecycle.snapshot({matchKey:liveArenaMatchKeys.get(room.code),token:room.players[0].token});
  result={winner:null,rounds:live.round,teams:live.teams,log:[]};
 }else result=simulateRosterBattle(ordered[0],ordered[1],{seed:'auction-battle-'+room.code+'-'+matchKey,remainingCredits:[state.remainingCreditsA,state.remainingCreditsB],commanders:commanderProfiles});
 sync.result={winner:result.winner,rounds:result.rounds,commanderEnergy:result.commanderEnergy,commanderUltimateEnergy:result.commanderUltimateEnergy,ultimateUsed:result.ultimateUsed,revivalUsed:result.revivalUsed,teams:result.teams,initialShields:result.initialShields,log:result.log,live:liveArenaMatchKeys.get(room.code)===room.code+':'+matchKey,commanders:commanderProfiles.map(profile=>profile?{commanderId:profile.commanderId,levels:{...profile.levels},...(Number.isInteger(profile.normalStyle)?{normalStyle:profile.normalStyle}:{})}:null)};
 if(!sync.result.live&&room.battleSettlementPending&&!room.matchSettled){if(finishSeriesBattle(room,result.winner))room.battleSettlementPending=false;}

 markRoom(room);
}
const commanderSelectionFlights=new WeakMap();
async function serializeCommanderSelection(room,run){
 const previous=commanderSelectionFlights.get(room)||Promise.resolve();
 const current=previous.catch(()=>{}).then(run);commanderSelectionFlights.set(room,current);
 try{return await current;}finally{if(commanderSelectionFlights.get(room)===current)commanderSelectionFlights.delete(room);}
}
async function readMatchCommanderProfile(accountId,{firstCommanderId=null}={}){
 if(database&&databaseReady){
  if(firstCommanderId)await database.query('INSERT INTO hero_auction_commanders(account_id,profile) VALUES($1,$2::jsonb) ON CONFLICT(account_id) DO NOTHING',[accountId,JSON.stringify(createCommanderProfile(firstCommanderId))]);
  const found=await database.query('SELECT profile FROM hero_auction_commanders WHERE account_id=$1',[accountId]);
  return found.rows[0]?.profile?structuredClone(validateCommanderProfile(found.rows[0].profile)):null;
 }
 if(previewGuestMode){
  if(firstCommanderId&&!previewCommanderProfiles.has(accountId))previewCommanderProfiles.set(accountId,createCommanderProfile(firstCommanderId));
  const profile=previewCommanderProfiles.get(accountId);return profile?structuredClone(validateCommanderProfile(profile)):null;
 }
 error('Komutan sistemi geçici olarak kullanılamıyor.',503);
}
async function readLegacyMatchCommanderSelection(room,sync,seat,mode,preparationId){
 if(mode!=='legacy'||room.players[seat].matchCommanderSelection===1||deferredCommanderSelectionRequired(room,seat)||sync.result||!sync.ready[seat]||sync.commanderChoices[seat])return;
 // Only the already saved account preference is allowed. Never create a
 // default profile or infer a choice for another seat from its opponent.
 const player=room.players[seat],profile=await readMatchCommanderProfile(player.accountId);
 requireBattleNotCancelled(room);
 if(rooms.get(room.code)!==room||room.players[seat]!==player||room.battleSync!==sync||cancellationMatchId(room)!==preparationId)error('Maç değişti.',409);
 if(room.players[seat].matchCommanderSelection===1||deferredCommanderSelectionRequired(room,seat)||sync.result||!sync.ready[seat]||sync.commanderChoices[seat])return;
 if(!profile)error('Kayıtlı komutan bulunamadı. Komutan menüsünden bir komutan seç veya uygulamayı güncelle.',409);
 sync.commanderChoices[seat]=structuredClone(profile);sync.commanderChoiceSources[seat]='legacy';markRoom(room);
}
function prepareBotCommanderSelection(room,sync,teams){
 if(room.mode!=='bot')return;
 if(!sync.ready[1])sync.ready[1]=chooseBotFormation(teams[1]);
 if(!sync.commanderChoices[1]){if(!room.botCommander)assignBotCommander(room);sync.commanderChoices[1]={...structuredClone(validateCommanderProfile(room.botCommander)),normalStyle:chooseBotNormalStyle(room.botCommander.commanderId,teams[1],teams[0],room.difficulty)};if(sync.commanderChoiceSources)sync.commanderChoiceSources[1]='bot';markRoom(room);}
}
function battlePreparationResponse(room,sync,seat){return {matchKey:sync.key,seriesCommander:room.seriesState?.round>1&&room.seriesState.commanders?.[seat]?{commanderId:room.seriesState.commanders[seat].commanderId}:null,commanderSelection:{ready:sync.commanderChoices.map(Boolean),profile:sync.commanderChoices[seat]?structuredClone(sync.commanderChoices[seat]):null},arenaPresentation:roomArenaPresentation(room),ready:sync.ready.map(Boolean),started:Boolean(sync.result),result:sync.result?{...sync.result,arenaPresentation:roomArenaPresentation(room),...victoryChestView(room,seat),...(seat===0&&room.commanderCampaign?{commanderCampaign:room.commanderCampaign,campaignReceipt:room.campaignReceipt||null}:{}),commanderEnergy:seat===0?sync.result.commanderEnergy:sync.result.commanderEnergy?.slice().reverse(),commanderUltimateEnergy:seat===0?sync.result.commanderUltimateEnergy:sync.result.commanderUltimateEnergy?.slice().reverse(),ultimateUsed:seat===0?sync.result.ultimateUsed:sync.result.ultimateUsed?.slice().reverse(),revivalUsed:seat===0?sync.result.revivalUsed:sync.result.revivalUsed?.slice().reverse(),summary:orientBattleSummary(sync.result.summary,seat),winner:sync.result.winner===null?null:sync.result.winner===seat?0:1,teams:seat===0?sync.result.teams:[...sync.result.teams].reverse(),initialShields:seat===0?sync.result.initialShields:sync.result.initialShields?.slice().reverse(),commanders:seat===0?sync.result.commanders:[...sync.result.commanders].reverse(),log:seat===0?sync.result.log:sync.result.log.map(e=>({...e,side:typeof e.side==='number'?1-e.side:e.side,energy:Array.isArray(e.energy)?e.energy.slice().reverse():e.energy,ultimateEnergy:Array.isArray(e.ultimateEnergy)?e.ultimateEnergy.slice().reverse():e.ultimateEnergy,shieldSnapshot:e.shieldSnapshot?.slice().reverse()}))}:null};}

function battleSessionResult(session){const cards=(ids,formation)=>formation.map((index,slot)=>({id:ids[index],power:stablePower(ids[index]),lane:session.players[ids===battleIdsA?0:1].lanes?.[slot]||(slot<2?'front':'back'),role:session.players[ids===battleIdsA?0:1].roles?.[slot]||((slot<2)?'tank':'energy')}));const a=cards(battleIdsA,session.players[0].positions),b=cards(battleIdsB,session.players[1].positions);const result=simulateRosterBattle(a,b,{seed:'battle-room-'+session.code+'-'+session.created});return {arenaPresentation:roomArenaPresentation(session),winner:result.winner,rounds:result.rounds,teams:result.teams,initialShields:result.initialShields,log:result.log};}
function validBattlePositions(v){return Array.isArray(v)&&v.length===5&&new Set(v).size===5&&v.every(x=>Number.isInteger(x)&&x>=0&&x<5)}
const server=http.createServer(async(req,res)=>{const send=(status,data)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(data))};try{const url=new URL(req.url,'http://localhost');if(nativeCors(req,res,url.pathname))return;if(req.method==='GET'&&url.pathname==='/api/battle-rematch-status'){
 // Result-screen polling does not register a room action, touch presence or write room state.
 const code=String(url.searchParams.get('code')||'').toUpperCase(),room=rooms.get(code);
 const seat=room?.players?.findIndex(p=>p?.token===url.searchParams.get('token'))??-1;
 if(!room||seat<0)return send(403,{error:'Oda veya oyuncu yetkisi geçersiz.'});
 const matchKey=url.searchParams.get('matchKey')||'';
 if(!/^\d{1,15}:\d{1,15}$/.test(matchKey))return send(400,{error:'Maç anahtarı geçersiz.'});
 if(!moderationReady||room.mode==='bot'||room.idleClosed||idleRoomJobs.has(code)||room.cancelled||moderation.blocked(room.players[0]?.accountId,room.players[1]?.accountId))return send(200,{status:'unavailable'});
 if(code+':'+matchKey!==victoryMatchId(room)){
  // A different preparation/result must never be displayed as an offer for this match.
  const previous=Number(matchKey.split(':')[0]);
  return send(200,{status:(room.matchNumber||1)===previous+1&&room.phase==='auction'?(room.rematchPending?'starting':'started'):'unavailable'});
 }
 if(room.phase!=='finished'||!room.battleCompleted?.[seat])return send(200,{status:'unavailable'});
 const status=room.rematchPending?'starting':room.rematch?.[seat]?'sent':room.rematch?.[1-seat]?'incoming':'available';
 return send(200,{status});
}
if(req.method==='POST'&&url.pathname==='/api/battle-auction-complete'){
 let raw='';for await(const chunk of req){raw+=chunk;if(raw.length>1000)return send(413,{error:'İstek çok büyük'})}
 let body;try{body=JSON.parse(raw)}catch{return send(400,{error:'Geçersiz veri'})}
 const room=rooms.get(String(body?.code||'').toUpperCase());const seat=room?.players?.findIndex(p=>p?.token===body?.token)??-1;
 if(!room||seat<0)return send(403,{error:'Yetkisiz'});
 if(body.expectedMatchId!==undefined&&body.expectedMatchId!==victoryMatchId(room)&&body.expectedMatchId!==room.code+':'+battleRoundKey(room))return send(409,{error:'Maç değişti. Yeniden onayla.'});
 if(room.phase!=='finished')return send(409,{error:'Açık artırma bitmedi'});
 try{prepareBattleTeams(auctionRoomToBattleState(room))}catch(e){return send(422,{error:e.message})}
 if(!room.battleSync?.result)return send(409,{error:'Savaş henüz başlamadı'});
 if(room.botSettlementReceipt?.outcome!=='server_failure'&&room.battleSync.result.live&&!room.battleSync.result.finished){
  const key=liveArenaMatchKeys.get(room.code);
  if(!key)return send(409,{error:'Canlı savaş sonucu henüz kesinleşmedi'});
  try{if(!liveArenaLifecycle.snapshot({matchKey:key,token:body.token}).finished)return send(409,{error:'Canlı savaş henüz tamamlanmadı'});}
  catch{return send(409,{error:'Canlı savaş sonucu henüz kesinleşmedi'});}
 }
 room.battleCompleted??=[false,false];room.battleCompleted[seat]=true;markRoom(room);return send(200,{ok:true,...victoryChestView(room,seat),...(seat===0&&room.commanderCampaign?{commanderCampaign:room.commanderCampaign,campaignReceipt:room.campaignReceipt||null}:{}),mode:room.mode,entryPaid:room.entryPaid===true,botSettlement:room.botSettlementReceipt||null,botSettlementPending:!!room.botSettlementPending,completed:room.battleCompleted,series:room.series||[0,0],seriesMatch:seriesView(room,seat,{heroInfo:seriesHeroInfo}),seriesReward:seriesRewardView(room,seat),battleKey:battleRoundKey(room),seat,players:room.players.map(p=>({name:p?.name||'Oyuncu'}))});
}
if(url.pathname==='/api/experimental/live-room-binding'&&req.method==='GET'){
 if(!commanderTurnApiEnabled)return send(404,{error:'Experimental commander API disabled'});
 const room=rooms.get(String(url.searchParams.get('code')||'').toUpperCase());
 try{
  const binding=deriveLiveArenaRoomBinding(room);
  const side=verifyLiveArenaRoomBinding(room,binding,url.searchParams.get('token'));
  // Only readiness metadata; never return private seat tokens or claim live combat exists.
  return send(200,{readyForPreparation:true,liveCombatReady:false,matchKey:binding.matchKey,side});
 }catch(e){return send(403,{error:e.message})}
}
if(url.pathname==='/api/arena-emotes'){
 if(req.method!=='POST')return send(405,{error:'Yalnızca POST kullanılabilir.'});
 let raw='';for await(const chunk of req){raw+=chunk;if(raw.length>2000)return send(413,{error:'İstek çok büyük'})}
 let body;try{body=JSON.parse(raw)}catch{return send(400,{error:'Geçersiz JSON'})}
 try{
  validateArenaEmoteInput(body);
  const room=rooms.get(body.code.toUpperCase()),seat=room?.players?.findIndex(p=>p?.token===body.token)??-1;
  if(!room||seat<0)return send(403,{error:'Oda veya oyuncu oturumu geçersiz'});
  if(database&&!databaseReady)return send(503,{error:'Oyuncu güvenlik kayıtları geçici olarak kullanılamıyor.'});
  if(databaseReady){const account=await database.query('SELECT banned FROM hero_auction_admin_accounts WHERE account_id=$1',[room.players[seat].accountId]);if(account.rows[0]?.banned)return send(403,{error:'Hesap askıya alınmıştır.'})}
  // Serialize after pending block changes, then re-read the current room/match.
  // No combat snapshot/cast, presence update, room persistence or game mutation.
  const current=await moderation.afterMutations(()=>arenaEmotes.send(arenaEmoteContext(rooms.get(body.code.toUpperCase()),body.token,req),body));
  return send(200,{arenaEmotes:current});
 }catch(e){return send(e.status||503,{error:e.status?e.message:'Arena ifadeleri geçici olarak kullanılamıyor.'})}
}
if(url.pathname==='/api/experimental/commander-live'&&(req.method==='GET'||req.method==='POST')){
 let body={};
 if(req.method==='POST'){
  let raw='';for await(const chunk of req){raw+=chunk;if(raw.length>2000)return send(413,{error:'İstek çok büyük'})}
  try{body=JSON.parse(raw)}catch{return send(400,{error:'Geçersiz JSON'})}
 }else body={code:url.searchParams.get('code'),token:url.searchParams.get('token')};
 const room=rooms.get(String(body?.code||'').toUpperCase());
 const side=room?.players?.findIndex(p=>p?.token===body?.token)??-1;
 if(!room||side<0)return send(403,{error:'Oda veya oyuncu oturumu geçersiz'});
 if(room.phase!=='finished'||!room.battleSync?.result||!room.battleSync?.commanderInput)return send(409,{error:'Arena henüz hazır değil'});
 const matchKey=room.code+':'+(String(room.matchNumber||1)+':'+String(room.created)+(room.seriesState?.round>1?':r'+room.seriesState.round:''));
 const activeLiveKey=liveArenaMatchKeys.get(room.code);
 if(!isLiveCommanderApiAvailable({apiEnabled:commanderTurnApiEnabled,previewGuestMode,activeMatchKey:activeLiveKey,currentMatchKey:matchKey}))return send(404,{error:'Experimental commander API disabled'});
 const liveKey=activeLiveKey||matchKey;
 const sinceVersion=Number(req.method==='GET'?url.searchParams.get('sinceVersion')||0:body.sinceVersion||0);
 if(!Number.isSafeInteger(sinceVersion)||sinceVersion<0)return send(400,{error:'Geçersiz savaş sürümü'});
 const snapshot=()=>{const current=liveArenaLifecycle.snapshot({matchKey:liveKey,token:body.token,sinceVersion});return side===0?current:{...current,side:0,ultimateTargeting:current.ultimateTargeting?{...current.ultimateTargeting,side:1-current.ultimateTargeting.side}:null,ultimateUsed:current.ultimateUsed?.slice().reverse(),revivalUsed:current.revivalUsed?.slice().reverse(),summary:orientBattleSummary(current.summary,side),winner:current.winner===null?null:1-current.winner,teams:[...current.teams].reverse(),abilities:[...current.abilities].reverse(),events:current.events.map(e=>({...e,side:typeof e.side==='number'?1-e.side:e.side,energy:Array.isArray(e.energy)?e.energy.slice().reverse():e.energy,ultimateEnergy:Array.isArray(e.ultimateEnergy)?e.ultimateEnergy.slice().reverse():e.ultimateEnergy,shieldSnapshot:e.shieldSnapshot?.slice().reverse()}))};};
 try{
  if(req.method==='POST'){
   if(body?.action==='open-ultimate'){
    liveArenaLifecycle.openUltimate({matchKey:liveKey,token:body.token,requestId:body.requestId,now:Date.now()});
    return send(200,{...snapshot(),serverTime:Date.now(),arenaEmotes:arenaEmotes.snapshot(arenaEmoteContext(room,body.token,req))});
   }
   if(!['normal','ultimate'].includes(body?.ability))return send(422,{error:'Geçersiz komutan yeteneği'});
   if(typeof body?.requestId!=='string'||!/^[-a-zA-Z0-9_]{8,80}$/.test(body.requestId))return send(422,{error:'Geçersiz yetenek istek kimliği'});
   if(body?.targetIds!==undefined&&(!Array.isArray(body.targetIds)||body.targetIds.length>2||body.targetIds.some(id=>typeof id!=='string'||id.length>120)||new Set(body.targetIds).size!==body.targetIds.length))return send(422,{error:'Geçersiz büyü hedefleri'});
   const cast=liveArenaLifecycle.cast({matchKey:liveKey,token:body.token,ability:body.ability,requestId:body.requestId,targetIds:body.targetIds,targetWindowId:body.targetWindowId,now:Date.now()});
   const current=snapshot();
   return send(200,{...current,cast,serverTime:Date.now(),arenaEmotes:arenaEmotes.snapshot(arenaEmoteContext(room,body.token,req))});
  }
  const current=snapshot();
  return send(200,{...current,commanderId:room.battleSync.commanderInput.commanders[side]?.commanderId,serverTime:Date.now(),arenaEmotes:arenaEmotes.snapshot(arenaEmoteContext(room,body.token,req))});
 }catch(e){return send(422,{error:e.message})}
}
if(url.pathname==='/api/experimental/commander-turn'&&(req.method==='GET'||req.method==='POST')){
 if(!commanderTurnApiEnabled)return send(404,{error:'Experimental commander API disabled'});
 let body={};
 if(req.method==='POST'){
  let raw='';for await(const chunk of req){raw+=chunk;if(raw.length>2000)return send(413,{error:'İstek çok büyük'})}
  try{body=JSON.parse(raw)}catch{return send(400,{error:'Geçersiz JSON'})}
 }else body={code:url.searchParams.get('code'),token:url.searchParams.get('token')};
 const room=rooms.get(String(body?.code||'').toUpperCase());
 if(!room||room.players?.findIndex(p=>p?.token===body.token)<0)return send(403,{error:'Yetkisiz oda'});
 if(room.mode==='bot')return send(409,{error:'Bu deneysel mod yalnızca iki gerçek oyuncu içindir'});
 if(room.phase!=='finished'||!room.battleSync?.result||!room.battleSync?.commanderInput)return send(409,{error:'Arena dizilişleri hazır değil'});
 const matchKey=String(room.matchNumber||1)+':'+String(room.created);
 const key=room.code+':'+matchKey;
 try{
  let bound=commanderTurnSessions.get(key);
  if(!bound){
   const input=room.battleSync.commanderInput;
   if(input.commanders.some(c=>!c?.commanderId))return send(409,{error:'İki oyuncunun da komutanı seçili olmalı'});
   bound=createRoomCommanderSession(room,{cardsA:input.cards[0],cardsB:input.cards[1],commanders:input.commanders,remainingCredits:input.remainingCredits});
   commanderTurnSessions.set(key,bound);
  }
  if(req.method==='POST'){
   const outcome=submitRoomCommanderTurn(room,bound,{token:body.token,round:body.round,command:body.command,targetIds:body.targetIds});
   return send(200,{...viewRoomCommanderSession(room,bound,body.token),ready:outcome.ready});
  }
  return send(200,viewRoomCommanderSession(room,bound,body.token));
 }catch(e){return send(422,{error:e.message})}
}
if(url.pathname==='/api/battle-auction-preview'&&(req.method==='POST'||req.method==='GET')){
 let body={};if(req.method==='POST'){let raw='';for await(const chunk of req){raw+=chunk;if(raw.length>4000)return send(413,{error:'İstek çok büyük'})}try{body=JSON.parse(raw)}catch{return send(400,{error:'Geçersiz JSON'})}}
 else body={code:url.searchParams.get('code'),token:url.searchParams.get('token')};
 const room=rooms.get(String(body?.code||'').toUpperCase());const seat=room?.players?.findIndex(p=>p?.token===body?.token)??-1;
 if(!room||seat<0)return send(403,{error:'Yetkisiz oda'});
 if(room.phase!=='finished')return send(409,{error:'Açık artırma tamamlanmadı'});
 try{requireBattleNotCancelled(room)}catch(e){return send(e.status||409,{error:e.message,...(e.cancellation?{cancellation:e.cancellation}:{})})}
 const preparationId=cancellationMatchId(room);battlePreparationFlights.set(preparationId,(battlePreparationFlights.get(preparationId)||0)+1);
 try{
 const currentKey=(String(room.matchNumber||1)+':'+String(room.created)+(room.seriesState?.round>1?':r'+room.seriesState.round:''));
 if(req.method==='POST'&&body.matchKey!==undefined&&body.matchKey!==currentKey)return send(409,{error:'Diziliş başka bir maça ait.'});
 const mode=noteCommanderSelectionClient(room,seat,req,{body,searchParams:url.searchParams});
 const player=room.players[seat];
 const response=await serializeCommanderSelection(room,async()=>{
 requireBattleNotCancelled(room);
 if(rooms.get(room.code)!==room||room.players[seat]!==player||cancellationMatchId(room)!==preparationId)error('Maç değişti.',409);
 const state=auctionRoomToBattleState(room),teams=prepareBattleTeams(state);
 const metadata=preparationTeams(teams),sync=ensureBattlePreparation(room,metadata),matchKey=sync.key;
 if(req.method==='POST'&&body.matchKey!==undefined&&body.matchKey!==matchKey)error('Diziliş başka bir maça ait.',409);
 // Computer opponent locks its server-owned formation and commander.
 prepareBotCommanderSelection(room,sync,teams);
 // Re-entering a confirmed formation returns the existing battle without changing it.
 if(req.method==='POST'&&!sync.ready[seat]){
 if(!validateFormation(body,metadata[seat]))error('Geçersiz diziliş veya kart türü',400);
 recordRoomAction(room,{action:'ready',seat});roomPresence.touch(room,seat);
 sync.ready[seat]={positions:[...body.positions],lanes:[...body.lanes],roles:[...body.roles]};
 sync.drafts[seat]=sync.ready[seat];
 markRoom(room);
 }
 await readLegacyMatchCommanderSelection(room,sync,seat,mode,preparationId);
 requireBattleNotCancelled(room);
 if(rooms.get(room.code)!==room||room.players[seat]!==player||room.battleSync!==sync||cancellationMatchId(room)!==preparationId)error('Maç değişti.',409);
 startSelectedCommanderBattle(room,sync,teams,state);
 return battlePreparationResponse(room,sync,seat);
 });
 return send(200,response);
 }catch(e){return send(e.status||422,{error:e.message,...(e.cancellation?{cancellation:e.cancellation}:{})})}finally{const remaining=(battlePreparationFlights.get(preparationId)||1)-1;if(remaining)battlePreparationFlights.set(preparationId,remaining);else battlePreparationFlights.delete(preparationId)}
}
if(url.pathname==='/api/battle-auction-commanders'&&(req.method==='GET'||req.method==='POST')){
 let body;
 if(req.method==='POST'){
  let raw='';for await(const chunk of req){raw+=chunk;if(raw.length>5000)return send(413,{error:'İstek çok büyük'});}
  try{body=JSON.parse(raw);}catch{return send(400,{error:'Geçersiz JSON'});}
 }else body=Object.fromEntries(url.searchParams);
 const room=rooms.get(String(body?.code||'').toUpperCase()),seat=room?.players?.findIndex(p=>p?.token===body?.token)??-1;
 if(!room||seat<0)return send(403,{error:'Yetkisiz oda'});
 if(room.phase!=='finished')return send(409,{error:'Açık artırma tamamlanmadı'});
 try{requireBattleNotCancelled(room)}catch(e){return send(e.status||409,{error:e.message,...(e.cancellation?{cancellation:e.cancellation}:{})})}
 if(body.matchKey!==(String(room.matchNumber||1)+':'+String(room.created)+(room.seriesState?.round>1?':r'+room.seriesState.round:'')))return send(409,{error:'Komutan seçimi başka bir maça ait.'});
 // Latch before queueing: an older legacy request may currently be awaiting its
 // profile read. Its post-read guard must see this modern client's requirement.
 // The shared observer still defers updates while cancellation/idle is reserved.
 noteCommanderSelectionClient(room,seat,req,{body,searchParams:url.searchParams},true);
 const preparationId=cancellationMatchId(room),player=room.players[seat];
 battlePreparationFlights.set(preparationId,(battlePreparationFlights.get(preparationId)||0)+1);
 try{
  const response=await serializeCommanderSelection(room,async()=>{
   requireBattleNotCancelled(room);
   if(rooms.get(room.code)!==room||room.players[seat]!==player||cancellationMatchId(room)!==preparationId)error('Maç değişti.',409);
   const state=auctionRoomToBattleState(room),teams=prepareBattleTeams(state),metadata=preparationTeams(teams),sync=ensureBattlePreparation(room,metadata);
   if(body.matchKey!==sync.key)error('Komutan seçimi başka bir maça ait.',409);
   let formation=sync.ready[seat];
   if(req.method==='POST'){
    if(!validateFormation(body.formation,metadata[seat]))error('Geçersiz diziliş veya kart türü',400);
    formation=formation||copyPreparationFormation(body.formation);
   }else if(!formation)error('Önce dizilişini onaylamalısın.',409);
   const profile=sync.commanderChoices[seat]||await readMatchCommanderProfile(player.accountId);
   requireBattleNotCancelled(room);
   if(rooms.get(room.code)!==room||room.players[seat]!==player||room.battleSync!==sync||cancellationMatchId(room)!==preparationId)error('Maç değişti.',409);
   // Project only this player's requested formation. Never save a preview as a
   // draft or leak an opponent's hidden commander into engine calculations.
   const projected={...sync,ready:[...sync.ready],drafts:[...sync.drafts]};
   projected.ready[seat]=formation;
   const cards=orderedPreparationTeams(teams,projected);
   const preview=commanderSelectionPreview(cards[0],cards[1],{seat,remainingCredits:[state.remainingCreditsA,state.remainingCreditsB],profile});
   return {matchKey:sync.key,seriesCommander:room.seriesState?.round>1&&room.seriesState.commanders?.[seat]?{commanderId:room.seriesState.commanders[seat].commanderId}:null,...preview,preparation:{matchKey:sync.key,...copyPreparationFormation(formation),ready:Boolean(sync.ready[seat])},selection:sync.commanderChoices[seat],ready:sync.commanderChoices.map(Boolean),started:Boolean(sync.result)};
  });
  return send(200,response);
 }catch(e){return send(e.status||422,{error:e.message,...(e.cancellation?{cancellation:e.cancellation}:{})});}
 finally{const remaining=(battlePreparationFlights.get(preparationId)||1)-1;if(remaining)battlePreparationFlights.set(preparationId,remaining);else battlePreparationFlights.delete(preparationId);}
}
if(url.pathname==='/api/battle-auction-commander'&&req.method==='POST'){
 let raw='';for await(const chunk of req){raw+=chunk;if(raw.length>5000)return send(413,{error:'İstek çok büyük'});}
 let body;try{body=JSON.parse(raw);}catch{return send(400,{error:'Geçersiz JSON'});}
 let room,seat;try{({r:room,seat}=authorize(body));}catch(e){return send(e.status||403,{error:e.message});}
 if(room.phase!=='finished')return send(409,{error:'Açık artırma tamamlanmadı'});
 if(!resolveCommander(body.commanderId))return send(400,{error:'Geçersiz komutan.'});
 if(body.matchKey!==(String(room.matchNumber||1)+':'+String(room.created)+(room.seriesState?.round>1?':r'+room.seriesState.round:'')))return send(409,{error:'Komutan seçimi başka bir maça ait.'});
 try{requireBattleNotCancelled(room)}catch(e){return send(e.status||409,{error:e.message,...(e.cancellation?{cancellation:e.cancellation}:{})})}
 noteCommanderSelectionClient(room,seat,req,{body},true);
 const preparationId=cancellationMatchId(room),player=room.players[seat];battlePreparationFlights.set(preparationId,(battlePreparationFlights.get(preparationId)||0)+1);
 try{
  const response=await serializeCommanderSelection(room,async()=>{
   requireBattleNotCancelled(room);
   if(rooms.get(room.code)!==room||room.players[seat]!==player||cancellationMatchId(room)!==preparationId)error('Maç değişti.',409);
   const state=auctionRoomToBattleState(room),teams=prepareBattleTeams(state),sync=ensureBattlePreparation(room,preparationTeams(teams));
   if(body.matchKey!==sync.key)error('Komutan seçimi başka bir maça ait.',409);
   const combined=body.formation!==undefined;
   if(combined){
    if(!validateFormation(body.formation,preparationTeams(teams)[seat]))error('Geçersiz diziliş veya kart türü',400);
    if(sync.ready[seat]&&!samePreparationFormation(sync.ready[seat],body.formation))error('Hazır diziliş değiştirilemez.',409);
   }else if(!sync.ready[seat])error('Önce dizilişini onaylamalısın.',409);
   if(sync.commanderChoices[seat]){
    if(sync.commanderChoices[seat].commanderId!==body.commanderId)error('Bu maçın komutanı zaten onaylandı.',409);
    prepareBotCommanderSelection(room,sync,teams);startSelectedCommanderBattle(room,sync,teams,state);
    return {...battlePreparationResponse(room,sync,seat),...(combined?{preparation:preparationView(sync,seat)}:{})};
   }
   if(sync.result)error('Savaş zaten başladı.',409);
   // Later battles of a series reuse the commander locked in the first battle.
   const carried=room.seriesState?.round>1?room.seriesState.commanders?.[seat]:null;
   if(carried&&carried.commanderId!==body.commanderId)error('Komutan seri boyunca aynı kalır.',409);
   const profile=await readMatchCommanderProfile(room.players[seat].accountId,{firstCommanderId:body.commanderId});
   requireBattleNotCancelled(room);
   if(rooms.get(room.code)!==room||room.players[seat]!==player||room.battleSync!==sync||cancellationMatchId(room)!==preparationId)error('Maç değişti.',409);
   if(!profile)error('Komutan profili okunamadı. Tekrar dene.',503);
   const choice={commanderId:body.commanderId,levels:{...(carried?.levels||profile.levels)},...([0,1,2].includes(body.normalStyle)?{normalStyle:body.normalStyle}:{})};
   // Commit both gates only after profile resolution succeeds. No await between
   // these writes: failed or uncertain account reads leave formation editable.
   if(combined&&!sync.ready[seat]){sync.ready[seat]=copyPreparationFormation(body.formation);sync.drafts[seat]=sync.ready[seat];}
   sync.commanderChoices[seat]=choice;
   sync.commanderChoiceSources[seat]='explicit';
   recordRoomAction(room,{action:'commander',seat});roomPresence.touch(room,seat);
   prepareBotCommanderSelection(room,sync,teams);
   startSelectedCommanderBattle(room,sync,teams,state);markRoom(room);
   return {...battlePreparationResponse(room,sync,seat),...(combined?{preparation:preparationView(sync,seat)}:{})};
  });
  return send(200,response);
 }catch(e){return send(e.status||422,{error:e.message,...(e.cancellation?{cancellation:e.cancellation}:{})});}
 finally{const remaining=(battlePreparationFlights.get(preparationId)||1)-1;if(remaining)battlePreparationFlights.set(preparationId,remaining);else battlePreparationFlights.delete(preparationId);}
}
if(req.method==='POST'&&url.pathname==='/api/battle-auction-formation'){
 let raw='';for await(const chunk of req){raw+=chunk;if(raw.length>4000)return send(413,{error:'İstek çok büyük'})}
 let body;try{body=JSON.parse(raw)}catch{return send(400,{error:'Geçersiz JSON'})}
 const room=rooms.get(String(body?.code||'').toUpperCase()),seat=room?.players?.findIndex(p=>p?.token===body?.token)??-1;
 if(!room||seat<0)return send(403,{error:'Yetkisiz oda'});
 if(room.phase!=='finished')return send(409,{error:'Açık artırma tamamlanmadı'});
 try{
  const teams=preparationTeams(prepareBattleTeams(auctionRoomToBattleState(room))),sync=ensureBattlePreparation(room,teams);
  if(body.matchKey!==sync.key)return send(409,{error:'Diziliş başka bir maça ait.'});
  noteCommanderSelectionClient(room,seat,req,{body});
  if(sync.ready[seat]||sync.result)return send(409,{error:'Hazır diziliş değiştirilemez.'});
  if(!validateFormation(body,teams[seat]))return send(400,{error:'Geçersiz diziliş veya kart türü'});
  recordRoomAction(room,{action:'formation',seat});roomPresence.touch(room,seat);
  sync.drafts[seat]={positions:[...body.positions],lanes:[...body.lanes],roles:[...body.roles]};
  markRoom(room);
  return send(200,{preparation:preparationView(sync,seat)});
 }catch(e){return send(e.status||422,{error:e.message,...(e.cancellation?{cancellation:e.cancellation}:{})})}
}
if(url.pathname==='/api/series-choice'&&(req.method==='GET'||req.method==='POST')){
 let body;
 if(req.method==='POST'){let raw='';for await(const chunk of req){raw+=chunk;if(raw.length>2000)return send(413,{error:'İstek çok büyük'})}try{body=JSON.parse(raw)}catch{return send(400,{error:'Geçersiz JSON'})}}
 else body={code:url.searchParams.get('code'),token:url.searchParams.get('token')};
 const room=rooms.get(String(body?.code||'').toUpperCase()),seat=room?.players?.findIndex(p=>p?.token===body?.token)??-1;
 if(!room||seat<0)return send(403,{error:'Oda veya oyuncu yetkisi geçersiz.'});
 if(room.phase!=='finished')return send(409,{error:'Açık artırma henüz bitmedi.'});
 try{
  if(req.method==='POST'){
   if(room.matchSettled)error('Seri tamamlandı.',409);
   if(body.round!==undefined&&body.round!==room.seriesState?.round)error('Tur değişti. Sayfayı yenile.',409);
   submitSeriesChoice(room,seat,body.choice);
   recordRoomAction(room,{action:'series',seat});roomPresence.touch(room,seat);
   markRoom(room);
   if(seriesChoicesDue(room))startNextSeriesBattle(room);else publish(room);
  }
  const view=team=>team.map(card=>({...seriesHeroInfo(card.id),stars:card.stars||0}));
  return send(200,{seat,battleKey:battleRoundKey(room),series:seriesView(room,seat,{heroInfo:seriesHeroInfo}),seriesReward:seriesRewardView(room,seat),teams:room.players.map(player=>view(player.team)),names:room.players.map(player=>player?.name||'Oyuncu'),mode:room.mode,serverNow:Date.now()});
 }catch(e){return send(e.status||422,{error:e.message})}
}
if(req.method==='GET'&&url.pathname==='/api/battle-auction-team'){
 const room=rooms.get(String(url.searchParams.get('code')||'').toUpperCase());
 const seat=room?.players?.findIndex(p=>p?.token===url.searchParams.get('token'))??-1;
 if(!room||seat<0)return send(403,{error:'Oda veya oyuncu yetkisi geçersiz.'});
 if(room.phase!=='finished')return send(409,{error:'Açık artırma henüz bitmedi.'});
 try{
  const state=auctionRoomToBattleState(room);
  const teams=prepareBattleTeams(state);
  const sync=ensureBattlePreparation(room,preparationTeams(teams));
  noteCommanderSelectionClient(room,seat,req,{searchParams:url.searchParams});
  return send(200,{ready:true,seat,commanderSelection:{ready:sync.commanderChoices.map(Boolean),profile:sync.commanderChoices[seat]?structuredClone(sync.commanderChoices[seat]):null},arenaPresentation:roomArenaPresentation(room),preparation:preparationView(sync,seat),credits:[state.remainingCreditsA,state.remainingCreditsB],teams:teams.map(team=>team.map(card=>{const hero=battleRoster.find(h=>h.id===card.id);return {...card,name:hero.name,universe:hero.universe,role:hero.role,displayRole:hero.displayRole||hero.role,laneModifiers:hero.laneModifiers}}))});
 }catch(e){return send(e.status||422,{error:e.message,...(e.cancellation?{cancellation:e.cancellation}:{})})}
}
if(req.method==='GET'&&url.pathname==='/api/battle-room'){const session=battleSessions.get(String(url.searchParams.get('code')||'').toUpperCase());const view=session&&battleSessionView(session,url.searchParams.get('token'));return view?send(200,view):send(404,{error:'Oda veya oturum bulunamadı.'})}
if(req.method==='POST'&&url.pathname==='/api/battle-room'){let raw='';for await(const chunk of req){raw+=chunk;if(raw.length>4000)return send(413,{error:'İstek çok büyük'})}let body;try{body=JSON.parse(raw)}catch{return send(400,{error:'Geçersiz veri'})}const action=body?.action;let session;if(action==='create'){let code;do{code=String(100000+crypto.randomInt(900000))}while(battleSessions.has(code));session={code,created:Date.now(),players:[{token:crypto.randomBytes(24).toString('hex'),ready:false,positions:null},null],result:null};startRoomArenaTheme(session);battleSessions.set(code,session);return send(200,{...battleSessionView(session,session.players[0].token),token:session.players[0].token})}
 session=battleSessions.get(String(body?.code||'').toUpperCase());if(!session)return send(404,{error:'Oda bulunamadı'});
 if(action==='join'){if(session.players[1]&&!session.players[1].left)return send(409,{error:'Oda dolu'});session.players[1]={token:crypto.randomBytes(24).toString('hex'),ready:false,positions:null};return send(200,{...battleSessionView(session,session.players[1].token),token:session.players[1].token})}
 const seat=session.players.findIndex(p=>p?.token===body?.token);if(seat<0||session.players[seat].left)return send(403,{error:'Geçersiz oturum'});if(action==='leave'){session.players[seat].left=true;session.players[seat].ready=false;if(session.players.every(p=>!p||p.left))battleSessions.delete(session.code);return send(200,{ok:true,left:true})}if(action==='ready'){if(!validBattlePositions(body.positions))return send(400,{error:'Geçersiz diziliş'});if(session.result)return send(409,{error:'Savaş başladı'});if(!Array.isArray(body.lanes)||body.lanes.length!==5||body.lanes.some(l=>l!=='front'&&l!=='back'))return send(400,{error:'Geçersiz ön/arka saf dizilişi'});if(!Array.isArray(body.roles)||body.roles.length!==5||body.roles.some(role=>!['tank','fighter','energy','assassin','support'].includes(role)))return send(400,{error:'Geçersiz savaş rolü'});session.players[seat].roles=body.roles;session.players[seat].lanes=body.lanes;session.players[seat].positions=body.positions;session.players[seat].ready=true;if(session.players.every(p=>p?.ready))session.result=battleSessionResult(session);return send(200,battleSessionView(session,body.token))}return send(400,{error:'Geçersiz işlem'})}
if(req.method==='POST'&&url.pathname==='/api/commander-manual-demo'){
 // Isolated training arena: fixed server-side teams, no rooms, accounts, currency or payouts.
 let raw='';for await(const chunk of req){raw+=chunk;if(raw.length>6000)return send(413,{error:'İstek çok büyük'})}
 let body;try{body=JSON.parse(raw)}catch{return send(400,{error:'Geçersiz JSON'})}
 const commanderId=String(body?.commanderId||'');if(!resolveCommander(commanderId))return send(400,{error:'Geçersiz komutan'});
 const actions=body?.actions;if(!Array.isArray(actions)||actions.length>15||actions.some(a=>!a||!Number.isInteger(a.round)||a.round<1||a.round>15||!['normal','ultimate'].includes(a.ability)||(a.targetIds!==undefined&&(!Array.isArray(a.targetIds)||a.targetIds.length!==1||typeof a.targetIds[0]!=='string'||a.targetIds[0].length>120))))return send(400,{error:'Geçersiz yetenek listesi'});
 const seen=new Set();if(actions.some(a=>{if(seen.has(a.round))return true;seen.add(a.round);return false}))return send(400,{error:'Bir turda yalnızca bir yetenek kullanılabilir'});
 const idsA=["original:01", "original:02", "original:03", "original:04", "original:05"];
 const idsB=["original:06", "original:07", "original:08", "original:09", "original:10"];
 const cards=ids=>ids.map((id,i)=>({id,power:stablePower(id),lane:i<2?'front':'back'}));
 const commander={commanderId,levels:{attack:0,defense:0,magic:0,support:0}};
 try{const result=simulateRosterBattle(cards(idsA),cards(idsB),{seed:'manual-commander-training-v1',maxRounds:15,commanders:[commander,null],commanderActions:actions.map(a=>({side:0,round:a.round,ability:a.ability,...(a.targetIds?{targetIds:a.targetIds}:{})}))});return send(200,{rounds:result.rounds,winner:result.winner,commanderResourcesByRound:result.commanderResourcesByRound,teams:result.teams.map(team=>team.map(u=>({id:u.id,name:u.name,maxHp:u.maxHp}))),log:result.log});}
 catch(e){return send(400,{error:e.message})}
}
if(req.method==='GET'&&url.pathname==='/api/arena-3d-demo'){
 // Fixed, public rehearsal. No supplied teams, rooms, identities or gold operations.
 return send(200,arena3dDemo??=(createArena3dDemo()));
}
if(req.method==='GET'&&url.pathname.startsWith('/vendor/three-0.186.1/')){
 const name=url.pathname.slice('/vendor/three-0.186.1/'.length);
 const allowed={'three.module.js':'build/three.module.js','three.core.js':'build/three.core.js','addons/environments/RoomEnvironment.js':'examples/jsm/environments/RoomEnvironment.js','addons/loaders/GLTFLoader.js':'examples/jsm/loaders/GLTFLoader.js','addons/utils/BufferGeometryUtils.js':'examples/jsm/utils/BufferGeometryUtils.js','addons/utils/SkeletonUtils.js':'examples/jsm/utils/SkeletonUtils.js'};
 if(!Object.hasOwn(allowed,name))return send(404,{error:'Bulunamadı'});
 if(!threeAssetCache.has(name)){const raw=fs.readFileSync(path.join(root,'node_modules/three',allowed[name]));threeAssetCache.set(name,{raw,gzip:gzipSync(raw)});}
 const gzip=/\bgzip\b/.test(req.headers['accept-encoding']||'');
 res.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8','Cache-Control':'public, max-age=31536000, immutable','Vary':'Accept-Encoding',...(gzip?{'Content-Encoding':'gzip'}:{})});
 res.end(threeAssetCache.get(name)[gzip?'gzip':'raw']);return;
}
if(req.method==='GET'&&url.pathname==='/api/battle-preview'){
 // Fixed public demo teams. This endpoint never accesses rooms, accounts or wallets.
 const idsA=["original:01", "original:02", "original:03", "original:04", "original:05"];
 const idsB=["original:06", "original:07", "original:08", "original:09", "original:10"];
 const roles=['tank','fighter','energy','assassin','support'];
 const selected=String(url.searchParams.get('roles')||'').split(',');
 if(selected.length!==5||selected.some(role=>!roles.includes(role)))return send(400,{error:'Beş geçerli rol seçilmelidir.'});
 const positions=String(url.searchParams.get('positions')||'0,1,2,3,4').split(',').map(Number);
 if(positions.length!==5||new Set(positions).size!==5||positions.some(n=>!Number.isInteger(n)||n<0||n>4))return send(400,{error:'Beş farklı yuva seçilmelidir.'});
 const cards=(ids,custom)=>ids.map((id,i)=>({id,power:stablePower(id),...(custom?{role:selected[i]}:{})}));
 const chosen=cards(idsA,true);
 const laneParam=String(url.searchParams.get('lanes')||'front,front,back,back,back').split(',');if(laneParam.length!==5||laneParam.some(l=>l!=='front'&&l!=='back'))return send(400,{error:'Geçersiz saf'});const ordered=positions.map((heroIndex,i)=>({...chosen[heroIndex],lane:laneParam[i],role:selected[i]}));
 const result=simulateRosterBattle(ordered,cards(idsB,false),{seed:'hero-auction-preview-v1'});
 return send(200,{demo:true,winner:result.winner,rounds:result.rounds,teams:result.teams,initialShields:result.initialShields,log:result.log});
}
if(req.method==='GET'&&url.pathname==='/api/events'){const r=rooms.get((url.searchParams.get('code')||'').toUpperCase());const t=url.searchParams.get('token');const seat=r?.players.findIndex(p=>p&&p.token===t)??-1;const loggedIn=readLogin(url.searchParams.get('authToken'));if(!r||seat<0||!loggedIn||r.players[seat].accountId!==loggedIn.sub)return send(403,{error:'Yetkisiz'});requireRoomOpen(r);noteCommanderSelectionClient(r,seat,req,{searchParams:url.searchParams});const presenceHandle=roomPresence.connect(r,seat);req.once('close',()=>{roomPresence.disconnect(r,presenceHandle);publishPresenceTransition(r);});roomRequestFlights.set(r,(roomRequestFlights.get(r)||0)+1);try{await hydrateAuctionCommanders(r)}finally{const n=(roomRequestFlights.get(r)||1)-1;if(n)roomRequestFlights.set(r,n);else roomRequestFlights.delete(r);}publishPresenceTransition(r);res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-cache','Connection':'keep-alive','X-Accel-Buffering':'no'});res.write(`data: ${JSON.stringify(publicRoom(r,seat))}\n\n`);const clients=listeners.get(r.code)||new Set();clients.add({res,seat,token:t,accountId:loggedIn.sub,roomCreated:r.created});listeners.set(r.code,clients);const heartbeat=setInterval(()=>{if(!res.destroyed)res.write(': heartbeat\n\n')},15000);req.on('close',()=>{clearInterval(heartbeat);for(const c of clients)if(c.res===res)clients.delete(c);if(!clients.size)listeners.delete(r.code)});return}
if(req.method==='GET'&&url.pathname==='/api/heroes'){return send(200,{heroes:battleRoster.map(h=>({id:h.id,name:h.name,universe:h.universe,role:h.role,displayRole:h.displayRole||h.role,power:stablePower(h.id),rarity:h.rarity||null,portrait:h.portrait||null,stats:h.stats||null,active:h.active||null,passive:h.passive||null,laneModifiers:h.laneModifiers||null}))});}
if(req.method==='GET'&&url.pathname==='/api/art'){
 const universe=url.searchParams.get('universe')||'';
 const name=url.searchParams.get('name')||'';
 if(universe!=='original'||name.length>100||!(catalogue.has(`${universe}:${name.toLowerCase()}`)||(universe==='original'&&battleRoster.some(hero=>hero.universe==='original'&&hero.name.toLocaleLowerCase('tr-TR')===name.toLocaleLowerCase('tr-TR')))))return send(400,{error:'Geçersiz karakter'});
 const key=universe+':'+name.toLowerCase();
 if(!artCache.has(key)){
  const result=await lookupCharacterInfo(universe,name);
  artCache.set(key,result);
 }
 const art=artCache.get(key);
 const hero=battleRoster.find(h=>h.universe===universe&&h.name.toLocaleLowerCase('tr-TR')===name.toLocaleLowerCase('tr-TR'));
 return send(200,hero?{...art,role:hero.role,active:hero.active||null,passive:hero.passive||null,laneModifiers:hero.laneModifiers||null}:art);
}
if(req.method==='GET'&&url.pathname==='/api/online'){
 const id=url.searchParams.get('visitor')||'';
 if(!/^[a-zA-Z0-9_-]{12,90}$/.test(id))return send(400,{error:'Geçersiz ziyaretçi'});
 const code=(url.searchParams.get('code')||'').toUpperCase();
 const t=url.searchParams.get('token')||'';
 const r=rooms.get(code);
 const belongs=!!r&&r.players.some(p=>p&&p.token===t);
 onlineVisitors.set(id,{seen:Date.now(),code:belongs?code:null});
 return send(200,onlineStats());
}
if(req.method==='GET'&&url.pathname==='/api/info')return send(200,{matchCommanderSelection:1,commanderCampaign:{available:commanderCampaignAvailable(),version:CAMPAIGN_VERSION},campaignMeasurement:{enabled:campaignPolicy.enabled&&campaignStorageReady,campaigns:campaignPolicy.enabled&&campaignStorageReady?campaignPolicy.campaigns:[]},botEconomy:{...BOT_ECONOMY,available:botEconomyReady&&magicDustPolicy.enabled&&!previewGuestMode&&!paidEntryMaintenance.isPaused()},playerAnalytics:{enabled:playerAnalyticsPolicy.enabled&&playerAnalyticsStorageReady,retentionDays:playerAnalyticsPolicy.retentionDays},catalogueCount:catalogue.size,paidMatches:{paused:paidEntryMaintenance.isPaused()},victoryChests:{enabled:victoryChestPolicy.enabled,available:victoryChestPolicy.enabled&&victoryChestStorageReady&&victoryChestCreditHealthy,goldOptions:victoryChestPolicy.config?.gold||[],goldWeights:victoryChestPolicy.config?.goldWeights||[],magicDustOptions:victoryChestPolicy.config?.magicDust||[],magicDustChance:(victoryChestPolicy.config?.magicDustChance??0)/100,diamondChance:(victoryChestPolicy.config?.diamondChance??0)/100},counts:Object.fromEntries(['original'].map(k=>[k,[...catalogue.values()].filter(x=>x.universe===k).length]))});
if(req.method==='POST'&&url.pathname.startsWith('/api/')){let raw='';for await(const chunk of req){raw+=chunk;if(raw.length>12000)error('İstek çok büyük.')}let body;try{body=JSON.parse(raw)}catch{error('Geçersiz JSON')}return send(200,await api(url.pathname,body,req))}
if(req.method==='GET'&&(url.pathname==='/crazygames'||url.pathname.startsWith('/crazygames/'))){
 if(url.pathname==='/crazygames'){res.writeHead(302,{Location:'/crazygames/'});res.end();return}
 const relative=decodeURIComponent(url.pathname.slice('/crazygames/'.length))||'index.html';
 // Public game assets only; admin and development screens are not submission pages.
 if(/(?:^|\/)(?:admin|commander-training)(?:\.|$)/.test(relative))return send(404,{error:'Bulunamadı'});
 const file=path.resolve(root,'public',relative==='privacy'?'privacy.html':relative);
 if(!file.startsWith(path.join(root,'public')+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())return send(404,{error:'Bulunamadı'});
 const ext=path.extname(file);
 await serveStaticAsset(req,res,file,{ext,type:mime[ext]||'application/octet-stream',cacheControl:arenaDecorativeCacheControl(path.relative(path.join(root,'public'),file)),variant:'crazygames',transform:ext==='.html'||ext==='.js'?source=>crazyGamesSource(source,ext):null});return;
}
if(req.method==='GET'){const staticPath=url.pathname==='/'?'index.html':url.pathname==='/privacy'?'privacy.html':url.pathname==='/admin'?'admin.html':decodeURIComponent(url.pathname);const file=path.join(root,'public',staticPath);if(!file.startsWith(path.join(root,'public')+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())return send(404,{error:'Bulunamadı'});const ext=path.extname(file);if(staticPath==='admin.html'||staticPath==='/admin.html')res.setHeader('Content-Security-Policy',"frame-ancestors 'none'");await serveStaticAsset(req,res,file,{ext,type:mime[ext]||'application/octet-stream',cacheControl:arenaDecorativeCacheControl(path.relative(path.join(root,'public'),file))});return}send(405,{error:'İzin verilmeyen yöntem'});}catch(e){if(res.headersSent){res.destroy();return}send(e.status||500,{error:e.status?e.message:'Sunucu hatası'})}});
// Arena exemption applies to inactivity, not indefinite storage of a completed
// match. Retire only terminal rooms after the existing 24-hour retention window,
// and never remove evidence while a result or persistence operation is pending.
function expireRetainedRooms(now=Date.now()){
 if(database&&!databaseReady||socialSaveNeedsConfirmation)return;
 for(const [id,r] of rooms){
  if(r.matchSettled!==true&&!(r.phase==='cancelled'&&!r.entryPaid))continue;
  const matchId=cancellationMatchId(r),liveKey=liveArenaMatchKeys.get(id),live=liveKey&&liveArenaLifecycle.status(liveKey);
  if(live&&!live.finished||r.battleSync?.result?.live&&!r.battleSync.result.finished)continue;
  if(auctionAdmissions.has(r)||idleRoomJobs.has(id)||isCancellationReserved(r)||roomRequestFlights.has(r)||roomFlushes.has(id)||battlePreparationFlights.has(matchId)||r.pendingDisconnectForfeit||r.battleSettlementPending||r.botSettlementPending||r.victoryChestPending||pendingVictoryChests.has(matchId)||victoryChestFlights.has(matchId)||botSettlementFlights.has(matchId)||botSettlementJobs.has(matchId))continue;
  const awardIds=[matchId,...[0,1].map(seat=>`${id}:refund:${seat}:${r.matchNumber||1}:${r.created}`)];
  if(awardIds.some(key=>pendingGold.has(key)))continue;
  const age=now-(r.idleClosed?.at||r.lastActivity||r.created);
  if(age<=24*3600_000)continue;
  liveArenaLifecycle.endRoom(id);liveArenaMatchKeys.delete(id);
  rooms.delete(id);dirtyRooms.add(id);waiting.delete(id);
  const clients=listeners.get(id);if(clients){for(const c of clients){try{c.res.end()}catch{}}listeners.delete(id)}
 }
}
setInterval(()=>{for(const r of rooms.values()){
// Reservations are process-local and never survive a restart or enter room JSON.
if(auctionAdmissions.has(r)||idleRoomJobs.has(r.code)||r.idleClosed||r.pendingDisconnectForfeit)continue;
initializeIdleRoom(r);publishPresenceTransition(r);
if(startIdleRoomDecision(r))continue;
if(r.phase==='matching'&&Date.now()-r.created>=60000){waiting.delete(r.code);r.phase='bot_offer';r.deadline=null;publish(r);}
if(r.phase==='finished'&&seriesChoicesDue(r)){try{startNextSeriesBattle(r)}catch(e){console.error('Series round start:',e.message)}}
tickBotBattle(r);
if(r.phase!=='auction')continue;
// A new round must start with a fresh timer and must never be deleted mid-match.
if(!r.deadline)r.deadline=Date.now()+20000;
if(r.players[r.turn].credits<=r.topBid&&r.topSeat!==null){finishAuction(r);publish(r);continue;}
if(r.mode==='bot'&&r.turn===1){
 const card=r.cards[r.round],bot=r.players[1],human=r.players[0];
 const offer=r.topBid+1,difficulty=r.difficulty||'medium';
 // Do not pass hidden exact powers or unrevealed cards to auction decisions.
 const publicPlayer=p=>({credits:p.credits,team:p.team.map(c=>({id:c.id,role:catalogue.get(c.id)?.role,rarity:rarityForPower(c.power)}))});
 const willBid=chooseBotBid({difficulty,card:{id:card.id,role:catalogue.get(card.id)?.role,rarity:rarityForPower(card.power)},bot:publicPlayer(bot),human:publicPlayer(human),round:r.round,topBid:r.topBid,campaignStage:r.commanderCampaign?.stage});
 if(willBid){r.topBid=offer;r.topSeat=1;r.openingPassSeat=null;log(r,`Bilgisayar ${offer} kredi teklif etti.`);if(human.credits<=offer)finishAuction(r);else{r.turn=0;r.deadline=Date.now()+20000;}}
 else if(r.topSeat!==null){log(r,'Bilgisayar pas geçti.');finishAuction(r);}
 else if(r.openingPassSeat===0){finishUnbidCard(r);}
 else{r.openingPassSeat=1;r.turn=0;r.deadline=Date.now()+20000;log(r,'Bilgisayar pas geçti. Sıra sende.');}
 r.lastActivity=Date.now();publish(r);continue;
}
if(r.deadline&&Date.now()>=r.deadline){const expiredSeat=r.turn;log(r,`${r.players[expiredSeat].name} süresi dolduğu için otomatik pas geçti.`);if(r.topSeat!==null){finishAuction(r);}else if(r.openingPassSeat===1-expiredSeat){finishUnbidCard(r);}else{r.openingPassSeat=expiredSeat;r.turn=1-expiredSeat;r.deadline=Date.now()+20000;log(r,`Sıra ${r.players[r.turn].name} oyuncusuna geçti.`);}r.lastActivity=Date.now();publish(r);}
}expireRetainedRooms();for(const [id,w]of waiting)if(!rooms.has(w.code)||Date.now()-w.created>60000)waiting.delete(id)},500).unref();
setInterval(()=>{for(const job of idleRoomJobs.values())if(!job.running)void runIdleRoomJob(job);flushRooms().catch(e=>console.error('Database flush:',e.message));flushGold().catch(e=>console.error('Gold flush:',e.message));flushSeriesCurrency().catch(e=>console.error('Series reward flush:',e.message));flushVictoryChests().catch(e=>console.error('Chest flush:',e.message));flushBotSettlements().catch(e=>console.error('Bot settlement:',e.message));reconcileBotAdmissions().catch(e=>console.error('Bot admission:',e.message))},1000).unref();
initializeDatabase().then(initializePaidEntryMaintenance).then(initializeVictoryChests).then(initializeBotEconomy).then(initializeCommanderCampaign).then(initializePlayerAnalytics).then(initializeIdleRooms).then(()=>{void initializeCampaignMeasurement();server.listen(PORT,'0.0.0.0',()=>console.log(`Hero Auction http://localhost:${PORT} | characters: ${catalogue.size}`));});

// Moderation evidence expiry only; no account deletion or native transport changes.
setInterval(()=>{if(moderationReady&&(!database||databaseReady))moderation.prune().catch(e=>console.error('Moderation retention cleanup:',e.message))},3600000).unref();

// Only preflight and bounded expiry: applying migrations is a separate release action.
async function initializePlayerAnalytics(){
 if(!database||!databaseReady)return;
 try{playerLocationsStorageReady=await preflightPlayerLocations(database);playerAnalyticsStorageReady=await preflightPlayerAnalytics(database);if(playerAnalyticsStorageReady)await cleanupPlayerAnalytics({database,policy:playerAnalyticsPolicy});}
 catch{playerAnalyticsStorageReady=false;console.error('Player session storage unavailable.');}
}
setInterval(()=>{if(playerAnalyticsStorageReady&&database&&databaseReady)cleanupPlayerAnalytics({database,policy:playerAnalyticsPolicy}).catch(()=>console.error('Player session retention cleanup unavailable.'))},3600000).unref();

// Optional measurement never migrates or gates gameplay; expiry runs even with collection off.
async function initializeCampaignMeasurement(){
 if(!database||!databaseReady)return;
 try{campaignStorageReady=await preflightCampaignMeasurement(database);if(campaignStorageReady)await cleanupCampaignMeasurement({database});}
 catch{campaignStorageReady=false;console.error('Campaign measurement storage unavailable.');}
}
setInterval(()=>{if(campaignStorageReady&&database&&databaseReady)cleanupCampaignMeasurement({database}).catch(()=>console.error('Campaign retention cleanup unavailable.'))},3600000).unref();
