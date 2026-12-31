import test from 'node:test';
import assert from 'node:assert/strict';
import {mountSeriesChoice,battleRoundOf,seriesMatchKeyOf,bondLabel} from '../public/series-choice.js';
import {createCombinedPreparationState} from '../public/combined-preparation.js';

class Node{
 constructor(tag,doc){this.tagName=tag;this.ownerDocument=doc;this.children=[];this.attributes={};this.style={};this.textContent='';this.hidden=false;this.disabled=false;this.parent=null;}
 append(...nodes){for(const node of nodes){node.parent=this;this.children.push(node);}}
 replaceChildren(...nodes){this.children=[];this.append(...nodes);}
 remove(){if(this.parent)this.parent.children=this.parent.children.filter(child=>child!==this);this.parent=null;}
 setAttribute(name,value){this.attributes[name]=String(value);}
 getAttribute(name){return this.attributes[name];}
 all(){return [this,...this.children.flatMap(child=>child.all())];}
 text(){return [this.textContent,...this.children.map(child=>child.text())].join(' ');}
}
const documentStub=()=>{const doc={createElement:tag=>new Node(tag,doc)};return doc;};
const modeCard=(f,mode)=>f.root.all().find(n=>n.className==='series-tab'&&n.getAttribute('data-mode')===mode);
const flush=()=>new Promise(resolve=>setImmediate(resolve));

function fixture(states,{english=false,now=()=>Date.now()}={}){
 const doc=documentStub(),root=new Node('div',doc);root.ownerDocument=doc;
 const posts=[];let index=0,navigated=null,done=null;
 const fetcher=async(url,options={})=>{
  if(options.method==='POST'){posts.push(JSON.parse(options.body));index=Math.min(index+1,states.length-1);}
  const body=states[options.method==='POST'?index:index];
  return {ok:true,json:async()=>structuredClone(body)};
 };
 const timers=[];
 const panel=mountSeriesChoice({root,code:'123',token:'t',completedKey:'1:5',english,fetcher,navigate:(...args)=>navigated=args,onDone:data=>done=data,now,setTimer:(fn,delay)=>{timers.push({fn,delay});return timers.length},clearTimer:()=>{}});
 return {root,panel,posts,navigated:()=>navigated,done:()=>done,poll:async()=>{const pending=timers.splice(0);for(const {fn} of pending)fn();await flush();},tick(){const index=timers.findIndex(t=>t.delay===250);assert.ok(index>=0);timers.splice(index,1)[0].fn();}};
}
const team=[0,1,2,3,4].map(i=>({id:'h'+i,name:'Hero '+i,role:'fighter',rarity:['common','advanced','rare','legendary','common'][i],stars:i===0?2:0}));
const choiceState=(extra={})=>({seat:0,battleKey:'1:5',names:['Sen','Bilgisayar'],teams:[team,team.map(h=>({...h,id:'r'+h.id}))],serverNow:Date.now(),
 series:{length:3,needed:2,round:2,wins:[1,0],battles:1,phase:'choice',deadline:Date.now()+30000,choiceStartsAt:Date.now(),offers:[{id:'o1',name:'Offer One',role:'tank',rarity:'legendary',bond:{bond:'ember',count:2,size:2,completes:true}},{id:'o2',name:'Offer Two',role:'energy',rarity:'rare',bond:null}],chosen:null,opponentChosen:false,history:[]},...extra});

test('series key helpers',()=>{
 assert.equal(battleRoundOf('1:5'),1);assert.equal(battleRoundOf('1:5:r3'),3);
 assert.equal(seriesMatchKeyOf('1:5:r3'),'1:5');assert.equal(seriesMatchKeyOf('1:5'),'1:5');
 assert.match(bondLabel({bond:'ember',count:2,size:2,completes:true}),/Kor 2\/2 tamamlar/);
});

test('panel shows the score, blocks maxed heroes and sends a strengthen choice',async()=>{
 const f=fixture([choiceState(),choiceState({series:{...choiceState().series,chosen:{type:'strengthen',heroId:'h1'},opponentChosen:false}})]);
 await flush();
 assert.match(f.root.text(),/Sen 1 - 0 Bilgisayar/);
 assert.match(f.root.text(),/Bu tur ne yapacaksın/);
 assert.equal(f.root.all().filter(n=>n.className==='series-hero').length,0,'nothing is listed before a choice');
 assert.equal(f.root.all().find(n=>n.className==='primary series-confirm').disabled,true);
 modeCard(f,'strengthen').onclick();
 assert.equal(modeCard(f,'strengthen').getAttribute('aria-checked'),'true');
 const heroes=f.root.all().filter(n=>n.className==='series-hero');
 assert.equal(heroes.length,5);assert.equal(heroes[0].disabled,true,'two-star hero cannot take another star');
 const confirm=f.root.all().find(n=>n.className==='primary series-confirm');
 assert.equal(confirm.disabled,true);
 heroes[1].onclick();
 const marked=f.root.all().filter(n=>n.className==='series-hero');
 assert.equal(marked[1].getAttribute('aria-pressed'),'true');assert.match(marked[1].text(),/✓/);
 assert.match(f.root.text(),/Hero 1 ★☆ olur/);
 const confirmAfter=f.root.all().find(n=>n.className==='primary series-confirm');assert.equal(confirmAfter.disabled,false);
 await confirmAfter.onclick();await flush();
 assert.deepEqual(f.posts[0],{code:'123',token:'t',round:2,choice:{type:'strengthen',heroId:'h1'}});
 assert.match(f.root.text(),/Rakibin seçimi bekleniyor/);
});

test('replace flow picks an offer then the hero that leaves; next battle navigates',async()=>{
 const next=choiceState({battleKey:'1:5:r2',series:{...choiceState().series,phase:'battle',round:2,offers:undefined}});
 const f=fixture([choiceState(),next]);
 await flush();
 modeCard(f,'replace').onclick();
 assert.match(f.root.text(),/Kor 2\/2 tamamlar/);
 f.root.all().filter(n=>n.className==='series-hero')[0].onclick();
 assert.match(f.root.text(),/Offer One kimin yerine geçsin/);
 assert.match(f.root.text(),/Takıma girecek Offer One/);
 f.root.all().filter(n=>n.className==='series-hero')[3].onclick();
 assert.match(f.root.text(),/Hero 3 çıkar, Offer One girer/);
 await f.root.all().find(n=>n.className==='primary series-confirm').onclick();await flush();
 assert.deepEqual(f.posts[0].choice,{type:'replace',offerId:'o1',outId:'h3'});
 assert.deepEqual(f.navigated(),['123','t','1:5:r2']);
});

test('a decided series hands back to the result screen',async()=>{
 const f=fixture([choiceState({series:{...choiceState().series,phase:'done',winner:0,wins:[2,0]}})]);
 await flush();
 assert.equal(f.done().series.winner,0);assert.equal(f.root.children.length,0);
});

test('later series battles preselect and lock the series commander',async()=>{
 const roster=['tank','fighter','energy','energy','support'].map((role,i)=>({id:'h'+i,name:'Hero '+i,role}));
 const formation={positions:[0,1,2,3,4],lanes:['front','front','back','back','back'],roles:roster.map(h=>h.role)};
 const payload={matchKey:'m1',seriesCommander:{commanderId:'magic'},preparation:{...formation,ready:false},options:['attack','defense','magic','support'].map(commanderId=>({commanderId,heroes:roster.map((h,i)=>({...h,lane:formation.lanes[i],attack:100,defense:100,maxHp:200,speed:100}))})),baseline:{heroes:roster.map((h,i)=>({...h,lane:formation.lanes[i],attack:100,defense:100,maxHp:200,speed:100}))}};
 const s=createCombinedPreparationState({matchKey:'m1',team:roster,preparation:formation,request:async()=>structuredClone(payload)});
 await s.refresh();
 assert.equal(s.snapshot().selected,'magic');
 s.select('attack');assert.equal(s.snapshot().selected,'magic','another commander cannot be picked mid-series');
});

test('swap preview shows how each swap moves the team bonds',async()=>{
 const {swapBondChanges,swapBondText,teamBondList}=await import('../public/series-choice.js');
 const own=[{id:'original:03',name:'Kaya Titanı'},{id:'expansion-02'.replace(/^/,'original:'),name:'Kum Hançeri'},{id:'original:02',name:'Demir Sur'},{id:'original:10',name:'Brunn'},{id:'original:05',name:'Gölge Suikastçı'}];
 const offer={id:'original:01',name:'Obsidyen Muhafız'};
 assert.deepEqual(teamBondList(own).map(b=>b.id+b.count),['ember2','steel2','shadow1']);
 assert.equal(swapBondText(swapBondChanges(own,offer,'original:03')),'Bağlar değişmez');
 assert.match(swapBondText(swapBondChanges(own,offer,'original:02')),/Çelik 1\/3, bonus gider/);
 assert.match(swapBondText(swapBondChanges(own,offer,'original:05')),/Gölge 0\/2/);
 const strong=[{id:'original:02'},{id:'original:10'},{id:'original:04'}];
 assert.match(swapBondText(swapBondChanges(strong,{id:'expansion-03'.replace(/^/,'original:')},'original:04')),/Çelik 3\/3 tamamlanır/);
});

test('team rows carry their bond and the replace step previews the swap',async()=>{
 const own=[{id:'original:03',name:'Kaya Titanı',role:'tank',stars:0},{id:'original:expansion-02',name:'Kum Hançeri',role:'assassin',stars:0},{id:'original:02',name:'Demir Sur',role:'tank',stars:0},{id:'original:10',name:'Brunn',role:'fighter',stars:0},{id:'original:06',name:'Altın Muhafız',role:'tank',stars:0}];
 const base=choiceState();
 const state={...base,teams:[own,base.teams[1]],series:{...base.series,offers:[{id:'original:01',name:'Obsidyen Muhafız',role:'tank',bond:{bond:'ember',count:2,size:2,completes:false}}]}};
 const f=fixture([state]);await flush();
 const chips=()=>f.root.all().filter(n=>n.className==='series-bond');
 assert.ok(chips().some(n=>n.getAttribute('data-bond')==='ember'&&n.getAttribute('data-tier')==='2'));
 assert.match(f.root.text(),/Bağların/);
 modeCard(f,'replace').onclick();
 assert.match(f.root.text(),/Kor güçlenir: %11/);
 f.root.all().filter(n=>n.className==='series-hero')[0].onclick();
 const details=f.root.all().filter(n=>n.className==='series-hero-detail').map(n=>n.textContent);
 assert.deepEqual(details.slice(0,3),['Bağlar değişmez','Bağlar değişmez','🔥 Kor güçlenir: %11 · ⚔️ Çelik 1/3, bonus gider'],'a third Ember hero strengthens the bond');
 assert.match(details[4],/☀️ Işık 0\/2/);
});

test('replacement lists and picked hero show all rarity labels in both languages',async()=>{
 for(const english of [false,true]){
  const f=fixture([choiceState()],{english});await flush();
  const labels=()=>f.root.all().filter(n=>n.className==='series-rarity');
  modeCard(f,'replace').onclick();
  assert.deepEqual(labels().map(n=>[n.getAttribute('data-rarity'),n.textContent]),[['legendary',english?'Legendary':'Efsanevi'],['rare',english?'Rare':'Nadir']]);
  f.root.all().filter(n=>n.className==='series-hero')[0].onclick();
  const picked=f.root.all().find(n=>n.className==='series-picked-main');
  assert.ok(picked.all().some(n=>n.className==='series-rarity'&&n.getAttribute('data-rarity')==='legendary'));
  const rows=f.root.all().filter(n=>n.className==='series-hero');
  assert.deepEqual(rows.map(row=>row.all().find(n=>n.className==='series-rarity').textContent),english?['Common','Advanced','Rare','Legendary','Common']:['Sıradan','Gelişmiş','Nadir','Efsanevi','Sıradan']);
  rows[3].onclick();
  assert.equal(f.root.all().filter(n=>n.className==='series-hero')[3].getAttribute('aria-pressed'),'true');
  f.panel.destroy();
 }
});

test('last-five-second reminder uses server time, hides after confirmation and never changes the choice deadline',async()=>{
 let now=10000;
 const state=choiceState(),serverNow=20000,deadline=serverNow+7000;
 const initial={...state,serverNow,series:{...state.series,deadline,choiceStartsAt:deadline-30000}};
 const selected={...initial,serverNow:deadline-3000,series:{...initial.series,chosen:{type:'replace',offerId:'o1',outId:'h0'}}};
 const f=fixture([initial,selected],{now:()=>now});await flush();
 const timer=f.root.all().find(n=>n.className==='series-final-countdown');
 assert.equal(timer.hidden,true);
 now+=1999;f.tick();assert.equal(timer.hidden,true,'6 seconds (rounded up) is not displayed');
 now++;f.tick();assert.equal(timer.hidden,false);assert.equal(timer.children[1].textContent,'5');
 now+=1000;f.tick();assert.equal(timer.children[1].textContent,'4');
 modeCard(f,'replace').onclick();f.root.all().filter(n=>n.className==='series-hero')[0].onclick();f.root.all().filter(n=>n.className==='series-hero')[0].onclick();
 await f.root.all().find(n=>n.className==='primary series-confirm').onclick();await flush();
 assert.equal(timer.hidden,true,'accepted choice dismisses the reminder');
 assert.equal(f.panel.snapshot().data.series.deadline,deadline);
 f.panel.destroy();
});
test('final countdown reaches one and disappears at the authoritative deadline',async()=>{
 let now=5000;const state=choiceState();const deadline=30000;
 const f=fixture([{...state,serverNow:25000,series:{...state.series,deadline,choiceStartsAt:0}}],{now:()=>now});await flush();
 const timer=f.root.all().find(n=>n.className==='series-final-countdown');
 assert.equal(timer.children[1].textContent,'5');
 for(let n=4;n>=1;n--){now+=1000;f.tick();assert.equal(timer.children[1].textContent,String(n));assert.equal(timer.hidden,false);}
 now+=1000;f.tick();assert.equal(timer.hidden,true);
 assert.equal(f.posts.length,0,'countdown never sends a client choice');
 f.panel.destroy();
});

test('polls preserve in-progress selection, the exact buttons and focus targets',async()=>{
 const state=choiceState(),f=fixture([state]);await flush();
 modeCard(f,'replace').onclick();
 const rows=()=>f.root.all().filter(n=>n.className==='series-hero');
 rows()[0].onclick();rows()[3].onclick();
 const before=rows()[3];state.serverNow+=1500;await f.poll();
 assert.equal(rows()[3],before);
 assert.equal(f.panel.snapshot().offerId,'o1');assert.equal(f.panel.snapshot().outId,'h3');
 f.panel.destroy();
});

test('a stale read cannot overwrite a successful choice or cause a duplicate submission',async()=>{
 const doc=documentStub(),root=new Node('div',doc),state=choiceState(),timers=[];
 let pending,reads=0,posts=0;
 const chosen={type:'strengthen',heroId:'h3'};
 const fetcher=async(url,options)=>{
  if(options.method==='POST'){posts++;return {ok:true,json:async()=>({...state,series:{...state.series,chosen}})};}
  if(reads++)await new Promise(resolve=>{pending=resolve;});
  return {ok:true,json:async()=>structuredClone(state)};
 };
 const panel=mountSeriesChoice({root,code:'123',token:'t',completedKey:'1:5',scene:{ready(){},setScore(){}},fetcher,
  setTimer(fn,ms){timers.push({fn,ms});return timers.length;},clearTimer(){}});
 await flush();
 assert.equal(panel.snapshot().mode,'replace');
 timers.find(t=>t.ms===1500).fn();await flush();
 modeCard({root},'strengthen').onclick();
 root.all().filter(n=>n.className==='series-hero')[3].onclick();
 const confirm=root.all().find(n=>n.className==='primary series-confirm');
 await Promise.all([confirm.onclick(),confirm.onclick()]);
 pending();await flush();
 assert.deepEqual(panel.snapshot().data.series.chosen,chosen);assert.equal(posts,1);
 panel.destroy();
});

test('lineup and swap comparison show each bond without a tap, including same-bond swaps',async()=>{
 for(const english of [false,true]){
  const state=choiceState();
  state.teams[0]=['09','15','11','04','expansion-22'].map((key,i)=>({
   id:'original:'+key,name:['Morvan','Seraphine','Drogar','Buz Kalesi','Demir Düellocu'][i],stars:0
  }));
  state.series.offers=[{id:'original:12',name:'Vandra'}];
  const f=fixture([state],{english});await flush();
  const find=cls=>f.root.all().find(n=>n.className===cls);
  const tag=row=>row.all().find(n=>n.className==='series-lineage');
  const lineup=()=>find('series-field').children;
  const labels=english?['Shadow','Frost','Frost','Frost','Steel']:['Gölge','Buz','Buz','Buz','Çelik'];
  function checkField(){
   assert.deepEqual(lineup().map(row=>tag(row).getAttribute('data-bond')),['shadow','frost','frost','frost','steel']);
   for(const [i,row] of lineup().entries()){
    assert.ok(tag(row).text().includes(labels[i]));
    assert.ok(row.all().some(n=>n.getAttribute('data-rarity')));
   }
  }
  modeCard(f,'replace').onclick();checkField();
  find('series-offers').children[0].onclick();checkField();
  assert.equal(tag(find('series-picked-main')).getAttribute('data-bond'),'shadow');
  lineup()[4].onclick();checkField();
  assert.equal(tag(find('series-out')).getAttribute('data-bond'),'steel');
  assert.match(find('change-bonds').text(),english?/Shadow 2\/2 complete.*Steel 0\/3/:/Gölge 2\/2 tamamlanır.*Çelik 0\/3/);
  lineup()[0].onclick();
  assert.equal(tag(find('series-out')).getAttribute('data-bond'),'shadow');
  assert.equal(find('change-bonds').text(),english?'Bonds stay the same':'Bağlar değişmez');
  find('series-back').onclick();checkField();
  assert.equal(f.posts.length,0);
  f.panel.destroy();
 }
});
