import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createServer} from 'node:net';
import {setTimeout as delay} from 'node:timers/promises';

test('production arena route pauses both authenticated seats, then resumes or casts exactly once', {timeout:30000}, async()=>{
 const socket=createServer();
 await new Promise(resolve=>socket.listen(0,'127.0.0.1',resolve));
 const port=socket.address().port;
 await new Promise(resolve=>socket.close(resolve));
 const base='http://127.0.0.1:'+port,livePath='/api/experimental/commander-live';
 // Fix the test deck and combat RNG in this subprocess only. A randomly
 // lopsided battle can end during the 10-second target retry interval.
 const deterministic='data:text/javascript,'+encodeURIComponent("import crypto from 'node:crypto';let seed=1;const next=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);Math.random=next;crypto.randomInt=(min,max)=>max===undefined?Math.floor(next()*min):min+Math.floor(next()*(max-min));");
 const child=spawn(process.execPath,['--import','./tests/fixtures/arena-emotes-clock.mjs','--import',deterministic,'server.js'],{cwd:new URL('..',import.meta.url),env:{...process.env,PORT:String(port),DATABASE_URL:'',COMMANDER_TEST_GUEST_MODE:'1'},stdio:['ignore','pipe','pipe','ipc']});
 let logs='',clockId=0;
 child.stdout.on('data',b=>logs+=b);
 child.stderr.on('data',b=>logs+=b);
 async function request(path, input={}, status=200,method='POST'){
  const response=await fetch(base+path+(method==='GET'?'?'+new URLSearchParams(input):''),{method,...(method==='POST'?{headers:{'Content-Type':'application/json'},body:JSON.stringify(input)}:{})});
  const data=await response.json();
  assert.equal(response.status,status,JSON.stringify(data));return data;
 }
 const advance=(ms,steps=1,runCallbacks=true)=>new Promise((resolve,reject)=>{
  const id=++clockId;
  const timer=setTimeout(()=>{child.off('message',listener);reject(Error('No clock acknowledgment: '+logs));},3000);
  const listener=m=>{if(m?.type==='arena-emotes-clock'&&m.id===id){clearTimeout(timer);child.off('message',listener);resolve();}};
  child.on('message',listener);child.send({type:'arena-emotes-clock',id,ms,steps,runCallbacks});
 });
 try{
  let ready=false;
  for(let i=0;i<120;i++){if(child.exitCode!==null)throw Error(logs);try{if((await fetch(base+'/api/info')).ok){ready=true;break;}}catch{}await delay(40);}
  assert.ok(ready,logs);
  const players=[];
  for(const [i,commanderId] of ['attack','defense'].entries()){
   const auth=await request('/api/auth/guest',{name:'Ultimate Test '+i});
   players.push({authToken:auth.authToken,commanderId});
   await request('/api/commander/select',players[i]);
  }
  const created=await request('/api/create',players[0]), code=created.room.code;
  players[0].token=created.token;
  players[1].token=(await request('/api/join',{code,...players[1]})).token;
  let room=(await request('/api/state',{code,...players[0]})).room;
  for(let i=0;i<40&&room.phase==='auction';i++)room=(await request('/api/pass',{code,...players[room.turn]})).room;
  assert.equal(room.phase,'finished');
  const {teams}=await request('/api/battle-auction-team',{code,token:players[0].token},200,'GET');
  for(let i=0;i<2;i++){
   const ready=await request('/api/battle-auction-preview',{code,token:players[i].token,positions:[0,1,2,3,4],lanes:['front','front','back','back','back'],roles:teams[i].map(h=>h.role)});
   await request('/api/battle-auction-commander',{code,...players[i],matchKey:ready.matchKey});
  }
  const live=seat=>request(livePath,{code,token:players[seat].token},200,'GET');
  const act=(seat,body,status=200)=>request(livePath,{code,token:players[seat].token,...body},status);
  let left=await live(0);
  await act(0,{action:'open-ultimate',requestId:'too_early_01'},422);
  for(let i=0;i<60&&!left.abilities[0].canUseUltimate;i++){await advance(2000);left=await live(0);}
  assert.equal(left.abilities[0].canUseUltimate,true,'reached a charged ultimate in a real live match');
  let victim=left.teams[1].find(h=>h.hp>0);
  await act(0,{ability:'ultimate',targetIds:[victim.id],requestId:'no_window_01'},422);
  const opened=await act(0,{action:'open-ultimate',requestId:'open_window_01'});
  assert.equal(opened.ultimateTargeting.deadline-opened.serverTime,3000);
  const right=await live(1);
  assert.equal(right.ultimateTargeting.side,1);
  assert.equal(right.ultimateTargeting.id,undefined);
  await advance(2999);
  const still=await live(0);
  assert.equal(still.version,opened.version);
  assert.equal(still.abilities[0].ultimateEnergy,opened.abilities[0].ultimateEnergy);
  await advance(1);
  const expired=await live(0);
  assert.equal(expired.ultimateTargeting,null);
  assert.equal(expired.abilities[0].ultimateTargetMisses,1);
  assert.equal(expired.abilities[0].ultimateTargetRetryMs,10000);
  assert.equal(expired.abilities[0].ultimateEnergy,opened.abilities[0].ultimateEnergy);
  await act(0,{action:'open-ultimate',requestId:'open_window_02'},422);
  // Check the exact resumed wall-time boundary without running ten seconds
  // of unrelated combat callbacks: a short battle may legitimately finish
  // before the retry expires. Initial charge and expiry above used real ticks.
  await advance(9999,1,false);
  const waiting=await live(0);assert.equal(waiting.finished,false);assert.equal(waiting.abilities[0].ultimateTargetRetryMs,1);assert.equal(waiting.abilities[0].canUseUltimate,false);
  await act(0,{action:'open-ultimate',requestId:'still_waiting_02'},422);
  await advance(1,1,false);assert.equal((await live(0)).abilities[0].ultimateTargetRetryMs,0);
  const retry=await act(0,{action:'open-ultimate',requestId:'open_window_02'});
  victim=retry.teams[1].find(h=>h.hp>0);
  const input={ability:'ultimate',targetIds:[victim.id],requestId:'cast_window_02',targetWindowId:retry.ultimateTargeting.id};
  const success=await act(0,input);
  assert.equal(success.ultimateUsed[0],true);
  assert.equal(success.ultimateTargeting,null);
  assert.equal(success.abilities[0].ultimateEnergy,retry.abilities[0].ultimateEnergy-75);
  assert.equal((await act(0,input)).cast.duplicate,true);
 }finally{
  child.kill('SIGTERM');
  await new Promise(resolve=>{if(child.exitCode!==null)return resolve();child.once('exit',resolve);setTimeout(resolve,2000).unref();});
 }
});
