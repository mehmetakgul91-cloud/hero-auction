import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createServer} from 'node:net';

test('a three-round friend series runs battles, between-battle choices and one settlement',{timeout:90000},async()=>{
 const socket=createServer();await new Promise(r=>socket.listen(0,'127.0.0.1',r));
 const port=socket.address().port;await new Promise(r=>socket.close(r));
 const base='http://127.0.0.1:'+port;
 const child=spawn(process.execPath,['--import','./tests/fixtures/fast-live-clock.mjs','server.js'],{cwd:new URL('..',import.meta.url),env:{...process.env,PORT:String(port),DATABASE_URL:'',COMMANDER_TEST_GUEST_MODE:'1'},stdio:['ignore','pipe','pipe']});
 let logs='';child.stdout.on('data',b=>logs+=b);child.stderr.on('data',b=>logs+=b);
 const post=async(path,body)=>{const response=await fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});return {status:response.status,body:await response.json()}};
 const get=async(path,params)=>{const response=await fetch(base+path+'?'+new URLSearchParams(params));const body=await response.json();assert.equal(response.status,200,JSON.stringify(body)+logs.slice(-2000));return body};
 const commanders=['attack','support'];
 try{
  let ready=false;
  for(let i=0;i<100;i++){if(child.exitCode!==null)throw Error(logs);try{if((await fetch(base+'/api/info')).ok){ready=true;break}}catch{}await new Promise(r=>setTimeout(r,50))}
  assert.ok(ready,'server did not start: '+logs);
  const players=[];
  for(const [i,commanderId] of commanders.entries()){
   const auth=await post('/api/auth/guest',{name:'Seri '+i});assert.equal(auth.status,200);
   players.push({authToken:auth.body.authToken});
   assert.equal((await post('/api/commander/select',{...players[i],commanderId})).status,200);
  }
  const created=await post('/api/create',{...players[0],seriesLength:3});assert.equal(created.status,200);
  assert.equal(created.body.room.seriesLength,3);
  const code=created.body.room.code;players[0].token=created.body.token;
  const joined=await post('/api/join',{code,...players[1]});assert.equal(joined.status,200);players[1].token=joined.body.token;
  let room=(await post('/api/state',{code,...players[0]})).body.room;
  for(let n=0;room.phase==='auction'&&n<40;n++){const passed=await post('/api/pass',{code,...players[room.turn]});assert.equal(passed.status,200);room=passed.body.room;}
  assert.equal(room.phase,'finished');
  const matchId=room.matchId;
  let battleNumber=0,decided=false,previousLanes=null,strengthened=null,replaced=null;
  while(!decided&&battleNumber<5){
   battleNumber++;
   const views=[0,1].map(seat=>get('/api/battle-auction-team',{code,token:players[seat].token}));
   const [view0,view1]=await Promise.all(views);
   const expectedKey=matchId.slice(code.length+1)+(battleNumber>1?':r'+battleNumber:'');
   assert.equal(view0.preparation.matchKey,expectedKey);
   if(battleNumber>1){
    assert.deepEqual(view0.preparation.lanes,previousLanes,'formation carries over to the next battle');
    if(strengthened)assert.equal(view0.teams[0].find(hero=>hero.id===strengthened).stars,1,'star reaches the battle roster');
    if(replaced)assert.ok(view1.teams[1].some(hero=>hero.id===replaced),'replacement joins the roster');
    const wrong=await post('/api/battle-auction-commander',{code,...players[0],matchKey:expectedKey,commanderId:'magic',formation:{positions:view0.preparation.positions,lanes:view0.preparation.lanes,roles:view0.preparation.roles}});
    assert.equal(wrong.status,409,'commander stays fixed for the series');
   }
   for(const [seat,view] of [view0,view1].entries()){
    const lanes=seat===0&&battleNumber===1?['front','back','back','back','front']:view.preparation.lanes;
    const formation={positions:view.preparation.positions,lanes,roles:view.preparation.roles};
    const selection=await post('/api/battle-auction-commander',{code,...players[seat],matchKey:expectedKey,commanderId:commanders[seat],formation});
    assert.equal(selection.status,200,JSON.stringify(selection.body));
    if(seat===0)previousLanes=lanes;
   }
   let live;
   for(let i=0;i<400;i++){live=await get('/api/experimental/commander-live',{code,token:players[0].token});if(live.finished)break;await new Promise(r=>setTimeout(r,40));}
   assert.equal(live.finished,true,'live battle did not finish');
   const complete=(await post('/api/battle-auction-complete',{code,token:players[0].token,expectedMatchId:matchId})).body;
   assert.equal(complete.ok,true,JSON.stringify(complete));
   let series=complete.seriesMatch;
   for(let i=0;series.battles<battleNumber&&i<100;i++){await new Promise(r=>setTimeout(r,40));series=(await get('/api/series-choice',{code,token:players[0].token})).series;}
   assert.equal(series.battles,battleNumber);
   if(series.phase==='done'){decided=true;break;}
   assert.equal(series.phase,'choice');
   const choices=[await get('/api/series-choice',{code,token:players[0].token}),await get('/api/series-choice',{code,token:players[1].token})];
   assert.ok(choices[0].series.offers.length>=3);
   assert.equal(new Set([...choices[0].series.offers,...choices[1].series.offers].map(offer=>offer.id)).size,choices[0].series.offers.length+choices[1].series.offers.length,'offers never overlap');
   const taken=new Set(choices[0].teams.flat().map(hero=>hero.id));
   assert.ok(choices[0].series.offers.every(offer=>!taken.has(offer.id)),'offers come from heroes nobody holds');
   strengthened=choices[0].teams[0].find(hero=>hero.stars===0)?.id;
   const first=await post('/api/series-choice',{code,token:players[0].token,round:series.round,choice:{type:'strengthen',heroId:strengthened}});
   assert.equal(first.status,200,JSON.stringify(first.body));
   assert.equal((await post('/api/series-choice',{code,token:players[0].token,round:series.round,choice:{type:'strengthen',heroId:strengthened}})).status,409,'one choice per battle');
   replaced=choices[1].series.offers[0].id;
   const invalid=await post('/api/series-choice',{code,token:players[1].token,round:series.round,choice:{type:'replace',offerId:choices[0].series.offers[0].id,outId:choices[1].teams[1][0].id}});
   assert.equal(invalid.status,400,'cannot take an offer made to the opponent');
   const second=await post('/api/series-choice',{code,token:players[1].token,round:series.round,choice:{type:'replace',offerId:replaced,outId:choices[1].teams[1][0].id}});
   assert.equal(second.status,200,JSON.stringify(second.body));
   assert.equal(second.body.series.round,battleNumber+1,'both choices start the next battle');
   assert.equal(second.body.series.phase,'battle');
   // The previous battle's stars from earlier rounds stay on the hero.
   room=(await post('/api/state',{code,...players[0]})).body.room;
   assert.equal(room.matchSettled,undefined);
  }
  assert.ok(decided,'series ended');
  assert.ok(battleNumber>=2,'a three-round series needs at least two battles');
  const final=(await get('/api/series-choice',{code,token:players[0].token}));
  assert.ok(final.series.wins.some(w=>w===2),'first to two wins in a three-round series: '+JSON.stringify(final.series));
  room=(await post('/api/state',{code,...players[0]})).body.room;
  assert.deepEqual(room.series,final.series.wins[0]>final.series.wins[1]?[1,0]:[0,1],'one rematch-series point for the whole series');
  const status=await get('/api/battle-rematch-status',{code,token:players[0].token,matchKey:matchId.slice(code.length+1)});
  assert.equal(status.status,'available');
  const winner=final.series.wins[0]>final.series.wins[1]?0:1;
  const reward=(await get('/api/series-choice',{code,token:players[winner].token})).seriesReward;
  assert.equal(reward.gold,120,'3-round online series: 240 in all, 120 above the one-battle win');
 }finally{child.kill('SIGTERM');await new Promise(r=>{if(child.exitCode!==null)return r();child.once('exit',r);setTimeout(r,2000).unref();});}
});
