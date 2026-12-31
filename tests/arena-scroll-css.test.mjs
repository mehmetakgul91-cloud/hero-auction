import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const css=readFileSync(new URL('../public/battle-preview.css',import.meta.url),'utf8').replace(/\/\*[\s\S]*?\*\//g,'');
const rules=selector=>[...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([,head])=>head.trim()===selector).map(([,head,body])=>body);
const properties=rule=>Object.fromEntries(rule.split(';').filter(Boolean).map(line=>{const at=line.indexOf(':');return[line.slice(0,at).trim(),line.slice(at+1).trim()]}));

test('arena CSS permits document vertical scrolling while containing horizontal overflow',()=>{
 const [body]=rules('body.arena-fit').map(properties);
 assert.equal(body.height,'auto');assert.match(body['min-height'],/--arena-viewport-height/);
 assert.equal(body['overflow-y'],'auto');assert.equal(body['overflow-x'],'hidden');
 assert.equal(body['overscroll-behavior-y'],'auto');
 assert.equal(body.overflow,undefined);assert.equal(body['overscroll-behavior'],undefined);
});
test('fitted grid keeps definite viewport sizing without trapping overflow',()=>{
 const shell=rules('.arena-room.arena-fit .shell').map(properties);
 assert.match(shell[0].height,/--arena-viewport-height/);
 assert.equal(shell[0].overflow,'visible');
 for(const rule of shell){
  if(rule.overflow)assert.equal(rule.overflow,'visible');
  if(rule['grid-template-rows'])assert.doesNotMatch(rule['grid-template-rows'],/minmax\(0,1fr\)/);
 }
 assert.match(shell[0]['grid-template-rows'],/minmax\(280px,1fr\)/);
 assert.ok(shell.some(rule=>/minmax\(180px,1fr\)/.test(rule['grid-template-rows'])));
});
test('scroll fallback preserves commander tap targets and avoids a fixed shell',()=>{
 const [buttons]=rules('.arena-fit .arena-commander-dock #experimental-commander-controls [data-command]').map(properties);
 assert.equal(buttons.height,'44px');assert.equal(buttons['min-height'],'44px!important');
 for(const rule of rules('.arena-room.arena-fit .shell').map(properties))assert.notEqual(rule.position,'fixed');
});

test('independent lane spans use sixty gapless tracks in fitted and ordinary arenas',()=>{
 const fitted=rules('.arena-room.arena-fit .arena-side .team').map(properties).at(-1);
 assert.equal(fitted['grid-template-rows'],'repeat(60,minmax(0,1fr))');assert.equal(fitted['row-gap'],'0');assert.equal(fitted['min-height'],'0');
 const ordinary=rules('.arena-room .arena-side .team,.arena-side .team').map(properties).at(-1);
 assert.equal(ordinary['grid-template-rows'],'repeat(60,minmax(0,1fr))');assert.equal(ordinary['row-gap'],'0');
 const heroes=rules('.arena-room.arena-fit .arena-side .arena-hero').map(properties);
 assert.ok(heroes.some(hero=>hero.height==='calc(100% - 12px)'&&hero['align-self']==='center'));
 assert.equal(heroes.at(-1).height,'calc(100% - 8px)');
});

test('live compact portrait layout removes only the redundant footer and routine telemetry',()=>{
 assert.match(css,/@media\(max-width:599px\)\{[\s\S]*?\.shell\{grid-template-rows:54px minmax\(280px,1fr\) auto\}/);
 assert.match(css,/:has\(#arena-commander-dock:not\(\[hidden\]\) #experimental-commander-controls:not\(\[hidden\]\)\):has\(#play:disabled\) :is\(\.controls,\.arena-support\)\{display:none!important\}/);
 assert.match(css,/\[data-status\]\[data-routine="true"\]\{display:none!important\}/);
 assert.match(css,/\[data-status\]:not\(\[data-routine="true"\]\)\{grid-row:1;grid-column:1\/-1/);
 assert.match(css,/\[data-energy-meters\]\{grid-row:5\}/);
});
