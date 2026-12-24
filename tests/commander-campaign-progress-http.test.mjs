import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createServer} from 'node:net';
import {createHmac} from 'node:crypto';

// The production HTTP dispatcher must route the UI's exact progress request,
// even when the campaign is disabled. Only a local, disposable test process
// knows this signing key; no real account, database or match is used.
test('campaign progress HTTP route requires authenticated Google identity and fails closed when unavailable',{timeout:15000},async()=>{
 const socket=createServer();
 await new Promise(resolve=>socket.listen(0,'127.0.0.1',resolve));
 const port=socket.address().port;await new Promise(resolve=>socket.close(resolve));
 const base='http://127.0.0.1:'+port,secret='37'.repeat(32);
 const child=spawn(process.execPath,['server.js'],{cwd:new URL('..',import.meta.url),env:{PATH:process.env.PATH,PORT:String(port),AUTH_SIGNING_SECRET:secret,DATABASE_URL:'',COMMANDER_TEST_GUEST_MODE:'1',COMMANDER_CAMPAIGN_ENABLED:'0'},stdio:['ignore','pipe','pipe']});
 let logs='';child.stdout.on('data',b=>logs+=b);child.stderr.on('data',b=>logs+=b);
 const post=async body=>{const r=await fetch(base+'/api/commander-campaign/progress',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});return {status:r.status,body:await r.json()}};
 const token=provider=>{const data=Buffer.from(JSON.stringify({sub:'synthetic-campaign-route-'+provider,name:'Fixture',provider,expires:Date.now()+60000})).toString('base64url');return data+'.'+createHmac('sha256',Buffer.from(secret,'hex')).update(data).digest('base64url')};
 try{
  let ready=false;
  for(let i=0;i<100;i++){if(child.exitCode!==null)throw Error(logs);try{if((await fetch(base+'/api/info')).ok){ready=true;break}}catch{}await new Promise(r=>setTimeout(r,50))}
  assert.ok(ready,'server did not start: '+logs);
  assert.equal((await post({})).status,401);
  assert.equal((await post({authToken:token('guest'),provider:'google'})).status,403);
  const google=await post({authToken:token('google')});
  assert.equal(google.status,503,JSON.stringify(google.body));assert.match(google.body.error,/Sefer henüz/);
 }finally{child.kill('SIGTERM');await new Promise(resolve=>child.exitCode!==null?resolve():child.once('exit',resolve))}
});
