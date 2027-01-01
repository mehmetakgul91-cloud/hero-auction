// The battle scene: one camera over one painted world. Ground, fighters, spells
// and damage numbers share the same coordinates and the same frame. The DOM
// cards stay on top for names, health, targeting and assistive technology.
// Presentation only: it never calculates damage or delays a server snapshot.
import {arenaLightProfile,drawCloak,drawHeroLight,heroLightLevel,makeArenaHaze} from './arena-hero-light.js?v=tiers-1';
import {heroSpriteProfile} from './hero-melee-sprites.js';
import {heroAttackSignature,heroAttackTiming} from './hero-attack-effects.js';
import {abilitySpec,playAbility,playStrike} from './arena-stage-abilities.js';
import {COMMANDERS,playCommander} from './arena-stage-commander.js';
import {GROUND_DETAIL,bakeArenaGround} from './arena-ground-detail.js';
import {clampStars} from './series-rules.js';
import {meleeContactDistance} from './arena-visual-motion.js';

const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const ease=t=>{t=clamp(t);return t*t*(3-2*t);};
const lerp=(a,b,t)=>a+(b-a)*t;
const TAU=Math.PI*2;
const WORLDS={
 ruins:{src:'/images/arena-themes/ruins-premium.webp',ray:'255,232,165',mote:'#d8ff9c',shade:'8,14,10'},
 savanna:{src:'/images/arena-themes/savanna-premium.webp',ray:'255,205,120',mote:'#ffd58a',shade:'24,12,4'},
 fjord:{src:'/images/arena-themes/fjord-ground-v2.webp',ray:'205,228,255',mote:'#eef7ff',shade:'8,14,26'}
};

// Two lines facing each other across the middle; near fighters are larger.
export function arenaFormation({width,height,lanes}){
 const field=Math.min(width,height*1.2),size=clamp(Math.min(field*.31,height*.215),66,156);
 const top=Math.max(size*1.04,height*.25),bottom=height-Math.max(30,size*.3);
 return lanes.map((team,side)=>{
  const totals={front:0,back:0},seen={front:0,back:0};
  for(const lane of team)totals[lane]++;
  return team.map(lane=>{
   const n=totals[lane],k=seen[lane]++,step=n>1?Math.min((bottom-top)/(n-1),size*1.34):0;
   const y=(top+bottom)/2+(k-(n-1)/2)*step,arc=n>1?1-(k/(n-1)*2-1)**2:1;
   const inset=lane==='front'?.34+.03*arc:.145,x=width/2+(side?1:-1)*(.5-inset)*field;
   const natural=size*lerp(.9,1.1,clamp((y-top)/Math.max(1,bottom-top)));
   // A full lane needs five complete slots, not four gaps between feet.
   // Keep 26 CSS px for the name and both meters, plus a gutter. The
   // tallest idle caster can float 6.5% above its .965 sprite anchor.
   if(n===5&&step<size*1.1*1.04+31){
    const pitch=height/n,foot=(k+1)*pitch-30;
    const centre=width/2+(side?1:-1)*field*(lane==='front'?.18-.017*arc:.33);
    return {x:centre,y:foot,size:Math.min(natural,Math.max(12,(pitch-31)/1.04)),lane,packed:true};
   }
   return {x,y,size:natural,lane};
  });
 });
}
// Two fighters may not share a footprint. Returns how far each must step aside
// ([ax,ay,bx,by]); the heavier "weight" moves more, so a running attacker steps
// around a standing fighter instead of shoving him. Formation spots never touch.
export const FOOTPRINT={x:.46,y:.24};
export function footprintPush(a,b){
 const size=(a.size+b.size)/2,rx=FOOTPRINT.x*size,ry=FOOTPRINT.y*size;
 let dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx/rx,dy/ry);
 if(d>=1)return [0,0,0,0];
 // Exactly on top of each other: split up and down, the same way every frame.
 if(d<1e-3){dx=0;dy=(a.key<b.key?1:-1)*ry*1e-3;d=1e-3;}
 const need=1/d-1,wa=a.weight??1,wb=b.weight??1,share=wa+wb||1;
 return [-dx*need*wa/share,-dy*need*wa/share,dx*need*wb/share,dy*need*wb/share].map(v=>v||0);
}
// Screen position of a world point for a camera {x,y,z} (x,y = world centre).
export function cameraMatrix({x,y,z},{width,height},shake={x:0,y:0}){
 return {z,tx:width/2-x*z+shake.x,ty:height/2-y*z+shake.y};
}
// Where the camera wants to be. The view stays still through the whole fight:
// specials, hits and commanders never zoom or pan it, because a camera that
// moves in and out between blows makes people dizzy. Only the final blow gets
// one slow, small push in, and none at all with reduced motion.
export const FINALE_ZOOM=1.18,CAMERA_EASE=1.6,FINALE_EASE=1.4,SHAKE_LIMIT=2;
export function arenaCameraGoal({width,height,finale=null,reduced=false}){
 const centre={x:width/2,y:height/2,z:1,k:CAMERA_EASE};
 if(!finale||reduced)return centre;
 const {who}=finale;
 return {x:lerp(centre.x,who.x,.35),y:lerp(centre.y,who.y-who.size*.3,.35),z:FINALE_ZOOM,k:FINALE_EASE};
}
export function castTiming(time,{special=false,splash=false,self=false,reducedMotion=false}={}){
 return heroAttackTiming(time,{special:special||splash,self:false,settled:reducedMotion||self&&!special});
}

export function createArenaStage({root,allowHeroLight=()=>true,setTimer=setTimeout,clearTimer=clearTimeout}){
 // Read-only record of painted numbers: canvas text has no DOM node for tests to find.
 const painted=[];
 const doc=root.ownerDocument,view=doc.defaultView;
 const ground=doc.createElement('canvas'),air=doc.createElement('canvas');
 ground.className='arena-canvas arena-canvas-ground';air.className='arena-canvas arena-canvas-air';
 for(const c of [ground,air])c.setAttribute('aria-hidden','true');
 const g=ground.getContext?.('2d'),a=air.getContext?.('2d');
 const hazeTile=makeArenaHaze(doc);
 const actors=new Map(),byCard=new WeakMap(),casts=new Map(),timers=new Set();
 const effects=[],particles=[],glows=new Map(),worlds=new Map();
 const camera={x:0,y:0,z:1,fx:0,fy:0,fz:1,shake:0};
 let focus=null,sun=null,active=false,failed=!g||!a,frame=0,last=0,clock=0,width=0,height=0,dpr=1,quality=2,slow=1,dim=0,dimTarget=0,finale=null,cheering=null,reduced=false,slowFrames=0,frames=0,observer=null;

 /* ---------- assets ---------- */
 function loadImage(src){return new Promise((resolve,reject)=>{const image=new view.Image();image.decoding='async';image.onload=()=>resolve(image);image.onerror=()=>reject(Error('art '+src));image.src=src;});}
 function sheetFrom(image){
  const w=image.naturalWidth,h=image.naturalHeight,cw=w/3,ch=h/2;
  const sheet=doc.createElement('canvas');sheet.width=w;sheet.height=h;const ctx=sheet.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,0,0);
  const grey=doc.createElement('canvas');grey.width=cw;grey.height=ch;
  const pixels=ctx.getImageData(0,0,w,h),d=pixels.data;
  for(let i=0;i<d.length;i+=4){
   if(!d[i+3])continue;
   const l=d[i]*.3+d[i+1]*.59+d[i+2]*.11;
   for(let k=0;k<3;k++)d[i+k]=(l+(d[i+k]-l)*1.32)*1.17+3;
  }
  ctx.putImageData(pixels,0,0);
  const idle=ctx.getImageData(0,0,cw,ch),q=idle.data;
  for(let i=0;i<q.length;i+=4){const l=(q[i]*.3+q[i+1]*.59+q[i+2]*.11)*.62;q[i]=l;q[i+1]=l*1.02;q[i+2]=l*1.1;}
  grey.getContext('2d').putImageData(idle,0,0);
  const white=doc.createElement('canvas');white.width=cw;white.height=ch;const wc=white.getContext('2d');
  wc.drawImage(sheet,0,0,cw,ch,0,0,cw,ch);wc.globalCompositeOperation='source-in';wc.fillStyle='#fff';wc.fillRect(0,0,cw,ch);
  return {sheet,grey,white,cw,ch};
 }
 function glow(color){
  if(glows.has(color))return glows.get(color);
  const c=doc.createElement('canvas');c.width=c.height=64;const x=c.getContext('2d'),r=x.createRadialGradient(32,32,0,32,32,32);
  r.addColorStop(0,'#fff');r.addColorStop(.22,color);r.addColorStop(1,'rgba(0,0,0,0)');x.globalAlpha=1;x.fillStyle=r;x.fillRect(0,0,64,64);
  // Fade the tinted rim in a second pass so any CSS colour works.
  x.globalCompositeOperation='destination-in';const m=x.createRadialGradient(32,32,4,32,32,32);m.addColorStop(0,'#000');m.addColorStop(.35,'rgba(0,0,0,.55)');m.addColorStop(1,'rgba(0,0,0,0)');x.fillStyle=m;x.fillRect(0,0,64,64);
  glows.set(color,c);return c;
 }
 function fail(error){if(!failed)view.console?.warn('Arena scene unavailable, using cards:',error?.message);failed=true;deactivate();}
 function world(){
  const theme=WORLDS[root.dataset.arenaTheme]?root.dataset.arenaTheme:'ruins';
  if(!worlds.has(theme)){
   worlds.set(theme,null);const spec=GROUND_DETAIL[theme];
   // The painting decides when the scene can start; its photo detail is optional.
   const detailPromise=spec?.src?loadImage(spec.src).catch(()=>null):null;
   loadImage(WORLDS[theme].src).then(image=>{
    const paint=detail=>{let ground=image;try{ground=bakeArenaGround({doc,image,detail,spec});}catch{}worlds.set(theme,ground);};
    paint(null);activate();
    detailPromise?.then(detail=>{if(detail)paint(detail);});
   }).catch(error=>{if((WORLDS[root.dataset.arenaTheme]?root.dataset.arenaTheme:'ruins')===theme)fail(error);else worlds.delete(theme);});
  }
  return {theme,image:worlds.get(theme),...WORLDS[theme]};
 }

 /* ---------- lifecycle ---------- */
 function activate(){
  if(active||failed||!actors.size||!world().image)return;
  for(const actor of actors.values())if(!actor.art)return;
  active=true;root.prepend(ground);root.append(air);root.classList.add('arena-engine');
  if(!observer&&view.ResizeObserver){observer=new view.ResizeObserver(()=>layout());observer.observe(root);}
  layout();camera.x=camera.fx=width/2;camera.y=camera.fy=height/2;start();
 }
 function deactivate(){
  active=false;stop();ground.remove();air.remove();root.classList.remove('arena-engine');observer?.disconnect();observer=null;
  for(const actor of actors.values())actor.card.style.translate='';
  for(const side of root.querySelectorAll('.arena-side')){side.style.transform='';side.style.transformOrigin='';}
 }
 function start(){if(active&&!frame&&!doc.hidden){last=0;frame=view.requestAnimationFrame(tick);}}
 function stop(){if(frame)view.cancelAnimationFrame(frame);frame=0;}
 const offset=node=>{let x=0,y=0;for(let n=node;n&&n!==root;n=n.offsetParent){x+=n.offsetLeft;y+=n.offsetTop;}return {x,y};};
 function layout(){
  if(!active)return;
  const w=root.clientWidth,h=root.clientHeight;if(!w||!h)return;
  const resized=w!==width||h!==height;width=w;height=h;
  // Draw at the screen's own pixel density (phones are often 3x): a canvas
  // drawn at fewer pixels is stretched by the browser and the heroes and the
  // floor look soft. A device that cannot keep up first loses effects, and
  // never drops below 1.5x.
  const limit=[1.5,2,3][quality];dpr=Math.min(view.devicePixelRatio||1,limit);
  for(const c of [ground,air]){const cw=Math.round(w*dpr),ch=Math.round(h*dpr);if(c.width!==cw||c.height!==ch){c.width=cw;c.height=ch;}}
  const teams=[[],[]];for(const actor of actors.values())teams[actor.side].push(actor);
  for(const team of teams)team.sort((p,q)=>p.index-q.index);
  const spots=arenaFormation({width,height,lanes:teams.map(team=>team.map(t=>t.lane))});
  teams.forEach((team,side)=>team.forEach((actor,i)=>{
   const spot=spots[side][i];Object.assign(actor,{hx:spot.x,hy:spot.y,size:spot.size,packed:!!spot.packed});
   actor.card.classList.toggle('arena-full-lane',actor.packed);
   if(resized||!actor.placed){actor.x=spot.x;actor.y=spot.y;actor.placed=true;}
   const portrait=actor.card.querySelector('.arena-portrait');if(!portrait)return;
   const at=offset(portrait);actor.card.style.translate=`${(spot.x-at.x-portrait.offsetWidth/2).toFixed(1)}px ${(spot.y-at.y-portrait.offsetHeight).toFixed(1)}px`;
  }));
  if(resized&&!finale){camera.x=camera.fx=w/2;camera.y=camera.fy=h/2;}
 }
 // Called after every committed render. Creates, moves or updates the fighters.
 function sync(teams){
  if(failed)return;
  const wanted=new Set();let changed=false;
  for(let side=0;side<2;side++){
   const parent=doc.getElementById(side?'team-b':'team-a');if(!parent)return;
   (teams[side]||[]).forEach((unit,index)=>{
    const key=side+':'+unit.id,card=[...parent.children].find(c=>c.dataset.heroId===unit.id),profile=heroSpriteProfile(unit);if(!card)return;
    if(!profile){failed=true;deactivate();return;}
    wanted.add(key);let actor=actors.get(key);
    const lane=unit.lane==='front'?'front':'back';
    if(!actor||actor.card!==card){
     actor={key,id:unit.id,side,index,lane,card,profile,role:unit.role,name:unit.name,x:0,y:0,hx:0,hy:0,size:90,phase:(index*1.7+side*.9)%TAU,cast:null,hit:null,dead:unit.hp<=0,fall:unit.hp<=0?9:0,rise:0,art:null};
     actor.light=arenaLightProfile(unit,profile);
     actors.set(key,actor);byCard.set(card,actor);changed=true;
     loadImage(profile.src).then(image=>{actor.art=sheetFrom(image);activate();}).catch(fail);
    }
    if(actor.lane!==lane||actor.index!==index){actor.lane=lane;actor.index=index;changed=true;}
    actor.shield=unit.hp>0&&Number(unit.shield)>0;
    actor.stunned=unit.hp>0&&(unit.commanderStunNextAction===true||unit.commanderStunNextAttack===true);
    actor.surge=card.classList.contains('arcane-surge-active');
    actor.stars=clampStars(unit.stars);
    if(unit.hp<=0&&!actor.dead)actor.dying=true;
    if(unit.hp>0&&(actor.dead||actor.dying)){if(actor.dead){actor.rise=1;light(actor);}actor.dead=false;actor.dying=false;actor.fall=0;}
   });
  }
  for(const [key,actor] of actors)if(!wanted.has(key)){actors.delete(key);actor.card.style.translate='';changed=true;}
  if(active&&changed)layout();else if(!active)activate();
 }

 /* ---------- casting ---------- */
 const chest=t=>({x:t.x,y:t.y-t.size*.46});
 const api={get clock(){return clock;},get width(){return width;},get height(){return height;},get quality(){return quality;},glow,
  effect(life,layer,draw,delay=0){if(effects.length<160)effects.push({at:clock+delay,life,layer,draw});},
  at(delay,run){effects.push({at:clock+delay,life:0,layer:'once',run});},
  spray(o){spray(o);},shake(v){if(!reduced)camera.shake=Math.max(camera.shake,Math.min(SHAKE_LIMIT,v*.4));},chest,
  foes:side=>[...actors.values()].filter(t=>t.side!==side&&!t.dead),allies:side=>[...actors.values()].filter(t=>t.side===side&&!t.dead)};
 function later(fn,ms){const id=setTimer(()=>{timers.delete(id);fn();},ms);timers.add(id);}

 function cast({actorCard,targetCard,hero,kind,special=false,splash=false,critical=false,label='',time=850,reducedMotion=false,castKey,onContact=()=>{}}){
  const actor=byCard.get(actorCard),target=byCard.get(targetCard);if(!active||!actor||!target)return;
  reduced=reducedMotion;
  const friendly=kind==='heal'||kind==='shield',signature=heroAttackSignature(hero,kind),group=casts.get(castKey);
  const timing=castTiming(time,{special,splash,self:actor===target,reducedMotion});
  if(friendly&&!special&&!reducedMotion)timing.arrival=0;
  if(group&&!friendly&&group.impactAt>clock){timing.arrival=Math.round((group.impactAt-clock)*1000);timing.total=timing.arrival+timing.impact;}
  const now=clock,impactAt=now+timing.arrival/1000,strong=special||critical;
  const spec=abilitySpec(actor.profile,signature),scene={stage:api,actor,target,targets:[target],spec,signature,special,critical,friendly,arrival:timing.arrival/1000,dir:target===actor?(actor.side?-1:1):(target.x>=actor.x?1:-1)};
  if(!splash&&(!group||friendly)&&actor!==target)focus={actor,target,friendly,until:impactAt+.35};
  if(reducedMotion){contact();return {signature,impactAt:Date.now(),...timing,painted:true};}
  const body=!splash&&!actor.dead&&(target!==actor||special)&&!(group&&!friendly&&!group.friendly);
  if(body){
   actor.cast={at:now,arrival:timing.arrival/1000||.36,special,target,dir:scene.dir,still:friendly||actor.profile.stationary===true};
   if(special){
    dimTarget=.18;later(()=>{dimTarget=0;},timing.arrival+420);
    scene.targets=friendly?[target]:actor.profile.effect==='splash'?api.foes(actor.side):[target];
    if(!group?.staged)playAbility(scene);
   }
  }
  actor.actingUntil=impactAt+.25;target.aimedUntil=impactAt;target.aimedKind=friendly?'ally':'foe';
  target.incoming=Math.max(target.incoming||0,impactAt);
  if(special&&body)target.spotUntil=impactAt+.45;
  if(!friendly||!group)casts.set(castKey,{impactAt,friendly,staged:!!group?.staged||body&&special});
  if(casts.size>12)casts.delete(casts.keys().next().value);
  function contact(){
   if(friendly){if(!special||reducedMotion)light(target,spec.color,kind);}
   else{
    const v=Math.hypot(target.x-actor.x,target.y-actor.y)||1;
    // Hit-stop: both fighters freeze for a few frames before the recoil, so the
    // blow reads as landing. Wall-clock timers are untouched (picture only).
    const stop=reducedMotion||splash?0:strong?.085:.055;
    target.hit={at:clock+stop,x:(target.x-actor.x)/v,y:(target.y-actor.y)/v,power:splash?.4:strong?1.15:.9,flash:splash?.35:strong?.8:.6};
    if(actor.cast&&actor.cast.target===target)actor.cast.stop=stop;
    if(!reducedMotion){
     if(!splash)playStrike(scene);
     // Ordinary blows move the fighters, never the view.
    }else ring(target,'#fff');
   }
   number(target,label,{kind:friendly?kind:'damage',critical,small:splash});
   onContact();
  }
  if(timing.arrival>0)later(contact,timing.arrival);else contact();
  return {signature,impactAt:Date.now()+timing.arrival,...timing,painted:true};
 }
 /* ---------- commander ---------- */
 const commanders=new Map();
 function preloadCommanders(kinds){for(const kind of kinds)if(COMMANDERS[kind]&&!commanders.has(kind)){commanders.set(kind,null);loadImage(COMMANDERS[kind].src).then(image=>{const sheet=sheetFrom(image),outline=doc.createElement('canvas');outline.width=sheet.sheet.width;outline.height=sheet.sheet.height;const x=outline.getContext('2d');x.drawImage(sheet.sheet,0,0);x.globalCompositeOperation='source-in';x.fillStyle=COMMANDERS[kind].color;x.fillRect(0,0,outline.width,outline.height);commanders.set(kind,{...sheet,outline});}).catch(()=>commanders.delete(kind));}}
 // Returns false when the scene cannot show him; the ordinary cue remains.
 function commander({kind,side,targetSide=side,targetId=null,ms=2200,reducedMotion=false}){
  preloadCommanders([kind]);const sheet=commanders.get(kind);if(!active||!sheet||finale)return false;
  reduced=reducedMotion;const target=targetId===null?null:actors.get(targetSide+':'+targetId)||null,all=[...actors.values()];
  if(!reducedMotion){dimTarget=.12;later(()=>{dimTarget=0;},ms-250);}
  if(target)target.spotUntil=clock+ms/1000;
  playCommander({stage:api,sheet,kind,side,target,team:api.allies(side),foes:api.foes(side),size:all.reduce((n,t)=>n+t.size,0)/all.length,seconds:ms/1000,reduced:reducedMotion});
  return true;
 }
 function ring(t,color){api.effect(.5,'ground',(c,p)=>{c.globalAlpha=1-p;c.strokeStyle=color;c.lineWidth=3;c.beginPath();c.ellipse(t.x,t.y,t.size*(.25+.35*p),t.size*(.09+.13*p),0,0,TAU);c.stroke();});}
 function light(t,color='#9dffc4',kind='heal'){
  ring(t,color);
  if(reduced)return;
  spray({x:t.x,y:t.y-t.size*.1,n:16,color,speed:t.size*.3,up:t.size*.95,spread:t.size*.4,life:.9,size:t.size*.07,gravity:-t.size*.25,shape:kind==='heal'?'plus':'dot'});
  api.effect(.75,'air',(c,p)=>{c.globalCompositeOperation='lighter';c.globalAlpha=Math.sin(p*Math.PI)*.55;const w=t.size*.62;c.drawImage(glow(color),t.x-w,t.y-t.size*1.35,w*2,t.size*1.6);});
 }
 function number(t,text,{kind='damage',critical=false,small=false}={}){
  if(!text||finale)return;
  painted.push({id:t.id,side:t.side,text,kind});if(painted.length>40)painted.shift();
  const colour={damage:critical?'#ff6b5e':'#ffe9a3',heal:'#7dffb8',shield:'#93e6ff',note:'#fff'}[kind]||'#fff';
  const px=(kind==='note'?.2:small?.2:critical?.4:.32)*Math.max(84,t.size),side=kind==='shield'?-t.size*.34:kind==='heal'?0:((t.numbers=(t.numbers||0)+1)%3-1)*t.size*.16;
  api.effect(kind==='note'?1.3:1.05,'text',(c,p)=>{
   // The other lane on this side is empty. Float hit values there,
   // rather than across the name and HP of the teammate directly above.
   const beside=t.packed&&kind!=='note',pop=p<.12?lerp(beside?1.15:1.9,1,ease(p/.12)):1,rise=ease(p)*t.size*(beside?.21:.42);
   const field=Math.min(width,height*1.2);
   const valueX=width/2+(t.side?1:-1)*field*(t.lane==='back'?.12:.38);
   c.globalAlpha=p>.72?1-(p-.72)/.28:1;c.translate(beside?valueX:t.x+side,beside?t.hy-t.size*.36-rise:t.y-t.size-rise);const fit=pop/Math.pow(camera.z,.75);c.scale(fit,fit);if(critical)c.rotate(-.07);
   c.font=`950 ${px}px system-ui,sans-serif`;c.textAlign='center';c.lineJoin='round';c.lineWidth=px*.17;c.strokeStyle='#1c0c08e8';
   if(beside)c.scale(Math.min(1,field*.17/Math.max(1,c.measureText(text).width)),1);
   c.strokeText(text,0,0);c.fillStyle=colour;c.fillText(text,0,0);
  });
 }
 function spray({x,y,n=10,color='#fff',speed=80,up=0,spread=4,life=.6,size=5,gravity=240,shape='dot',angle=null,cone=TAU,drag=1.5,delay=0}){
  const count=Math.round(n*(finale?1:[.3,.45,.55][quality]));
  for(let i=0;i<count&&particles.length<420;i++){
   const direction=angle===null?Math.random()*TAU:angle+(Math.random()-.5)*cone,v=speed*(.35+Math.random()*.85);
   particles.push({x:x+(Math.random()-.5)*spread*2,y:y+(Math.random()-.5)*spread,vx:Math.cos(direction)*v,vy:Math.sin(direction)*v-up*(.5+Math.random()*.6),g:gravity,drag,life:life*(.6+Math.random()*.6),t:-delay-(delay?Math.random()*.04:0),size:size*(.55+Math.random()*.8),color,shape,r:Math.random()*TAU,vr:(Math.random()-.5)*9});
  }
 }

 /* ---------- frame ---------- */
 function pose(t){
  const o={x:t.hx,y:t.hy,cell:0,next:-1,blend:0,sx:1,sy:1,rot:0,face:t.side?-1:1,lift:0,scale:1,trail:0};
  const still=reduced||t.dead,beat=clock*(t.role==='assassin'?3.4:2.3)+t.phase;
  if(!still){
   if(['energy','support'].includes(t.role))o.lift=t.size*(.035+.03*Math.sin(beat));
   else{o.sy=1+.022*Math.sin(beat);o.sx=1-.012*Math.sin(beat);}
   if(t.role==='assassin')o.rot=.025*Math.sin(beat*.8);
  }
  const c=t.cast;
  if(c&&!t.dead){
   const time=clock-c.at,p=time/c.arrival,first=c.special?3:0,S=t.size;o.face=c.dir;
   const hand=(c.special?t.profile.specialContact:t.profile.contact)||[.9,.4];
   const reach=c.still?{x:t.hx+c.dir*S*.2,y:t.hy}:{x:c.target.hx-c.dir*meleeContactDistance(S,c.target.size,hand[0]),y:c.target.hy+S*.07};
   if(p<1){
    const wind=ease(p/.3)*(1-ease((p-.3)/.2)),go=c.still?ease((p-.1)/.5):ease((p-.28)/.72)**1.5;
    o.x=lerp(t.hx,reach.x,go)-c.dir*S*.13*wind;o.y=lerp(t.hy,reach.y,go);
    o.lift+=c.still?0:S*.2*Math.sin(Math.PI*go);o.sy*=1-.09*wind;o.sx*=1+.06*wind;o.rot=c.dir*(.12*Math.sin(Math.PI*go)-.09*wind);
    o.scale=1+.10*ease(p/.5);const v=p<.55?ease(p/.55):1+ease((p-.55)/.45),i=Math.min(1,Math.floor(v));
    o.cell=first+i;o.next=o.cell+1;o.blend=ease((v-i-.35)/.3);o.trail=c.still?0:Math.sin(Math.PI*go);
    if(c.special&&p<.18){o.cell=0;o.next=first;o.blend=ease(p/.18);}
   }else{
    const hold=(c.special?.22:.12)+(c.stop||0),back=ease((time-c.arrival-hold)/(c.special?.34:.26));
    if(back>=1){t.cast=null;}
    else{o.x=lerp(reach.x,t.hx,back);o.y=lerp(reach.y,t.hy,back);o.lift+=c.still?0:S*.15*Math.sin(Math.PI*back);o.scale=1.10-.10*back;o.cell=first+2;o.next=0;o.blend=ease(back);}
   }
  }
  const h=t.hit;
  if(h&&!reduced){
   const time=clock-h.at,k=Math.exp(-time*8)*Math.cos(time*19)*h.power*t.size;
   if(time<0){o.sx*=1.05;o.sy*=.95;}// frozen in the hit-stop, slightly squashed
   else if(time>.7)t.hit=null;else{o.x+=h.x*k*.17;o.y+=h.y*k*.07;o.rot+=Math.sign(h.x||1)*k/t.size*.16;}
  }
  if(t.dead){
   const p=clamp(t.fall/.62),drop=p<1?p*p:1-.06*Math.sin(clamp((t.fall-.62)/.2)*Math.PI);
   o.rot=(t.side?1:-1)*1.5*drop;o.y+=t.size*.02;o.x+=(t.side?-1:1)*t.size*.2*drop;o.lift=t.size*.1*drop;
  }else if(cheering===t.side&&!reduced){const j=Math.abs(Math.sin(clock*5.4+t.phase));o.lift=t.size*.24*j;o.sy=1+.06*j;}
  if(t.rise>0){o.lift+=t.size*.2*t.rise;}
  t.x=o.x;t.y=o.y;return o;
 }
 // Keeps living fighters off each other's footprint. Pushes are worked out from
 // the animated poses, then eased in, so nobody jitters or teleports.
 function separate(poses,dt){
  const live=poses.filter(([t])=>!t.dead&&finale?.who!==t);
  for(const [t] of poses){t.pushX=0;t.pushY=0;}
  const weight=t=>t.cast&&!t.cast.still?1:t.cast?.6:.25;
  for(let i=0;i<live.length;i++)for(let j=i+1;j<live.length;j++){
   const [a,oa]=live[i],[b,ob]=live[j];
   // Attacker and target also keep distinct foot positions; weapon and effects make contact.
   const [ax,ay,bx,by]=footprintPush({x:oa.x,y:oa.y,size:a.size,weight:weight(a),key:a.key},{x:ob.x,y:ob.y,size:b.size,weight:weight(b),key:b.key});
   a.pushX+=ax;a.pushY+=ay;b.pushX+=bx;b.pushY+=by;
  }
  const k=reduced?1:1-Math.exp(-16*dt);
  for(const [t,o] of poses){
   t.nudgeX=lerp(t.nudgeX||0,t.pushX,k);t.nudgeY=lerp(t.nudgeY||0,t.pushY,k);
   if(Math.abs(t.nudgeX)<.05&&Math.abs(t.nudgeY)<.05){t.nudgeX=t.nudgeY=0;continue;}
   o.x+=t.nudgeX;o.y+=t.nudgeY;t.x=o.x;t.y=o.y;
  }
  return poses;
 }
 function drawActor(ctx,t,o){
  const {art}=t,S=t.size*o.scale;if(!art)return;
  const put=(source,sx,sy)=>ctx.drawImage(source,sx,sy,art.cw,art.ch,-S/2,-S*.965,S,S);
  const cell=i=>put(art.sheet,(i%3)*art.cw,Math.floor(i/3)*art.ch);
  if(o.trail>.25&&quality>0){
   for(let i=2;i>0;i--){ctx.save();ctx.globalAlpha=.13*o.trail*(3-i);ctx.translate(o.x-o.face*i*S*.17,o.y-o.lift);ctx.scale(o.face,1);cell(o.cell);ctx.restore();}
  }
  ctx.save();ctx.translate(o.x,o.y-o.lift);ctx.rotate(o.rot);ctx.scale(o.face*o.sx,o.sy);
  if(t.lightLevel)drawHeroLight(ctx,t,o,S,clock,false,t.lightLevel,quality,hazeTile);
  if(t.dead&&!(finale&&finale.who===t)){
   const fade=clamp((t.fall-.3)/.6);
   if(fade<1){cell(0);}
   ctx.globalAlpha=fade*.8;if(fade<1)ctx.globalAlpha=fade;put(art.grey,0,0);
  }else{
   const mix=o.next>=0?o.blend:0;
   if(mix<1){
    ctx.globalAlpha=1-mix;
    if(t.lightLevel&&t.light.legendary&&quality>0&&!t.cast&&o.cell===0)drawCloak(ctx,t,S,art,clock);
    else cell(o.cell);
   }
   if(mix>0){ctx.globalAlpha=mix;cell(o.next);}
  }
  if(t.lightLevel)drawHeroLight(ctx,t,o,S,clock,true,t.lightLevel,quality,hazeTile);
  const flash=t.hit?clamp(1-(clock-t.hit.at)/.13):0;
  if(flash>0&&!t.cast){ctx.globalAlpha=flash*(t.hit.flash??.4);put(art.white,0,0);}
  ctx.restore();
 }
 function drawFooting(ctx,t,o){
  const S=t.size,w=S*.36*(1-clamp(o.lift/S)*.6);
  ctx.save();ctx.translate(o.x,o.y);
  // A long soft shadow away from the painting's sun, under the round contact shadow.
  if(sun&&quality>0){const k=1-clamp(o.lift/S);ctx.save();ctx.translate(-sun[0]*S*.17,-sun[1]*S*.05);ctx.rotate(-sun[0]*.14);ctx.scale(1,.3);const c=ctx.createRadialGradient(0,0,0,0,0,w*1.75);c.addColorStop(0,`rgba(0,0,0,${(.32*k).toFixed(3)})`);c.addColorStop(.55,`rgba(0,0,0,${(.14*k).toFixed(3)})`);c.addColorStop(1,'rgba(0,0,0,0)');ctx.fillStyle=c;ctx.fillRect(-w*1.8,-w*1.8,w*3.6,w*3.6);ctx.restore();}
  ctx.save();ctx.scale(1,.34);const s=ctx.createRadialGradient(0,0,0,0,0,w*1.15);s.addColorStop(0,'rgba(0,0,0,.62)');s.addColorStop(.6,'rgba(0,0,0,.34)');s.addColorStop(1,'rgba(0,0,0,0)');ctx.fillStyle=s;ctx.fillRect(-w*1.2,-w*1.2,w*2.4,w*2.4);ctx.restore();
  if(!t.dead){
   const acting=t.actingUntil>clock,aimed=t.aimedUntil>clock,colour=acting?'#ffd76e':aimed?(t.aimedKind==='ally'?'#79f0ae':'#ff545c'):t.side?'#ff7d92':'#63c8ff',pulse=acting||aimed?1+.07*Math.sin(clock*14):1;
   // Only the idle legendary seal replaces its default ring. Keep target and action cues.
   if(!acting&&!aimed&&t.lightLevel&&t.light.legendary&&quality>0){ctx.restore();return;}
   ctx.globalAlpha=acting||aimed?1:.5;ctx.strokeStyle=colour;ctx.lineWidth=acting||aimed?3:1.4;ctx.beginPath();ctx.ellipse(0,0,S*.4*pulse,S*.135*pulse,0,0,TAU);ctx.stroke();
   if(acting||aimed){ctx.globalCompositeOperation='lighter';ctx.globalAlpha=.42;ctx.drawImage(glow(colour),-S*.6,-S*.2,S*1.2,S*.4);}
  }
  ctx.restore();
 }
 function drawStatus(ctx,t,o){
  if(t.dead)return;const S=t.size,cx=o.x,cy=o.y-o.lift-S*.46;
  if(t.shield){
   ctx.save();ctx.globalCompositeOperation='lighter';ctx.globalAlpha=.2+.05*Math.sin(clock*3+t.phase);ctx.strokeStyle='#8fe2ff';ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(cx,cy,S*.43,S*.54,0,0,TAU);ctx.stroke();ctx.globalAlpha*=.55;ctx.fillStyle='#4cbcff';ctx.fill();
   ctx.globalAlpha=.55;ctx.lineWidth=2.5;const at=clock*1.6+t.phase;ctx.beginPath();ctx.ellipse(cx,cy,S*.43,S*.54,0,at,at+.8);ctx.stroke();ctx.restore();
  }
  if(t.surge){ctx.save();ctx.globalCompositeOperation='lighter';ctx.globalAlpha=.4+.12*Math.sin(clock*6);ctx.drawImage(glow('#b06cff'),cx-S*.6,cy-S*.7,S*1.2,S*1.4);ctx.restore();}
  if(t.stunned)for(let i=0;i<3;i++){const k=clock*4+i*TAU/3;ctx.save();ctx.translate(cx+Math.cos(k)*S*.24,o.y-S*.98+Math.sin(k)*S*.06);ctx.globalAlpha=.65+.35*Math.sin(k);ctx.drawImage(glow('#ffe45c'),-S*.09,-S*.09,S*.18,S*.18);ctx.restore();}
  const starR=Math.max(8,S*.085);
  if(t.packed&&t.stars){
   const edge=(t.side?-1:1)*(t.lane==='back'?1:-1);
   drawStars(ctx,t.stars,cx+edge*S*.40,o.y-o.lift-S*.78,Math.min(8,S*.105));
  }else if(t.stars)drawStars(ctx,t.stars,cx,o.y-o.lift-S*1.02,starR);
  if(t.aimedUntil>clock&&t.aimedKind==='foe'&&!reduced){const b=Math.sin(clock*13)*S*.03;ctx.save();if(t.packed)ctx.translate(cx+(t.side?1:-1)*(t.lane==='back'?1:-1)*S*.37,o.y-S*.8+b);else ctx.translate(cx,o.y-S*1.04-(t.stars?starR*2.3:0)+b);ctx.fillStyle='#ff4a54';ctx.strokeStyle='#2a0508';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(-S*.09,-S*.07);ctx.lineTo(S*.09,-S*.07);ctx.lineTo(0,S*.06);ctx.closePath();ctx.stroke();ctx.fill();ctx.restore();}
 }
 // Series stars above the head: still, solid gold with a dark rim, readable on a phone.
 function drawStars(ctx,count,cx,cy,r){
  ctx.save();ctx.lineJoin='round';
  for(let i=0;i<count;i++){
   const x=cx+(i-(count-1)/2)*r*2.15;
   ctx.beginPath();for(let k=0;k<10;k++){const a=-Math.PI/2+k*Math.PI/5,q=k%2?r*.45:r;ctx.lineTo(x+Math.cos(a)*q,cy+Math.sin(a)*q);}ctx.closePath();
   ctx.lineWidth=Math.max(2,r*.32);ctx.strokeStyle='#2a1a02';ctx.stroke();
   const g=ctx.createLinearGradient(x,cy-r,x,cy+r);g.addColorStop(0,'#fff1a6');g.addColorStop(.55,'#ffcc33');g.addColorStop(1,'#e08a00');ctx.fillStyle=g;ctx.fill();
  }
  ctx.restore();
 }
 // One painting, continued by its own mirror image in every direction, so the
 // camera can centre a fighter at the edge without ever finding the border.
 function drawWorld(ctx,w,m){
  const {image}=w;if(!image)return;
  const iw=image.naturalWidth||image.width,ih=image.naturalHeight||image.height,scale=Math.max(Math.min(width/iw,height/ih*1.25),height/ih,Math.min(width,height*1.2)/iw),tw=iw*scale,th=ih*scale;
  const ox=(width-tw)/2,oy=(height-th)/2,left=-m.tx/m.z,top=-m.ty/m.z,right=left+width/m.z,bottom=top+height/m.z;
  for(let i=Math.floor((left-ox)/tw);ox+i*tw<right;i++)for(let j=Math.floor((top-oy)/th);oy+j*th<bottom;j++){
   const fx=i%2!==0,fy=j%2!==0;ctx.save();ctx.translate(ox+i*tw+(fx?tw:0),oy+j*th+(fy?th:0));ctx.scale(fx?-1:1,fy?-1:1);ctx.drawImage(image,0,0,tw+.6,th+.6);ctx.restore();
  }
  // The world falls into shadow away from the fight.
  const field=Math.min(width,height*1.2)*.5;
  if(width>field*2.2){for(const s of [-1,1]){const x0=width/2+s*field,x1=width/2+s*width*.62,q=ctx.createLinearGradient(x0,0,x1,0);q.addColorStop(0,`rgba(${w.shade},0)`);q.addColorStop(1,`rgba(${w.shade},.72)`);ctx.fillStyle=q;const x=s>0?x0:left-2;ctx.fillRect(x,top-2,s>0?right-x0+2:x0-x,bottom-top+4);}}
  if(quality>0){
   ctx.save();ctx.globalCompositeOperation='lighter';
   for(let i=0;i<3;i++){const x=width*(.1+i*.27),b=reduced?.6:.55+.45*Math.sin(clock*(.45+i*.11)+i*2);const q=ctx.createLinearGradient(0,-height*.1,0,height*.95);q.addColorStop(0,`rgba(${w.ray},${.2*b})`);q.addColorStop(1,`rgba(${w.ray},0)`);ctx.fillStyle=q;ctx.beginPath();ctx.moveTo(x,-height*.1);ctx.lineTo(x+width*.05,-height*.1);ctx.lineTo(x+width*.36,height*.95);ctx.lineTo(x+width*.13,height*.95);ctx.fill();}
   if(!reduced){const light=glow(w.mote);for(let i=0;i<14;i++){const px=((i*.618+clock*.006*(1+i%3))%1)*width*1.1-width*.05,py=height*(1.02-((i*.37+clock*(.018+.006*(i%4)))%1)),r=1.6+(i%3);ctx.globalAlpha=.35+.3*Math.sin(clock*1.6+i*1.9);ctx.drawImage(light,px+Math.sin(clock*.7+i)*9-r*2,py-r*2,r*4,r*4);}}
   ctx.restore();
  }
 }
 function drawParticles(ctx,dt){
  for(let i=particles.length-1;i>=0;i--){
   const q=particles[i];q.t+=dt;if(q.t<0)continue;
   if(q.t>=q.life){particles[i]=particles[particles.length-1];particles.pop();continue;}
   const k=Math.exp(-q.drag*dt);q.vx*=k;q.vy=q.vy*k+q.g*dt;q.x+=q.vx*dt;q.y+=q.vy*dt;q.r+=q.vr*dt;
   const p=q.t/q.life,f=1-p;ctx.save();ctx.translate(q.x,q.y);
   if(q.shape==='smoke'){ctx.globalAlpha=.3*f;const r=q.size*(1+p*2.4);ctx.fillStyle=q.color;ctx.beginPath();ctx.arc(0,0,r,0,TAU);ctx.fill();}
   else if(q.shape==='dot'){ctx.globalCompositeOperation='lighter';ctx.globalAlpha=f;ctx.drawImage(glow(q.color),-q.size,-q.size,q.size*2,q.size*2);}
   else if(q.shape==='spark'){ctx.globalCompositeOperation='lighter';ctx.globalAlpha=f;ctx.strokeStyle=q.color;ctx.lineWidth=q.size*.42;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(-q.vx*.045,-q.vy*.045);ctx.stroke();}
   else{
    ctx.globalAlpha=Math.min(1,f*2);ctx.rotate(q.r);ctx.fillStyle=q.color;const s=q.size;
    if(q.shape==='plus'){ctx.rotate(-q.r);ctx.fillRect(-s*.2,-s*.65,s*.4,s*1.3);ctx.fillRect(-s*.65,-s*.2,s*1.3,s*.4);}
    else if(q.shape==='leaf'){ctx.beginPath();ctx.ellipse(0,0,s,s*.42,0,0,TAU);ctx.fill();}
    else if(q.shape==='note'){ctx.rotate(-q.r);ctx.beginPath();ctx.ellipse(-s*.2,s*.5,s*.42,s*.3,-.4,0,TAU);ctx.fill();ctx.fillRect(s*.12,-s*.8,s*.16,s*1.3);ctx.fillRect(s*.12,-s*.8,s*.6,s*.26);}
    else if(q.shape==='feather'){ctx.beginPath();ctx.moveTo(-s,0);ctx.quadraticCurveTo(0,-s*.6,s,0);ctx.quadraticCurveTo(0,s*.35,-s,0);ctx.fill();}
    else{ctx.beginPath();ctx.moveTo(-s*.5,-s*.35);ctx.lineTo(s*.25,-s*.6);ctx.lineTo(s*.6,s*.1);ctx.lineTo(-s*.1,s*.55);ctx.closePath();ctx.fill();ctx.fillStyle='#ffffff55';ctx.fillRect(-s*.3,-s*.4,s*.45,s*.18);}
   }
   ctx.restore();
  }
 }
 function drawEffects(ctx,layer){
  for(const e of effects){if(e.layer!==layer)continue;const p=(clock-e.at)/e.life;if(p<0||p>=1)continue;ctx.save();try{e.draw(ctx,p);}finally{ctx.restore();}}
 }
 function aim(dt){
  const goal=arenaCameraGoal({width,height,finale,reduced}),f=1-Math.exp(-goal.k*dt),q=1-Math.exp(-goal.k*1.4*dt);
  camera.fx+=(goal.x-camera.fx)*f;camera.fy+=(goal.y-camera.fy)*f;camera.fz+=(goal.z-camera.fz)*f;
  camera.x+=(camera.fx-camera.x)*q;camera.y+=(camera.fy-camera.y)*q;camera.z+=(camera.fz-camera.z)*q;
  camera.shake*=Math.exp(-10*dt);if(camera.shake<.1)camera.shake=0;
 }
 function tick(time){
  frame=view.requestAnimationFrame(tick);
  if(!root.isConnected||root.hidden){last=0;return;}
  if(root.clientWidth!==width||root.clientHeight!==height)layout();
  if(!width||!height)return;
  const raw=last?(time-last)/1000:1/60;last=time;const dt=Math.min(.05,raw)*slow;
  // Casts use wall time so contact and picture agree even after a slow frame.
  clock+=slow===1?Math.min(raw,.5):dt;
  // Slow means under 25 frames a second. Phones that hold 30 on purpose
  // (iPhone Low Power Mode) are not struggling and keep their sharpness.
  frames++;if(raw>.04)slowFrames++;if(frames>=90){if(slowFrames>36&&quality>0){quality--;layout();}frames=slowFrames=0;}
  for(const t of actors.values()){
   if(t.dying&&!(t.incoming>clock)){t.dying=false;t.dead=true;t.fall=reduced?9:0;t.cast=null;t.landed=false;}
   if(t.dead){t.fall+=dt;if(!t.landed&&t.fall>.6){t.landed=true;if(!reduced&&t.fall<1){spray({x:t.x,y:t.hy,n:12,color:'#c9b48e',speed:t.size*.7,up:t.size*.25,spread:t.size*.3,life:.7,size:t.size*.09,gravity:0,shape:'smoke'});spray({x:t.x,y:t.y-t.size*.2,n:12,color:t.side?'#ff9aa8':'#9adcff',speed:t.size*.15,up:t.size*.9,spread:t.size*.3,life:1.4,size:t.size*.07,gravity:-30});}}}
   if(t.rise>0)t.rise=Math.max(0,t.rise-dt*1.4);
  }
  for(let i=effects.length-1;i>=0;i--)if(effects[i].run&&effects[i].at<=clock)effects.splice(i,1)[0].run();
  aim(dt);dim+=((finale?.dim??dimTarget)-dim)*(1-Math.exp(-9*dt));
  const s=camera.shake?{x:Math.sin(clock*83)*camera.shake,y:Math.cos(clock*71)*camera.shake*.7}:{x:0,y:0},m=cameraMatrix(camera,{width,height},s),w=world();sun=GROUND_DETAIL[w.theme]?.light||null;
  const poses=separate([...actors.values()].map(t=>[t,pose(t)]),dt).sort((p,q)=>p[0].y-q[0].y||(p[0].cast?1:-1));
  const illuminate=allowHeroLight();
  for(const [actor] of poses)actor.lightLevel=heroLightLevel(actor,illuminate);
  const raised=t=>!t.dead&&(!!t.cast||(t.spotUntil>clock))||finale?.who===t;
  for(const ctx of [g,a]){ctx.setTransform(1,0,0,1,0,0);if(ctx===a)ctx.clearRect(0,0,air.width,air.height);ctx.setTransform(dpr*m.z,0,0,dpr*m.z,dpr*m.tx,dpr*m.ty);ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';}
  drawWorld(g,w,m);drawEffects(g,'ground');
  for(const [t,o] of poses)drawFooting(g,t,o);
  for(const [t,o] of poses)if(!raised(t)){drawActor(g,t,o);drawStatus(g,t,o);}
  if(dim>.01){g.save();g.setTransform(1,0,0,1,0,0);g.globalAlpha=dim;g.fillStyle='#05070f';g.fillRect(0,0,ground.width,ground.height);g.restore();for(const [t,o] of poses)if(raised(t))drawFooting(g,t,o);}
  drawEffects(a,'behind');
  for(const [t,o] of poses)if(raised(t)){drawActor(a,t,o);drawStatus(a,t,o);}
  drawEffects(a,'air');drawParticles(a,dt);drawEffects(a,'text');
  if(focus&&focus.until>clock&&!finale&&!focus.actor.dead){
   const size=width<480?11:13,short=t=>String(t.name||'').slice(0,width<480?16:24);
   const caption=short(focus.actor)+' → '+short(focus.target);
   a.save();a.setTransform(dpr,0,0,dpr,0,0);a.font='700 '+size+'px system-ui,sans-serif';a.textAlign='center';a.textBaseline='middle';
   const w=Math.min(width-12,a.measureText(caption).width+26),h=26;
   a.fillStyle='#101928e8';a.fillRect((width-w)/2,6,w,h);a.strokeStyle=focus.friendly?'#79f0ae':'#efc982';a.lineWidth=1.2;a.strokeRect((width-w)/2,6,w,h);
   a.fillStyle='#fff4df';a.fillText(caption,width/2,19,w-12);a.restore();
  }
  for(let i=effects.length-1;i>=0;i--)if(!effects[i].run&&clock-effects[i].at>=effects[i].life)effects.splice(i,1);
  for(const side of root.querySelectorAll('.arena-side')){
   side.style.transformOrigin=(-side.offsetLeft)+'px '+(-side.offsetTop)+'px';
   side.style.transform=`matrix(${m.z.toFixed(4)},0,0,${m.z.toFixed(4)},${m.tx.toFixed(2)},${m.ty.toFixed(2)})`;
   side.style.opacity=dim>.01?String(1-dim*.62):'';
  }
 }
 function clear(){
  focus=null;painted.length=0;
  for(const id of timers)clearTimer(id);timers.clear();casts.clear();effects.length=0;particles.length=0;dimTarget=0;
  for(const t of actors.values()){t.cast=null;t.hit=null;t.actingUntil=t.aimedUntil=t.spotUntil=t.incoming=0;}
 }
 // After the committed result only: slow the picture around the last fallen hero.
 function playFinale({card,winner}){
  const who=byCard.get(card);if(!active)return false;
  const contactFx=effects.splice(0).filter(x=>x.layer!=='text');clear();effects.push(...contactFx);
  reduced=!!view.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if(who){who.dying=false;who.dead=true;who.fall=0;who.landed=false;finale={who,dim:.4};slow=reduced?1:.3;
   spray({x:who.x,y:who.y-who.size*.45,n:46,color:'#ffb347',speed:who.size*4.6,life:1,size:who.size*.09,gravity:who.size*2,shape:'spark'});
   api.effect(.5,'air',(c,p)=>{const r=who.size*(.3+1.5*ease(p));c.globalCompositeOperation='lighter';c.globalAlpha=(1-p)*.95;c.drawImage(glow('#ffc56b'),who.x-r,who.y-who.size*.45-r,r*2,r*2);c.globalAlpha=1-p;c.strokeStyle='#ffe6b0';c.lineWidth=5*(1-p)+1;c.beginPath();c.arc(who.x,who.y-who.size*.45,r*.8,0,TAU);c.stroke();});
   later(()=>{slow=1;finale=null;cheering=winner;},1950);
  }else cheering=winner;
  return true;
 }
 function reset(){clear();slow=1;finale=null;cheering=null;dim=0;for(const actor of actors.values())actor.card.style.translate='';actors.clear();}
 doc.addEventListener('visibilitychange',()=>{if(doc.hidden)stop();else start();});
 return {sync,cast,commander,preloadCommanders,clear,reset,finale:playFinale,note:(card,text)=>{const t=byCard.get(card);if(t)number(t,text,{kind:'note'});},
  get active(){return active;},get busy(){return !!finale;},inspect:()=>({camera:{...camera},quality,effects:effects.length,particles:particles.length,actors:[...actors.values()].map(t=>({id:t.id,side:t.side,x:t.x,y:t.y,dead:t.dead,stars:t.stars||0})),labels:painted.map(x=>({...x}))}),destroy(){clear();deactivate();}};
}
