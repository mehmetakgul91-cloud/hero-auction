import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {commanderBranchView} from '../public/commander-profile-view.js';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
test('modern lobby has no persistent active commander or select/change controls',()=>{
 const html=read('public/index.html'),app=read('public/app.js');
 assert.doesNotMatch(html,/id="commander-(?:change-open|change-confirm|select-confirm|onboarding-options)"/);
 assert.doesNotMatch(app,/post\('\/api\/commander\/(?:select|change)'|AKTİF KOMUTAN/);
 assert.match(app,/developmentOnly:true/);assert.match(app,/commanderSelectedBranch=id/);
 assert.match(html,/Komutanını maç hazırlığında seç/);
});
test('all four branch previews use their own levels and do not mutate a stored legacy preference',()=>{
 const profile={commanderId:'attack',levels:{attack:17,defense:34,magic:2,support:40}},before=structuredClone(profile);
 for(const stat of Object.keys(profile.levels)){
  const current=commanderBranchView(profile,stat,{gold:1_000_000});
  assert.equal(current.cap,40);assert.equal(current.stats.level,profile.levels[stat]);assert.equal(current.bonus,profile.levels[stat]*.5);
 }
 assert.deepEqual(profile,before);
});
