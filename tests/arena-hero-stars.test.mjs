import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createArenaTeamRenderer,arenaStarDescription} from '../public/arena-team-renderer.js';
import {prepareLiveArenaTeams} from '../commander-live-team-preparation.js';
import {battleRoster} from '../battle-roster.js';

class Element {
 children=[];parent=null;dataset={};style={setProperty(key,value){this[key]=value;}};attributes={};classes=new Set();
 classList={toggle:(key,on)=>on?this.classes.add(key):this.classes.delete(key)};
 append(...nodes){for(const node of nodes){node.parent=this;this.children.push(node);}}
 replaceChildren(...nodes){this.children=[];this.append(...nodes);}
 insertBefore(node,before){this.children=this.children.filter(child=>child!==node);this.children.splice(before?this.children.indexOf(before):this.children.length,0,node);}
 remove(){if(this.parent)this.parent.children=this.parent.children.filter(child=>child!==this);}
 setAttribute(key,value){this.attributes[key]=value;}removeAttribute(key){delete this.attributes[key];}
 set textContent(value){this.text=String(value);this.children=[];}get textContent(){return (this.text||'')+this.children.map(child=>child.textContent).join(' ');}
}
const layout={rows:1,laneRows:{front:[1],back:[]},fittedRows:{front:[1],back:[]},roleNames:{fighter:'Savaşçı'}};
const starBadge=card=>card.children.find(child=>child.className==='arena-star-badge');

for(const side of [0,1])for(const english of [false,true])test(`side ${side}: a hero with series stars shows them over the card, and losing them hides the badge (${english?'EN':'TR'})`,()=>{
 const document={documentElement:{lang:english?'en':'tr'},createElement:()=>new Element()},root=new Element();
 const unit={id:'hero',name:'Kahraman',hp:100,maxHp:100,role:'fighter',lane:'front'};
 const renderer=createArenaTeamRenderer({document,loadArt:()=>null}),update=()=>renderer.update(root,[unit],{side,...layout});
 update();const card=root.children[0],badge=starBadge(card);
 assert.equal(badge.hidden,true);assert.equal(card.classes.has('starred'),false);
 for(const stars of [1,2]){
  unit.stars=stars;update();
  assert.equal(starBadge(root.children[0]),badge,'the same card is kept between snapshots');
  assert.equal(badge.hidden,false);assert.equal(badge.textContent,'★'.repeat(stars));assert.equal(card.dataset.stars,String(stars));
  assert.match(badge.attributes['aria-label'],english?new RegExp(stars+' stars?.*\\+'+20*stars+'% all stats'):new RegExp(stars+' yıldız.*\\+%'+20*stars));
  assert.match(card.title,english?/star/:/yıldız/);assert.match(card.children[0].attributes['aria-label'],english?/star/:/yıldız/);
 }
 unit.stars=7;update();assert.equal(badge.textContent,'★★','never more than the series maximum');
 delete unit.stars;update();assert.equal(badge.hidden,true);assert.equal(card.dataset.stars,undefined);assert.equal(card.classes.has('starred'),false);
});
test('star text names the real bonus and is empty without stars',()=>{
 assert.equal(arenaStarDescription(0),'');assert.equal(arenaStarDescription(undefined),'');
 assert.equal(arenaStarDescription(1),'1 yıldız · tüm değerler +%20');assert.equal(arenaStarDescription(2,true),'2 stars · +40% all stats');
});
test('series stars reach the live arena fighters of both teams',()=>{
 const ids=battleRoster.slice(0,10).map(hero=>hero.id);
 const cards=(list,stars)=>list.map((id,i)=>({id,power:50,...(i===0?{stars}:{}),lane:i<2?'front':'back',role:'tank'}));
 const teams=prepareLiveArenaTeams(cards(ids.slice(0,5),2),cards(ids.slice(5),1),{cardAdapter:'auction'});
 assert.equal(teams[0][0].stars,2);assert.equal(teams[1][0].stars,1);assert.equal(teams[0][1].stars,undefined);
});
test('the canvas arena paints still stars over the head and hides the card badge there',()=>{
 const stage=readFileSync(new URL('../public/arena-stage.js',import.meta.url),'utf8');
 assert.match(stage,/actor\.stars=clampStars\(unit\.stars\)/);
 assert.match(stage,/if\(t\.stars\)drawStars\(ctx,t\.stars,cx,o\.y-o\.lift-S\*1\.02,starR\)/);
 assert.match(stage,/o\.y-S\*1\.04-\(t\.stars\?starR\*2\.3:0\)/,'the target marker moves above the stars');
 const draw=stage.slice(stage.indexOf('function drawStars'),stage.indexOf('// One painting'));
 assert.doesNotMatch(draw,/clock|camera/,'stars do not bob or move the camera');
 const css=readFileSync(new URL('../public/battle-preview.css',import.meta.url),'utf8');
 assert.match(css,/\.battle-arena\.arena-engine \.arena-star-badge\{display:none\}/);
});
