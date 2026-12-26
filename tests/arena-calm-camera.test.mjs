import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {arenaCameraGoal,FINALE_ZOOM,SHAKE_LIMIT} from '../public/arena-stage.js';

const source=readFileSync(new URL('../public/arena-stage.js',import.meta.url),'utf8');
const view={width:390,height:620};

test('the camera stays centred and unzoomed for the whole fight',()=>{
 const goal=arenaCameraGoal(view);
 assert.deepEqual([goal.x,goal.y,goal.z],[195,310,1]);
 // Specials and hits no longer queue camera shots, so back-to-back specials cannot zoom in and out.
 assert.doesNotMatch(source,/shots\b|shot\(/);
 assert.doesNotMatch(source,/z:1\.14|zoom:2\.35|camera\.shake=16/);
});
test('the final blow gets one small, slow push in, and none with reduced motion',()=>{
 const who={x:80,y:420,size:90};
 const goal=arenaCameraGoal({...view,finale:{who}});
 assert.ok(FINALE_ZOOM<=1.2,'finale zoom stays small');
 assert.equal(goal.z,FINALE_ZOOM);
 assert.ok(goal.k<=1.6,'finale eases in slowly');
 assert.ok(Math.abs(goal.x-195)<=Math.abs(80-195)*.4,'the view only leans toward the fallen hero');
 assert.equal(arenaCameraGoal({...view,finale:{who},reduced:true}).z,1);
});
test('screen shake is capped to a couple of pixels and ordinary hits do not shake the view',()=>{
 assert.ok(SHAKE_LIMIT<=2);
 assert.match(source,/Math\.min\(SHAKE_LIMIT,v\*\.4\)/);
 assert.doesNotMatch(source,/api\.shake\(strong/);
});
