import test from 'node:test';
import assert from 'node:assert/strict';
import {meleeContactDistance,replayMotion,turnToward} from '../public/arena-visual-motion.js';
test('contact preserves distinct hero footprints even with short attack sprites',()=>{
 for(const size of [66,120,156])for(const target of [66,120,156])for(const hand of [.62,.9,.96]){
  assert.ok(meleeContactDistance(size,target,hand)>=(size+target)*.23);
 }
});
test('3D approach and recovery are continuous, with no animation jump at rest or contact',()=>{
 for(const p of [0,1]){const state=replayMotion(p);assert.ok(Math.abs(state.gait)<1e-6);assert.equal(state.move,0);assert.equal(state.face,0);}
 for(const p of [.34,.5,.58]){const state=replayMotion(p);assert.equal(state.move,1);assert.equal(state.gait,0);}
 for(let p=0;p<1;p+=.001){const a=replayMotion(p),b=replayMotion(p+.001);assert.ok(Math.abs(a.move-b.move)<.01);assert.ok(Math.abs(a.gait-b.gait)<.02);assert.ok(Math.abs(a.face-b.face)<.02);}
});
test('facing follows the shortest turn and returns exactly to base',()=>{
 const base=Math.PI-.1,target=-Math.PI+.1;
 assert.equal(turnToward(base,target,0),base);
 assert.ok(Math.abs(turnToward(base,target,.5)-Math.PI)<1e-8);
});
