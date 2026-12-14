import test from 'node:test';
import assert from 'node:assert/strict';
import {createRewardedPreview as create,createMatchDoublePreview} from '../tools/rewarded-ad-preview-core.mjs';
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
 assert.equal(t.api.snapshot().gold,100);assert.equal(t.api.snapshot().state,'earned');assert.equal(t.shows,1);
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
 assert.equal(t.api.request(),false);assert.equal(t.api.snapshot().remaining,0);assert.equal(t.api.snapshot().gold,500);
});

test('match reward preview keeps 120 by default and adds exactly 120 once',()=>{
 let ad;
 const m=createMatchDoublePreview({baseGold:120,adBreak(c){ad=c;c.beforeReward(c.beforeAd)}});
 assert.equal(m.snapshot().gold,120);
 m.request();m.decline();assert.equal(m.snapshot().gold,120);
 m.request();m.accept();ad.adDismissed();ad.adViewed();ad.afterAd();assert.equal(m.snapshot().gold,120);
 m.request();m.accept();ad.adViewed();ad.adViewed();ad.afterAd();ad.adBreakDone();
 assert.deepEqual(m.snapshot(),{state:'earned',gold:240,claimed:1,remaining:0,reward:120});
 assert.equal(m.request(),false);
});
test('matches without a positive valid base reward never request an ad',()=>{
 for(const baseGold of [0,-1,NaN,'120',Number.MAX_SAFE_INTEGER]){
  const m=createMatchDoublePreview({baseGold,adBreak(){assert.fail('No eligible reward')}});
  assert.equal(m.request(),false);assert.equal(m.snapshot().gold,0);
 }
});
test('no filled ad leaves the match reward intact and retryable',()=>{
 const m=createMatchDoublePreview({baseGold:120,adBreak(c){c.adBreakDone()}});
 m.request();assert.equal(m.snapshot().gold,120);assert.equal(m.snapshot().remaining,1);
});
