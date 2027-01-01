import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {offerProfile} from '../public/legendary-offer.js';
import {rarityForPower} from '../auction-card-pool.js';
import {crazyGamesSource} from '../crazygames-build.js';

const read = path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const roster = JSON.parse(read('battle-roster.json')).characters;

test('public auction offers: all 15 legendaries have distinct art anchors; the other 35 stay ordinary',()=>{
  const directions = [];
  for (const {name,universe,proposedPower} of roster) {
    // Match publicRoom: no internal hero id or power is sent to the client.
    const rarity = rarityForPower(proposedPower);
    const spec = offerProfile({name,universe,rarity});
    if (rarity !== 'legendary') {
      assert.equal(spec,null,name);
      continue;
    }
    assert.ok(spec,name);
    const [tint,kind,source,target,eyes,bend,focus] = spec;
    assert.match(tint,/^#[0-9a-f]{6}$/);
    assert.ok([0,1,2,3].includes(kind) && Number.isFinite(bend));
    assert.deepEqual([source.length,target.length,eyes.length],[2,2,4]);
    assert.ok([...source,...target,...eyes,focus].every(n=>n>=0 && n<=1),name);
    directions.push(JSON.stringify(spec));
  }
  assert.equal(directions.length,15);
  assert.equal(new Set(directions).size,15);
});

test('never decorate a nonlegendary, unknown or missing offer',()=>{
  const card={name:'Vandra',rarity:'legendary',universe:'original'};
  for(const x of [null,{}, {...card,rarity:'rare'}, {...card,universe:'unknown'},
      {...card,name:'constructor'}, {...card,name:'unknown'}]) assert.equal(offerProfile(x),null);
});

test('web and CrazyGames can load the portrait renderer from the correct entry point',()=>{
  const html=read('public/index.html'), app=read('public/app.js'), feature=read('public/legendary-offer.js');
  for (const page of [html,crazyGamesSource(html,'.html')]) assert.ok(page.includes('href="/legendary-offer.css?'));
  assert.match(crazyGamesSource(app,'.js'),/from '\/crazygames\/legendary-offer\.js/);
  assert.match(crazyGamesSource(feature,'.js'),/import\('\/crazygames\/legendary-shader\.js/);
});
