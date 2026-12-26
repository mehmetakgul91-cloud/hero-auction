import {createRevealedTeams,renderDeliveryPortraits} from '../public/auction-delivery-portraits.js';
import {deliveryBox,deliveryDocument} from './helpers/delivery-dom.mjs';
import {watchRoomDeparture} from '../public/room-return-window.js';
import {roomResumePath} from '../public/room-resume.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {auctionMatchKey,isStaleAuctionSnapshot,createTailReceipts} from '../public/auction-delivery-state.js';
import {collectTailAwards} from '../public/auction-tail-reveal.js';
import {collectOfferedAwards,displaySeat} from '../public/auction-awards.js';
const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
const card=n=>({name:'Hero '+n,universe:'original',cost:n%4+2,rarity:['common','advanced','rare','legendary'][n%4]});
function snapshots(receiver=1,count=2,me=0){
 const final=[0,1].map(seat=>({name:'Player '+seat,team:Array.from({length:5},(_,i)=>card(seat*5+i))}));
 const meta={code:'123',matchKey:'123:1:100',matchNumber:1,created:100,me};
 const before={...meta,revision:20,phase:'auction',round:9-count,card:final[1-receiver].team[4],players:final.map((p,seat)=>({...p,team:p.team.slice(0,seat===receiver?5-count:4)}))};
 const tailAwards=final[receiver].team.slice(5-count).map((card,i)=>({id:meta.matchKey+':'+(10-count+i)+':'+receiver,round:10-count+i,seat:receiver,card}));
 const done={...meta,revision:21,phase:'finished',round:10,final,players:final,tailAwards};return {before,done};
}
function harness(previous,{receipts=createTailReceipts(),reducedMotion=false}={}){
 const makeBox=deliveryBox;
 const classes=new Set(),elements={stage:{children:[],querySelectorAll:()=>[]},game:{hidden:true,dataset:{phase:'auction'},classList:{remove:(...xs)=>xs.forEach(x=>classes.delete(x)),add:x=>classes.add(x)}},phase:{},'login-gate':{},home:{},'room-title':{},player0:makeBox(),player1:makeBox()};
 const queues=[];let cancels=0;
 const context={bondChipsMarkup:()=>'',auctionBondTrackerMarkup:()=>'',heroBondBadgeMarkup:()=>'',bondNews:()=>({fresh:[new Set(),new Set()],messages:[]}),bondUpdate:{fresh:[new Set(),new Set()],messages:[]},bondInfoButtonMarkup:()=>'',createRevealedTeams,renderDeliveryPortraits,dailyRewardOverlay:{defer(){}},auctionCommanderDialog:{sync(){}},session:null,roomInvitesUI:{setRoom(){}},storefrontUI:{close(){}},friendsUI:{setRoom(){}},esc:String,displaySeat,auctionMatchKey,isStaleAuctionSnapshot,tailReceipts:receipts,room:previous,tailReveal:null,awardFlights:new Set(),collectTailAwards,collectOfferedAwards,cancelAwardFlights(){},animateWonAuctionCard:()=>Promise.resolve(),Promise,signedIn:()=>true,cancelAuctionReveal(){},renderChat(){},refreshGold(){},$:id=>elements[id],window:{matchMedia:()=>({matches:reducedMotion})},document:{documentElement:{lang:'en'},querySelector:()=>null},results:0,mountTailReveal(root,button,items,options){const queue={items,options,active:true,cancel(){this.active=false;cancels++;}};queues.push(queue);return queue;}};
 const start=app.indexOf('function show(r)'),end=app.indexOf(" window.HeroPlatform?.gameplay(r.phase==='auction')",start);
 Object.assign(context,{auctionEmotes:{update(){},hide(){},destroy(){}}});vm.createContext(context);vm.runInContext(app.match(/const displayPlayerName=[^;]+;/)[0],context);vm.runInContext(app.slice(start,end)+" results++;room=r;$('game').dataset.phase=r.phase;}",context);
 return {context,elements,queues,get cancels(){return cancels;}};
}

test('regression: delayed HTTP auction response cannot cancel a final SSE reveal',()=>{
 const {before,done}=snapshots(),h=harness(before);h.context.show(done);h.context.show({...before,revision:19});
 assert.equal(h.queues.length,1);assert.equal(h.cancels,0);assert.equal(h.context.room,done);assert.equal(h.context.results,0);
 h.context.show({...done,revision:22,chat:[{message:'hello'}]});assert.equal(h.queues.length,1);assert.equal(h.cancels,0);
});
for(const me of [0,1])for(const receiver of [0,1])for(let count=1;count<=4;count++)test(`cold/reconnected client ${me} sees all ${count} tail cards for receiver ${receiver}`,async()=>{
 const {done}=snapshots(receiver,count,me),h=harness(null);h.context.show(done);assert.equal(h.elements.game.hidden,false);
 const queue=h.queues[0];assert.equal(queue.items.length,count);await queue.options.startAfter;
 const target=h.elements['player'+displaySeat(receiver,me)],other=h.elements['player'+displaySeat(1-receiver,me)];
 assert.equal(target.count.textContent,(5-count)+' / 5');assert.equal(other.count.textContent,'5 / 5');
 for(const [index,item] of queue.items.entries()){queue.options.onArrive(item);assert.equal(target.count.textContent,(6-count+index)+' / 5');assert.equal(target.slot.children.at(-1).title,item.card.name);assert.equal(target.slot.children.length,6-count+index);assert.equal(h.context.results,0);}
 queue.options.onComplete();assert.equal(h.context.results,1);assert.equal(h.queues.length,1);
 h.context.show({...done});assert.equal(h.queues.length,1);
});
test('refresh resumes only unreceived cards, both players have independent receipts',async()=>{
 const memory=new Map(),storage={getItem:key=>memory.get(key),setItem:(key,value)=>memory.set(key,value)};
 const {done}=snapshots(1,4),first=harness(null,{receipts:createTailReceipts({storage:()=>storage})});first.context.show(done);await first.queues[0].options.startAfter;
 first.queues[0].options.onArrive(done.tailAwards[0]);first.queues[0].options.onArrive(done.tailAwards[1]);first.queues[0].cancel();
 const resumed=harness(null,{receipts:createTailReceipts({storage:()=>storage})});resumed.context.show(done);assert.deepEqual(resumed.queues[0].items,done.tailAwards.slice(2));await resumed.queues[0].options.startAfter;assert.equal(resumed.elements.player1.count.textContent,'3 / 5');
 const opponent=harness(null,{receipts:createTailReceipts({storage:()=>storage})});opponent.context.show({...done,me:1});assert.equal(opponent.queues[0].items.length,4);
 resumed.queues[0].options.onComplete();const complete=harness(null,{receipts:createTailReceipts({storage:()=>storage})});complete.context.show(done);assert.equal(complete.queues.length,0);
});
test('rematch resets receipts and rejects late previous-match snapshots even with greater revision',()=>{
 const {before,done}=snapshots(),h=harness(before);h.context.show(done);h.queues[0].options.onComplete();
 const rematch={...before,matchNumber:2,created:200,matchKey:'123:2:200',revision:1};h.context.show(rematch);h.context.show({...done,revision:999});assert.equal(h.context.room,rematch);
 const nextDone={...done,...{matchNumber:2,created:200,matchKey:'123:2:200',revision:21}};h.context.show(nextDone);assert.equal(h.queues.length,2,'identical roster is a new match, not a duplicate');
 assert.equal(isStaleAuctionSnapshot({...rematch,matchNumber:1},{...before,created:100,matchKey:'123:1:100'}),true);
});
test('reduced motion still opens cards; skip and storage denial retain in-memory dedupe',()=>{
 const {done}=snapshots(),receipts=createTailReceipts({storage(){throw Error('disabled');}}),h=harness(null,{receipts,reducedMotion:true});
 h.context.show(done);assert.equal(h.queues.length,1);assert.equal(h.queues[0].options.reducedMotion,true);assert.equal(h.context.results,0);h.queues[0].options.onComplete();assert.deepEqual(receipts.pending(done,done.tailAwards),[]);
 const normal=harness(null);normal.context.show(done);normal.queues[0].options.onComplete();normal.context.show(done);assert.equal(normal.queues.length,1);
});
test('same-match snapshots remain ordered, but new rooms and new matches may start at revision zero',()=>{
 const {done}=snapshots();assert.equal(isStaleAuctionSnapshot(done,{...done,revision:20}),true);assert.equal(isStaleAuctionSnapshot(done,done),false);
 assert.equal(isStaleAuctionSnapshot(done,{...done,code:'456',revision:0}),false);assert.equal(isStaleAuctionSnapshot(done,{...done,matchKey:'123:2:200',matchNumber:2,created:200,revision:0}),false);
});
test('authoritative tail order excludes already-known offered purchases and cannot be inferred from team order',()=>{
 const {before,done}=snapshots();const offered=collectOfferedAwards(before,done);assert.equal(offered.length,1);assert.ok(!done.tailAwards.some(a=>a.card.name===offered[0].card.name));
 const mixed={...done,tailAwards:[done.tailAwards[1],done.tailAwards[0]]};assert.deepEqual(collectTailAwards(before,mixed),mixed.tailAwards);assert.deepEqual(collectTailAwards(null,{...done,tailAwards:[]}),[]);
});
test('state recovery applies phase/revision changes without chat and ignores responses after switching session',async()=>{
 const start=app.indexOf('async function syncRoomSnapshot('),end=app.indexOf('\nfunction connect()',start),{before,done}=snapshots();
 let release;const updates=[],session={code:'123',token:'test'};const context={bondChipsMarkup:()=>'',auctionBondTrackerMarkup:()=>'',heroBondBadgeMarkup:()=>'',bondNews:()=>({fresh:[new Set(),new Set()],messages:[]}),bondUpdate:{fresh:[new Set(),new Set()],messages:[]},bondInfoButtonMarkup:()=>'',createRevealedTeams,renderDeliveryPortraits,dailyRewardOverlay:{defer(){}},auctionCommanderDialog:{sync(){}},session,login:{authToken:'auth'},room:before,post:()=>new Promise(r=>release=r),show:r=>updates.push(r)};
 Object.assign(context,{auctionEmotes:{update(){},hide(){},destroy(){}}});vm.createContext(context);vm.runInContext(app.slice(start,end),context);
 let pending=context.syncRoomSnapshot();release({room:done});await pending;assert.deepEqual(updates,[done]);
 pending=context.syncRoomSnapshot();context.session={code:'456',token:'other'};release({room:done});await pending;assert.equal(updates.length,1);
});

test('background final snapshot preserves unseen cards until visible instead of consuming receipts',async()=>{
 const {done}=snapshots(),h=harness(null);h.context.document.hidden=true;h.context.show(done);
 assert.equal(h.queues.length,0);assert.equal(h.context.results,0);assert.equal(h.context.room,done);
 h.context.document.hidden=false;h.context.show(h.context.room);assert.equal(h.queues.length,1);assert.equal(h.queues[0].items.length,2);
 await h.queues[0].options.startAfter;h.queues[0].options.onArrive(done.tailAwards[0]);
 const listeners={},requests=[];let resume;h.context.document.addEventListener=(name,fn)=>listeners[name]=fn;
 h.context.syncRoomSnapshot=options=>{requests.push(options);return new Promise(resolve=>{resume=()=>{h.context.show({...done});resolve();};});};
 const start=app.indexOf("document.addEventListener('visibilitychange'"),end=app.indexOf('\nasync function act(',start);vm.runInContext(app.slice(start,end),h.context);
 h.context.document.hidden=true;listeners.visibilitychange();assert.equal(h.context.tailReveal,null);
 h.context.document.hidden=false;listeners.visibilitychange();assert.equal(h.queues.length,1,'do not replay a cached snapshot before the server responds');assert.equal(requests.length,1);assert.equal(requests[0].force,true);
 resume();await Promise.resolve();assert.equal(h.queues.length,2);assert.deepEqual(h.queues[1].items,[done.tailAwards[1]]);
});

test('revealed cards remain reviewable across refresh until the separate confirmation, independently per seat and rematch',async()=>{
 const memory=new Map(),storage={getItem:key=>memory.get(key),setItem:(key,value)=>memory.set(key,value)},receipts=()=>createTailReceipts({storage:()=>storage});
 const {done}=snapshots(1,3),first=harness(null,{receipts:receipts()});first.context.show(done);await first.queues[0].options.startAfter;
 first.queues[0].options.onReview();assert.deepEqual(first.context.tailReceipts.pending(done,done.tailAwards),[]);assert.equal(first.context.results,0);
 assert.equal(first.elements.player1.count.textContent,'5 / 5');
 first.context.show({...done,revision:22});assert.equal(first.queues.length,1,'poll must not replace review');
 first.queues[0].cancel();const resumed=harness(null,{receipts:receipts()});resumed.context.show(done);assert.equal(resumed.queues.length,1);assert.equal(resumed.queues[0].items.length,0);assert.deepEqual(resumed.queues[0].options.reviewItems,done.tailAwards);
 resumed.queues[0].options.onComplete();assert.equal(resumed.context.results,1);const confirmed=harness(null,{receipts:receipts()});confirmed.context.show(done);assert.equal(confirmed.queues.length,0);
 const opponent=harness(null,{receipts:receipts()});opponent.context.show({...done,me:1});assert.equal(opponent.queues[0].items.length,3);
 const rematch=harness(null,{receipts:receipts()});rematch.context.show({...done,matchKey:'123:2:200',matchNumber:2,created:200});assert.equal(rematch.queues[0].items.length,3);
});
test('hidden-tab snapshot cannot silently confirm a fully revealed review',async()=>{
 const {done}=snapshots(),receipts=createTailReceipts();receipts.received(done,done.tailAwards);
 const h=harness(null,{receipts});h.context.document.hidden=true;h.context.show(done);assert.equal(h.context.results,0);assert.equal(h.queues.length,0);
 h.context.document.hidden=false;h.context.show(done);assert.equal(h.queues.length,1);assert.equal(h.queues[0].items.length,0);assert.equal(h.queues[0].options.reviewItems.length,done.tailAwards.length);
});

// Exercise the complete real restore, save and show functions together. A direct
// show() test cannot catch restore navigating away immediately after a reveal.
function coldRestoreHarness(recovery,{receipts=createTailReceipts(),hidden=false,stored=null}={}){
 const h=harness(null,{receipts}),calls=[],memory=new Map(),listeners={},requests=[];
 if(stored)memory.set('hero-auction-session',JSON.stringify(stored));
 const node=()=>({children:[],textContent:'',setAttribute(){},append(...children){this.children.push(...children)},replaceChildren(...children){this.children=children}});
 h.elements.log=node();h.elements['confirm-arena-entry']=node();h.elements.stage.querySelector=selector=>selector==='#confirm-arena-entry'?h.elements['confirm-arena-entry']:null;
 h.elements.stage.replaceChildren=(...children)=>{h.elements.stage.children=children;};
 for(const side of [0,1])h.elements['player'+side].replaceChildren=(...children)=>{h.elements['player'+side].children=children;};
 const localStorage={getItem:key=>memory.get(key)??null,setItem:(key,value)=>memory.set(key,value),removeItem:key=>memory.delete(key)};
 Object.assign(h.context,{login:{authToken:'account-auth'},webInvite:null,URLSearchParams,roomResumePath,localStorage,lastCardKey:null,
  newPlayerIntro:{played(){calls.push('played')},sync(){}},firstBotLesson:{update(){}},isAuctionEntry:()=>false,rarityLabel:String,specialtyLabel:()=>'',auctionCalculationMarkup:()=>'<p>Calculation ready</p>',
  commanderVisibility(){},validateLogin:async()=>true,connect:()=>calls.push('connect'),refreshOnline:()=>calls.push('online'),clearExpiredLogin:()=>calls.push('expired'),notify:message=>calls.push(['error',message]),
  post:async(path,data)=>{requests.push({path,data});if(path==='/api/room/current')return stored?{room:null}:recovery;if(path==='/api/state')return{room:recovery.room};throw Error('Unexpected request '+path);},
  location:{replace:path=>calls.push(['replace',path]),assign:path=>calls.push(['assign',path])},
 });
 Object.assign(h.context.document,{hidden,createElement:deliveryDocument().createElement,addEventListener:(name,fn)=>listeners[name]=fn});
 h.context.window.HeroPlatform={setRoom(){},gameplay(){},beforeNavigate:path=>calls.push(['beforeNavigate',path])};
 h.context.roomDeparture=watchRoomDeparture({storage:localStorage,window:{addEventListener(){}},document:{addEventListener(){}},getSeat:()=>h.context.session,onExpire(){}});
 const restoreStart=app.indexOf('async function readSavedRoom()'),restoreEnd=app.indexOf('const homePlayTab=',restoreStart);
 const saveStart=app.indexOf('function save('),saveEnd=app.indexOf('// Guard reconnects',saveStart);
 const showStart=app.indexOf('function showCancelledRoom('),showEnd=app.indexOf('// Recover game progress',showStart);
 const visibilityStart=app.indexOf("document.addEventListener('visibilitychange'"),visibilityEnd=app.indexOf('async function act(',visibilityStart);
 for(const source of [app.slice(restoreStart,restoreEnd),app.slice(saveStart,saveEnd),app.slice(showStart,showEnd),app.slice(visibilityStart,visibilityEnd)])vm.runInContext(source,h.context);
 return {...h,calls,memory,listeners,requests};
}
function persistentReceipts(done,{seen=0,confirmed=false}={}){
 const memory=new Map(),storage={getItem:key=>memory.get(key),setItem:(key,value)=>memory.set(key,value)};
 const before=createTailReceipts({storage:()=>storage});before.received(done,done.tailAwards.slice(0,seen));if(confirmed)before.confirmReview(done);
 return createTailReceipts({storage:()=>storage});
}
for(const me of [0,1])for(const seen of [0,1,3])test(`real cold restore keeps seat ${me}'s ${seen}/3 received cards in unconfirmed review`,async()=>{
 const {done}=snapshots(1,3,me),receipts=persistentReceipts(done,{seen}),h=coldRestoreHarness({room:done,token:'seat-token',resumeStage:'formation'},{receipts});
 await h.context.restoreSavedGame();
 assert.equal(h.queues.length,1);assert.deepEqual(h.queues[0].items,done.tailAwards.slice(seen));assert.deepEqual(h.queues[0].options.reviewItems,done.tailAwards);
 assert.equal(h.calls.some(call=>Array.isArray(call)&&['replace','assign'].includes(call[0])),false);
 assert.equal(h.calls.filter(call=>call==='connect').length,1);assert.equal(h.context.room,done);assert.deepEqual(JSON.parse(h.memory.get('hero-auction-session')),{token:'seat-token',code:done.code});
 assert.equal(receipts.reviewPending(done,done.tailAwards),true);assert.deepEqual(receipts.pending(done,done.tailAwards),done.tailAwards.slice(seen));assert.deepEqual(h.requests.map(r=>r.path),['/api/room/current']);
 await h.queues[0].options.startAfter;h.queues[0].options.onComplete();
 assert.equal(receipts.reviewPending(done,done.tailAwards),false);assert.match(h.elements.stage.innerHTML,/Calculation ready/);assert.equal(h.calls.some(call=>Array.isArray(call)&&call[0]==='replace'),false);
 h.elements['confirm-arena-entry'].onclick();assert.equal(h.calls.filter(call=>Array.isArray(call)&&call[0]==='assign').length,1);
 assert.equal(h.calls.some(call=>Array.isArray(call)&&call[0]==='error'),false);
});
test('confirmed cold restore navigates to formation without rendering or reconnecting the lobby snapshot',async()=>{
 const {done}=snapshots(),receipts=persistentReceipts(done,{seen:2,confirmed:true}),h=coldRestoreHarness({room:done,token:'seat-token',resumeStage:'formation'},{receipts});
 await h.context.restoreSavedGame();assert.equal(h.queues.length,0);assert.equal(h.context.room,done);assert.ok(!h.calls.includes('connect'));assert.equal(h.elements.game.hidden,true);
 const navigation=h.calls.find(call=>Array.isArray(call)&&call[0]==='replace');assert.ok(navigation);assert.equal(new URL(navigation[1],'https://example.test').searchParams.get('room'),null);
});
test('authoritative arena cold restore ignores stale local review without consuming receipts or flashing a reveal',async()=>{
 const {done}=snapshots(),receipts=createTailReceipts(),h=coldRestoreHarness({room:done,token:'seat-token',resumeStage:'arena'},{receipts});
 await h.context.restoreSavedGame();assert.equal(h.queues.length,0);assert.equal(h.context.room,done);assert.ok(!h.calls.includes('connect'));assert.equal(h.elements.game.hidden,true);
 assert.deepEqual(receipts.pending(done,done.tailAwards),done.tailAwards);assert.equal(receipts.reviewPending(done,done.tailAwards),true);
 const navigation=h.calls.find(call=>Array.isArray(call)&&call[0]==='replace');assert.equal(new URL(navigation[1],'https://example.test').searchParams.get('room'),'arena');
});
for(const terminal of [{idleClosed:{auctionStarted:true}},{forfeit:{winner:1}},{cancellation:{reason:'admin-entry-refund',refundGoldPerSeat:50}}])test('terminal cold restore bypasses tail review without confirming receipts '+Object.keys(terminal)[0],async()=>{
 const {done}=snapshots(),room={...done,...terminal},receipts=createTailReceipts(),h=coldRestoreHarness({room,token:'seat-token',resumeStage:'arena'},{receipts});
 await h.context.restoreSavedGame();assert.equal(h.queues.length,0);assert.equal(h.context.room,room);assert.equal(h.elements.game.hidden,false);assert.equal(h.elements.stage.children[0].className,'auction-summary match-cancelled');
 assert.equal(h.calls.some(call=>Array.isArray(call)&&['replace','error'].includes(call[0])),false);assert.deepEqual(receipts.pending(room,room.tailAwards),room.tailAwards);assert.equal(receipts.reviewPending(room,room.tailAwards),true);
});
test('legacy saved-seat fallback also preserves the unconfirmed review on cold restore',async()=>{
 const {done}=snapshots(),h=coldRestoreHarness({room:done,token:'seat-token'},{stored:{code:done.code,token:'seat-token'}});await h.context.restoreSavedGame();
 assert.deepEqual(h.requests.map(r=>r.path),['/api/room/current','/api/state']);assert.equal(h.queues.length,1);assert.equal(h.calls.some(call=>Array.isArray(call)&&call[0]==='replace'),false);
});
test('hidden cold restore waits for an unchanged authoritative snapshot before resuming review',async()=>{
 const {done}=snapshots(),receipts=persistentReceipts(done,{seen:1}),h=coldRestoreHarness({room:done,token:'seat-token',resumeStage:'formation'},{receipts,hidden:true});
 await h.context.restoreSavedGame();assert.equal(h.queues.length,0);assert.equal(receipts.reviewPending(done,done.tailAwards),true);
 let release;h.context.post=(path,data)=>{h.requests.push({path,data});return new Promise(resolve=>release=resolve)};
 h.context.document.hidden=false;h.listeners.visibilitychange();assert.equal(h.queues.length,0);assert.equal(h.requests.at(-1).path,'/api/state');
 release({room:{...done}});await new Promise(resolve=>setImmediate(resolve));assert.equal(h.queues.length,1);assert.deepEqual(h.queues[0].items,done.tailAwards.slice(1));
});
test('hidden cold restore receives terminal authority before any stale review is shown',async()=>{
 const {done}=snapshots(),receipts=persistentReceipts(done,{seen:2}),h=coldRestoreHarness({room:done,token:'seat-token',resumeStage:'formation'},{receipts,hidden:true});
 await h.context.restoreSavedGame();let release;h.context.post=()=>new Promise(resolve=>release=resolve);h.context.document.hidden=false;h.listeners.visibilitychange();assert.equal(h.queues.length,0);
 release({room:{...done,revision:22,idleClosed:{auctionStarted:true}}});await new Promise(resolve=>setImmediate(resolve));
 assert.equal(h.queues.length,0);assert.equal(h.elements.stage.children[0].className,'auction-summary match-cancelled');assert.equal(receipts.reviewPending(done,done.tailAwards),true);
});
