import test from 'node:test';
import assert from 'node:assert/strict';
import {createRewardedPreview as create,createMatchDoublePreview,createShopRewardPreview} from '../tools/rewarded-ad-preview-core.mjs';
function setup(limit=5){
 let callbacks,shows=0,timeout;
 const api=create({limit,schedule(fn){timeout=fn;return 1},cancel(){timeout=null},adBreak(c){callbacks=c}});
 const offer=()=>{api.request();callbacks.beforeReward(()=>{shows++;callbacks.beforeAd()});};
 return {api,offer,get cb(){return callbacks},get shows(){return shows},expire:()=>timeout?.()};
}
test('provider prepares but never plays before explicit consent',()=>{
 const t=setup();t.offer();assert.equal(t.shows,0);assert.equal(t.api.request(),false);
 assert.equal(t.api.decline(),true);t.cb.adViewed();assert.equal(t.api.snapshot().gold,0);
});
test('verified-in-demo view credits only once; a second click is blocked',()=>{
 const t=setup();t.offer();assert.equal(t.api.accept(),true);assert.equal(t.api.accept(),false);t.cb.adViewed();t.cb.adViewed();t.cb.afterAd();t.cb.adBreakDone();
 assert.equal(t.api.snapshot().gold,250);assert.equal(t.api.snapshot().state,'earned');assert.equal(t.shows,1);
});
test('premature and skipped callbacks cannot credit',()=>{
 const t=setup();t.offer();t.cb.adViewed();assert.equal(t.api.snapshot().gold,0);t.api.accept();
 t.cb.adDismissed();t.cb.adViewed();t.cb.afterAd();assert.equal(t.api.snapshot().gold,0);assert.equal(t.api.snapshot().state,'skipped');
});
test('late callback from old view cannot settle a new view',()=>{
 const t=setup();t.offer();t.api.accept();let old=t.cb;old.afterAd();t.offer();t.api.accept();old.adViewed();old.adBreakDone();assert.equal(t.api.snapshot().gold,0);assert.equal(t.api.snapshot().state,'playing');
});
test('no-fill, blocked script and broken show function release the state',()=>{
 const t=setup();t.api.request();t.cb.adBreakDone();assert.equal(t.api.snapshot().state,'unavailable');
 t.api.request();t.expire();assert.equal(t.api.snapshot().state,'unavailable');t.api.request();t.cb.beforeReward(()=>{throw Error()});t.api.accept();assert.equal(t.api.snapshot().state,'unavailable');assert.equal(t.api.snapshot().gold,0);
});
test('daily-limit simulation disables the action after five successful views',()=>{
 const t=setup();for(let i=0;i<5;i++){t.offer();t.api.accept();t.cb.adViewed();t.cb.afterAd();}
 assert.equal(t.api.request(),false);assert.equal(t.api.snapshot().remaining,0);assert.equal(t.api.snapshot().gold,1250);
});

test('base gold, dust and diamonds are each doubled once; decline and early closure keep them',()=>{
 let ad;
 const base={gold:120,dust:4,diamonds:1};
 const m=createMatchDoublePreview({rewards:base,adBreak(c){ad=c;c.beforeReward(c.beforeAd)}});
 assert.deepEqual(m.snapshot().total,base);
 m.request();m.decline();assert.deepEqual(m.snapshot().total,base);
 m.request();m.accept();ad.adDismissed();ad.adViewed();ad.afterAd();assert.deepEqual(m.snapshot().total,base);
 m.request();m.accept();ad.adViewed();ad.adViewed();ad.afterAd();ad.adBreakDone();
 assert.deepEqual(m.snapshot().total,{gold:240,dust:8,diamonds:2});assert.equal(m.request(),false);
});
test('only original currencies are doubled; no invented reward or unsafe amounts',()=>{
 for(const bad of [0,-1,NaN,'120',Number.MAX_SAFE_INTEGER]){
  const m=createMatchDoublePreview({rewards:{gold:bad,dust:bad,diamonds:bad},adBreak(){assert.fail('No eligible reward')}});
  assert.equal(m.request(),false);assert.deepEqual(m.snapshot().total,{gold:0,dust:0,diamonds:0});
 }
 let ad;
 const m=createMatchDoublePreview({rewards:{dust:5},adBreak(c){ad=c;c.beforeReward(c.beforeAd)}});
 m.request();m.accept();ad.adViewed();ad.afterAd();
 assert.deepEqual(m.snapshot().total,{gold:0,dust:10,diamonds:0});
});
test('missing ad keeps each currency intact and retryable',()=>{
 const base={gold:120,dust:0,diamonds:2};
 const m=createMatchDoublePreview({rewards:base,adBreak(c){c.adBreakDone()}});
 m.request();assert.deepEqual(m.snapshot().total,base);assert.equal(m.snapshot().remaining,1);
});

test('shop always awards 250 and has one exclusive bonus with disclosed thresholds',()=>{
 const rolls=[0,.019,.02,.119,.12];
 let calls=0, ad;
 const store=createShopRewardPreview({random:()=>rolls[calls++],adBreak(c){ad=c;c.beforeReward(c.beforeAd)}});
 for (const bonus of ['diamond','diamond','dust','dust',null]) {
  store.request();store.accept();ad.adViewed();ad.adViewed();ad.afterAd();ad.adBreakDone();
  assert.equal(store.snapshot().lastBonus,bonus);
 }
 assert.equal(calls,5);assert.equal(store.snapshot().gold,1250);assert.equal(store.snapshot().dust,20);assert.equal(store.snapshot().diamonds,2);assert.equal(store.request(),false);
});
test('shop no-fill, decline and early closure do not roll for bonuses',()=>{
 let ad,fill=false;
 const store=createShopRewardPreview({random(){assert.fail('Must not roll')},adBreak(c){ad=c;if(fill)c.beforeReward(c.beforeAd);else c.adBreakDone()}});
 store.request();fill=true;store.request();store.decline();store.request();store.accept();ad.adDismissed();ad.adViewed();ad.afterAd();
 assert.equal(store.snapshot().gold,0);assert.equal(store.snapshot().remaining,5);
});
