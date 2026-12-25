// Presentation only: a short physical reaction at the committed contact moment.
// Individual translate/rotate properties leave the mirrored body transform alone.
export function impactVector(actor,target){
 const a=actor?.getBoundingClientRect?.(),t=target?.getBoundingClientRect?.();
 if(!a||!t)return {x:0,y:0};
 const dx=(t.left+t.width/2)-(a.left+a.width/2),dy=(t.top+t.height/2)-(a.top+a.height/2),length=Math.hypot(dx,dy);
 return length?{x:dx/length,y:dy/length}:{x:0,y:0};
}
export function arenaImpactReaction({actor,target,effects,arena,strong=false,splash=false}){
 const body=target?.querySelector?.('.arena-silhouette-body')||target?.querySelector?.('.arena-portrait');
 if(!body||!effects)return;
 const flash='brightness(2.3) saturate(.55)';
 if(target.classList.contains('dead')){
  // The fall owns the pose of a defeated hero.
  effects.animate(body,[{filter:flash},{}],{duration:260,easing:'ease-out'});
 }else{
  const v=impactVector(actor,target),power=splash?5:strong?15:9,lean=(v.x<0?-1:1)*(strong?13:8);
  const at=(k,r)=>({translate:`${(v.x*power*k).toFixed(1)}px ${(v.y*power*k*.6).toFixed(1)}px`,rotate:`${(lean*r).toFixed(1)}deg`});
  effects.animate(body,[{...at(.35,.3),filter:flash},{...at(1,1),offset:.22},{...at(-.18,-.2),offset:.68},{translate:'0px 0px',rotate:'0deg'}],{duration:strong?460:360,easing:'ease-out'});
 }
 const portrait=target.querySelector('.arena-portrait');
 if(portrait&&!splash){
  const dust=target.ownerDocument.createElement('span');dust.className='arena-dust-puff'+(strong?' is-strong':'');dust.setAttribute('aria-hidden','true');
  effects.node(dust,portrait,620);
 }
 if(strong&&!splash)effects.animate(arena,[{translate:'0 0'},{translate:'-4px 2px'},{translate:'3px -2px'},{translate:'-2px 1px'},{translate:'0 0'}],{duration:240,easing:'linear'});
}

const SVG='http://www.w3.org/2000/svg';
const MARKS={
 blade:'<path class="edge" d="M12 82Q42 60 88 14Q58 66 12 82Z"/><path class="core" d="M20 76Q46 58 82 20"/>',
 dagger:'<path class="edge" d="M20 78Q46 54 76 16Q56 58 20 78Z"/><path class="edge" d="M24 18Q52 42 82 76Q46 58 24 18Z"/>',
 hammer:'<path class="crack" d="M50 74L36 70L26 77L10 73M50 74L62 68L74 75L92 70M50 74L44 84L30 90M50 74L58 85L72 91M50 74L52 92M36 70L30 64M74 75L80 82"/><ellipse class="wave" cx="50" cy="76" rx="40" ry="14"/>',
 magic:'<circle class="wave" cx="50" cy="50" r="32"/><path class="edge" d="M50 8L56 38L50 48L44 38ZM50 92L56 62L50 52L44 62ZM8 50L38 44L48 50L38 56ZM92 50L62 44L52 50L62 56Z"/>',
 lightning:'<path class="edge" d="M58 2L34 48L50 46L36 98L72 38L54 42Z"/><circle class="wave" cx="50" cy="74" r="26"/>',
 light:'<circle class="wave" cx="50" cy="50" r="30"/><path class="core" d="M50 14V34M50 66V86M14 50H34M66 50H86M25 25L38 38M62 62L75 75M75 25L62 38M38 62L25 75"/>',
 arrow:'<path class="shaft" d="M-6 50H56"/><path class="feather" d="M-10 50L-18 40H-4L4 50L-4 60H-18Z"/><circle class="wave" cx="58" cy="50" r="18"/>'
};
export const ARENA_MARK_IDS=Object.freeze(Object.keys(MARKS));
// A weapon-specific trace on the struck hero. Markup is a constant lookup only.
export function arenaImpactMark({actor,target,effects,signature,strong=false}){
 const portrait=target?.querySelector?.('.arena-portrait'),markup=MARKS[signature];
 if(!portrait||!markup||!effects)return;
 const svg=target.ownerDocument.createElementNS(SVG,'svg'),v=impactVector(actor,target);
 svg.setAttribute('viewBox','0 0 100 100');svg.setAttribute('aria-hidden','true');
 svg.setAttribute('class','arena-mark mark-'+signature+(strong?' is-strong':''));svg.innerHTML=markup;
 svg.style.setProperty('--mark-turn',signature==='arrow'?Math.atan2(v.y,v.x)+'rad':'0rad');svg.style.setProperty('--mark-flip',v.x<0&&signature!=='arrow'?'-1':'1');
 effects.node(svg,portrait,signature==='hammer'?1500:signature==='arrow'?1000:560);
}
// Dim the field, lift both fighters above it and name the committed special.
export function arenaSpecialMoment({arena,actor,target,effects,side=0,heroName='',skillName='',ms=840}){
 if(!arena||!actor||!effects||!(ms>0))return;
 const doc=arena.ownerDocument,dim=doc.createElement('span'),banner=doc.createElement('span');
 dim.className='arena-special-dim';dim.setAttribute('aria-hidden','true');dim.style.setProperty('--special-ms',(ms+420)+'ms');effects.node(dim,arena,ms+440);
 banner.className='arena-special-banner '+(side?'is-red':'is-blue');banner.setAttribute('aria-hidden','true');banner.style.setProperty('--special-ms',(ms+420)+'ms');
 const who=doc.createElement('small'),what=doc.createElement('strong');who.textContent=heroName;what.textContent=skillName;banner.append(who,what);effects.node(banner,arena,ms+440);
 effects.mark(actor,['arena-spotlight'],ms+400);if(target&&target!==actor)effects.mark(target,['arena-spotlight'],ms+400);
}
export function arenaTurnMarkers({actor,target,effects,friendly=false,ms=600}){
 if(!effects||!actor)return;
 effects.mark(actor,['arena-acting'],ms+260);
 if(target&&target!==actor)effects.mark(target,[friendly?'arena-supported':'arena-targeted'],ms+60);
}
// Clip in the scaled element's own coordinates so a zoom never covers the HUD.
export function finaleFrames({width,height,x,y,zoom=1.5}){
 const at=scale=>{
  const inset=[y-y/scale,(width-x)-(width-x)/scale,(height-y)-(height-y)/scale,x-x/scale].map(n=>Math.max(0,n).toFixed(1)+'px').join(' ');
  return {scale:String(scale),clipPath:`inset(${inset} round ${(18/scale).toFixed(1)}px)`};
 };
 const frames=[];
 for(let i=0;i<=6;i++)frames.push({...at(1+(zoom-1)*Math.sin(i/6*Math.PI/2)),offset:i/6*.22});
 frames.push({...at(zoom),offset:.56});
 for(let i=1;i<=6;i++)frames.push({...at(zoom-(zoom-1)*(1-Math.cos(i/6*Math.PI))/2),offset:.56+i/6*.44});
 return frames;
}
// Runs only after the server result is final, inside the existing 2.4 s pause
// before the podium. Slow motion therefore cannot move two clients apart.
export function createArenaFinale({arena,setTimer=setTimeout,clearTimer=clearTimeout}){
 let timers=[],running=[],nodes=[],active=false;
 function clear(){
  timers.forEach(clearTimer);timers=[];running.forEach(a=>a.cancel());running=[];nodes.forEach(n=>n.remove());nodes=[];active=false;
  arena.style.transformOrigin='';arena.classList.remove('arena-finale','arena-win-blue','arena-win-red');
 }
 function play({fallen,winner,label='',onVictory=()=>{}}){
  if(active||!arena?.isConnected)return false;
  clear();active=true;
  const box=arena.getBoundingClientRect(),hero=fallen?.isConnected?fallen.getBoundingClientRect():null;
  if(!box.width||!box.height){active=false;return false;}
  if(hero){
   const x=hero.left+hero.width/2-box.left,y=hero.top+hero.height*.4-box.top;
   arena.style.transformOrigin=x+'px '+y+'px';arena.classList.add('arena-finale');
   const zoom=arena.animate?.(finaleFrames({width:box.width,height:box.height,x,y}),{duration:1500,easing:'linear'});if(zoom)running.push(zoom);
   const body=fallen.querySelector('.arena-silhouette-body');
   for(const animation of body?.getAnimations?.()||[]){if(animation.animationName?.startsWith('arenaFall')){animation.currentTime=0;animation.playbackRate=.5;}}
   if(label){const text=arena.ownerDocument.createElement('span');text.className='arena-finale-label';text.setAttribute('aria-hidden','true');text.textContent=label;arena.parentElement.append(text);text.style.top=(arena.offsetTop+box.height*.08)+'px';nodes.push(text);}
  }
  timers.push(setTimer(()=>{
   if(winner===0||winner===1){arena.classList.add(winner?'arena-win-red':'arena-win-blue');onVictory();}
  },hero?1250:100));
  return true;
 }
 return {play,clear};
}
// Decorative layers use only the arena's existing artwork.
export function mountArenaAmbience(arena){
 if(!arena||arena.querySelector(':scope>.arena-ambience'))return;
 const layer=arena.ownerDocument.createElement('div');layer.className='arena-ambience';layer.setAttribute('aria-hidden','true');
 for(const name of ['left','right','top','bottom']){const side=arena.ownerDocument.createElement('i');side.className='arena-mirror mirror-'+name;layer.append(side);}
 for(let i=0;i<3;i++){const ray=arena.ownerDocument.createElement('i');ray.className='arena-ray';ray.style.setProperty('--ray',String(i));layer.append(ray);}
 arena.prepend(layer);
}
