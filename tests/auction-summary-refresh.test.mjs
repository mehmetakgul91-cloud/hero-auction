import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {auctionMatchKey,isStaleAuctionSnapshot,createTailReceipts} from '../public/auction-delivery-state.js';
import {isAuctionEntry} from '../public/auction-entry.js';
import {collectOfferedAwards,displaySeat} from '../public/auction-awards.js';
import {collectTailAwards} from '../public/auction-tail-reveal.js';
const source=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');

const hero=(name,power)=>({name,universe:'original',rarity:'legendary',power,cost:2});
const fixture=()=>({code:'203',matchKey:'203:1:100',matchNumber:1,created:100,revision:5,me:0,phase:'finished',mode:'bot',universe:'mixed',
 presence:{serverNow:100,seats:[]},history:[],chat:[],series:[0,0],rematch:[false,false],
 players:[{name:'Oyuncu',credits:1,team:[]},{name:'Bilgisayar',credits:7,team:[]}],
 final:[{name:'Oyuncu',credits:1,team:['A','B','C','D','E'].map((n,i)=>hero(n,80+i))},{name:'Bilgisayar',credits:7,team:['F','G','H','I','J'].map((n,i)=>hero(n,70+i))}]});

// DOM seam: stage children are new objects on every innerHTML write, like a browser.
function harness(){
 const nodes=new Map(),intervals=[],sent=[];let context;
 const document={hidden:false,documentElement:{lang:'tr'},activeElement:null,querySelector:()=>null,querySelectorAll:()=>[]};
 function element(id){
  const el={id,dataset:{},classList:{add(){},remove(){}},textContent:'',children:[],querySelectorAll:()=>[],firstElementChild:null};
  el.querySelector=selector=>selector.startsWith('#')?el.children.find(child=>child.id===selector.slice(1))||null:null;
  el.focus=()=>{document.activeElement=el;};
  let html='';
  Object.defineProperty(el,'innerHTML',{get:()=>html,set:value=>{
   html=value;if(id!=='stage')return;
   if(el.children.includes(document.activeElement))document.activeElement=null;
   el.children=[...value.matchAll(/<(\w+)\b[^>]*\bid="([^"]+)"[^>]*>/g)].map(([,tag,childId])=>{const child=element(childId);child.tagName=tag.toUpperCase();return child;});
   el.firstElementChild=value?{html:value}:null;
  }});
  return el;
 }
 for(const id of ['stage','game','player0','player1','phase','log','login-gate','home','room-title'])nodes.set(id,element(id));
 context={document,window:{matchMedia:()=>({matches:true})},location:{assign(url){context.navigated=url;}},$:id=>nodes.get(id),room:null,
  login:{authToken:'test-account'},session:{code:'203',token:'test-seat'},signedIn:()=>true,
  renderedAuction:null,lastCardKey:null,tailReveal:null,awardFlights:new Set(),tailReceipts:createTailReceipts(),
  auctionMatchKey,isStaleAuctionSnapshot,isAuctionEntry,collectTailAwards,collectOfferedAwards,displaySeat,createRevealedTeams:()=>({teams:[[],[]],receive(){}}),
  newPlayerIntro:{sync(){}},firstBotLesson:{update(){}},dailyRewardOverlay:{defer(){}},storefrontUI:{close(){}},roomInvitesUI:{setRoom(){}},friendsUI:{setRoom(){}},
  cancelAwardFlights(){},cancelAuctionReveal(){},animateWonAuctionCard(){},refreshGold(){},commanderVisibility(){},loadAuctionTeamPortraits(){},
  bondChipsMarkup:()=>'',auctionBondTrackerMarkup:()=>'',heroBondBadgeMarkup:()=>'',bondNews:()=>({fresh:[new Set(),new Set()],messages:[]}),bondUpdate:{fresh:[new Set(),new Set()],messages:[]},displayPlayerName:p=>p.name,esc:String,specialtyLabel:()=>'',rarityLabel:r=>r,renderChat(){},
  auctionCalculationMarkup:()=>'<div class="auction-calculation"></div>',worldNames:{mixed:'Mixed'},notify(){},
  setInterval:(callback,ms)=>intervals.push({callback,ms}),Date,URLSearchParams,
  post:async(url,body)=>{sent.push({url,body});return{room:context.next};}
 };
 Object.assign(context,{auctionEmotes:{update(){},hide(){}}});vm.createContext(context);
 vm.runInContext(source.slice(source.indexOf('function show(r)'),source.indexOf('// Recover game progress')),context);
 vm.runInContext(source.slice(source.indexOf('async function syncRoomSnapshot'),source.indexOf('// Guard reconnects')),context);
 vm.runInContext(source.match(/setInterval\(\(\)=>\{if\(!session\|\|!room\|\|document.hidden\)return;[^\n]+/)[0],context);
 return {context,nodes,document,show:r=>context.show(r),poll:()=>intervals.find(x=>x.ms===4000).callback()};
}

test('4-second presence refresh keeps the same arena confirm button connected and working',async()=>{
 const h=harness(),r=fixture();h.show(r);
 const button=h.nodes.get('stage').querySelector('#confirm-arena-entry');assert.ok(button);button.focus();
 h.context.next={...r,presence:{...r.presence,serverNow:4100}};
 h.poll();await new Promise(resolve=>setImmediate(resolve));
 assert.equal(h.context.room.presence.serverNow,4100,'authoritative snapshot still advances');
 assert.equal(h.nodes.get('stage').querySelector('#confirm-arena-entry'),button,'button is not replaced');
 assert.equal(h.document.activeElement,button,'focus survives the refresh');
 h.show({...r,revision:6,chat:[{message:'Merhaba'}]});
 assert.equal(h.nodes.get('stage').querySelector('#confirm-arena-entry'),button,'SSE repeats keep the button too');
 button.onclick();
 assert.match(h.context.navigated,/^\/battle-preview\.html\?auctionCode=203&auctionToken=test-seat&auctionMatchKey=203%3A1%3A100$/);
});

test('a changed result, seat, language or missing stage still rebuilds the summary',()=>{
 for(const change of [(h,r)=>({...r,final:[{...r.final[0],credits:0},r.final[1]]}),(h,r)=>({...r,matchKey:'203:2:100',matchNumber:2}),(h,r)=>{h.context.session={...h.context.session,token:'other-seat'};return r;},(h,r)=>{h.document.documentElement.lang='en';return r;},(h,r)=>{h.nodes.get('stage').innerHTML='<p>Başka içerik</p>';return r;}]){
  const h=harness(),r=fixture();h.show(r);const button=h.nodes.get('stage').querySelector('#confirm-arena-entry');
  h.show(change(h,r));
  const next=h.nodes.get('stage').querySelector('#confirm-arena-entry');
  assert.ok(next);assert.notEqual(next,button);
 }
});
