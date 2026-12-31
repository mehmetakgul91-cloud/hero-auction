import test from 'node:test';
import assert from 'node:assert/strict';
import {roundScore,reviewDelay} from '../public/arena-round.js';
import {starComparison} from '../public/series-choice.js';
import {fighterFromCard} from '../battle-engine.js';
import {battleRoster} from '../battle-roster.js';

test('the banner always displays my score on the blue side, including seat 1',()=>{
 const state={wins:[1,2]};
 assert.deepEqual(roundScore(state,0),[1,2]);
 assert.deepEqual(roundScore(state,1),[2,1]);
 assert.deepEqual(state.wins,[1,2]);
});
test('entering late omits the scene rather than eating the decision window',()=>{
 const series={phase:'choice',choiceStartsAt:8000};
 assert.equal(reviewDelay(series,1000),2650);
 assert.equal(reviewDelay(series,6000),1300);
 assert.equal(reviewDelay(series,7500),0);
 assert.equal(reviewDelay(series,9000),0);
});
test('both tiers use real roster power without compounding the previous star',()=>{
 for(const card of battleRoster){
  const hero={...card,power:card.proposedPower};
  const stats=stars=>{const u=fighterFromCard({...hero,stars});return [u.maxHp,u.attack,u.defense];};
  for(const stars of [0,1])assert.deepEqual(starComparison({...hero,stars}),{before:stats(stars),after:stats(stars+1)});
  assert.equal(starComparison({...hero,stars:2}),null);
 }
});
