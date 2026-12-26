// The commander as a real fighter on the arena stage. He leaps in only for an
// ultimate, a little larger than the heroes, performs the order with painted
// attack frames, shows whom it affects and leaves. Presentation only.
export const COMMANDER_ACT=.98; // seconds until the order takes effect
export const COMMANDER_SCALE=1.42;
const TAU=Math.PI*2,clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v)),ease=t=>{t=clamp(t);return t*t*(3-2*t);},lerp=(a,b,t)=>a+(b-a)*t;
// frames: [start second, sheet cell]. points: weapon tip per cell, as a share of the cell.
export const COMMANDERS=Object.freeze({
 // Raises the sword, then points it straight at the chosen enemy.
 attack:{src:'/images/commander-field/attack.webp',color:'#ff5a3c',frames:[[0,0],[.46,3],[COMMANDER_ACT-.08,2]],points:{0:[.8,.6],3:[.64,.06],2:[.97,.34]}},
 // Lifts the hammer and drives it into the ground in front of the team.
 defense:{src:'/images/commander-field/defense.webp',color:'#ffd36b',frames:[[0,0],[.46,3],[COMMANDER_ACT-.13,4],[COMMANDER_ACT-.05,5]],points:{0:[.4,.6],3:[.3,.09],4:[.72,.18],5:[.88,.78]}},
 magic:{src:'/images/commander-field/magic.webp',color:'#6ea8ff',frames:[[0,0],[.42,1],[.6,3],[COMMANDER_ACT-.12,5]],points:{0:[.72,.12],1:[.74,.12],3:[.7,.07],5:[.85,.07]}},
 support:{src:'/images/commander-field/support.webp',color:'#86f59a',frames:[[0,0],[.42,1],[.6,3],[COMMANDER_ACT-.12,5]],points:{0:[.71,.12],1:[.71,.12],3:[.71,.07],5:[.87,.07]}}
});
export function commanderFrame(kind,time){
 const {frames}=COMMANDERS[kind];let i=0;while(i+1<frames.length&&time>=frames[i+1][0])i++;
 return {cell:frames[i][1],from:i?frames[i-1][1]:frames[i][1],blend:i?ease((time-frames[i][0])/.09):1};
}
// Where he lands: next to the hero the order is about, never on top of him.
export function commanderSpot({kind,side,target,team,width,height,size}){
 const S=size*COMMANDER_SCALE,inward=side?-1:1;let x,y,face=inward;
 if(kind==='attack'&&target){x=target.x-inward*(S*.47+target.size*.42);y=target.y+S*.1;}
 else if(kind==='defense'){const front=team.length?team.reduce((n,t)=>n+t.x,0)/team.length:width/2;x=front+inward*size*.62;y=(team.length?team.reduce((n,t)=>n+t.y,0)/team.length:height/2)+S*.2;}
 else if(target){face=-inward;x=target.x+inward*size*1.02;y=target.y+S*.06;}
 else{x=width/2-inward*size;y=height*.6;}
 x=clamp(x,S*.42,width-S*.42);y=clamp(y,S*1.02,height-S*.06);
 // The defender stands between his team and the enemy, looking at the enemy.
 if(target&&kind!=='defense')face=target.x>=x?1:-1;
 return {x,y,face,size:S};
}
export function playCommander({stage,sheet,kind,side,target=null,team=[],foes=[],size,seconds,reduced=false}){
 const {color,points}=COMMANDERS[kind],spot=commanderSpot({kind,side,target,team,width:stage.width,height:stage.height,size});
 const S=spot.size,{x,y,face}=spot,land=reduced?0:.34,leave=seconds-.36,glow=stage.glow(color);
 const pose=t=>{
  const o={x,y,lift:0,sx:1,sy:1,rot:0,alpha:1,...commanderFrame(kind,t)};
  if(reduced){o.alpha=Math.min(ease(t/.2),1-ease((t-leave)/.3));return o;}
  if(t<land){const p=t/land;o.x=lerp(x-face*S*.55,x,p);o.lift=(1-p*p)*S*1.75;o.alpha=ease(p*2.5);o.sy=1.07;o.rot=-face*.13*(1-p);}
  else{
   const settle=Math.exp(-(t-land)*9)*Math.cos((t-land)*20);o.sy=1-.13*settle;o.sx=1+.1*settle;
   const breath=Math.sin(t*4.2);o.sy+=.012*breath;
   const wind=ease((t-.46)/.3)*(1-ease((t-COMMANDER_ACT+.12)/.1)),hit=Math.exp(-Math.max(0,t-COMMANDER_ACT)*7)*(t>=COMMANDER_ACT?1:0);
   o.rot=face*(-.05*wind+.045*hit);o.x+=face*S*(-.05*wind+.07*hit);o.sy*=1+.03*wind-.05*hit;
   if(t>leave){const p=clamp((t-leave)/.36);o.lift=p*p*S*1.7;o.alpha=1-ease((p-.35)/.65);o.sy*=1+.12*p;}
  }
  return o;
 };
 const point=(t,o=pose(t))=>{const [px,py]=points[o.cell];return {x:o.x+face*(px-.5)*S*o.sx,y:o.y-o.lift-S*(.965-py)*o.sy};};
 // Footing and landing light sit on the ground below every hero.
 stage.effect(seconds,'ground',(c,p)=>{
  const o=pose(p*seconds),near=clamp(1-o.lift/(S*1.4));c.translate(x,y);c.globalAlpha=o.alpha*near;
  c.save();c.scale(1,.32);const q=c.createRadialGradient(0,0,0,0,0,S*.45);q.addColorStop(0,'rgba(0,0,0,.6)');q.addColorStop(1,'rgba(0,0,0,0)');c.fillStyle=q;c.fillRect(-S*.5,-S*.5,S,S);c.restore();
  c.globalCompositeOperation='lighter';c.globalAlpha=.5*o.alpha*near;c.drawImage(glow,-S*.75,-S*.25,S*1.5,S*.5);
  c.globalAlpha=.9*o.alpha*near;c.strokeStyle=color;c.lineWidth=2.5;c.beginPath();c.ellipse(0,0,S*.42,S*.135,0,0,TAU);c.stroke();
 });
 const put=(c,cell,source=sheet.sheet,dx=0,dy=0)=>c.drawImage(source,(cell%3)*sheet.cw,Math.floor(cell/3)*sheet.ch,sheet.cw,sheet.ch,-S/2+dx,-S*.965+dy,S,S);
 // A thin line of his own colour keeps him apart from heroes in similar armour.
 const outline=(c,cell)=>{if(!sheet.outline)return;const w=Math.max(1.6,S*.014);for(const [dx,dy] of [[w,0],[-w,0],[0,w],[0,-w]])put(c,cell,sheet.outline,dx,dy);};
 stage.effect(seconds,'air',(c,p)=>{
  const t=p*seconds,o=pose(t);
  c.save();c.globalCompositeOperation='lighter';c.globalAlpha=.3*o.alpha;c.drawImage(glow,o.x-S*.72,o.y-o.lift-S*1.12,S*1.44,S*1.3);c.restore();
  // Speed echoes while he drops in and leaps away.
  if(!reduced&&(t<land||t>leave))for(let i=1;i<4;i++){const q=pose(clamp(t-i*.035,0,seconds));c.save();c.globalAlpha=.16*o.alpha*(4-i)/2;c.translate(q.x,q.y-q.lift);c.scale(face,1);put(c,q.cell);c.restore();}
  c.save();c.translate(o.x,o.y-o.lift);c.rotate(o.rot);c.scale(face*o.sx,o.sy);
  // The new frame fades in over the solid old one, so the body never turns transparent.
  c.globalAlpha=o.alpha*.9;outline(c,o.cell);c.globalAlpha=o.alpha;if(o.blend<1){put(c,o.from);c.globalAlpha=o.alpha*o.blend;}put(c,o.cell);c.restore();
  // Power gathers at the weapon tip until the order is given.
  if(t>.5&&t<COMMANDER_ACT+.25){const w=point(t,o),g=ease((t-.5)/.4)*(1-ease((t-COMMANDER_ACT)/.25)),r=S*(.07+.13*g)*(1+.12*Math.sin(t*40));c.save();c.globalCompositeOperation='lighter';c.globalAlpha=g;c.drawImage(glow,w.x-r,w.y-r,r*2,r*2);c.restore();}
 });
 if(!reduced){
  stage.at(land,()=>{stage.shake(4);stage.spray({x,y,n:26,color:'#cdb890',speed:S*.95,up:S*.2,spread:S*.25,life:.6,size:S*.085,gravity:0,shape:'smoke'});stage.spray({x,y:y-S*.05,n:20,color,speed:S*1.6,up:S*.7,life:.6,size:S*.05,gravity:S*2.6,shape:'spark'});});
  stage.effect(.45,'ground',(c,p)=>{c.globalAlpha=1-p;c.strokeStyle=color;c.lineWidth=5*(1-p)+1;c.beginPath();c.ellipse(x,y,S*(.25+.8*ease(p)),S*(.08+.26*ease(p)),0,0,TAU);c.stroke();},land);
  stage.at(.56,()=>{const w=point(.56);stage.spray({x:w.x,y:w.y,n:14,color,speed:S*.35,life:.55,size:S*.05,gravity:0});});
 }
 const act=COMMANDER_ACT;
 const mark=(t,colour,delay)=>stage.effect(seconds-delay,'air',(c,p)=>{
  const s=p*(seconds-delay),pop=lerp(2.1,1,ease(s/.2)),fade=1-ease((s-(seconds-delay-.3))/.3),R=t.size*.43*pop;
  c.globalAlpha=ease(s/.1)*fade;c.translate(t.x,t.y-t.size*.46);c.strokeStyle=colour;c.lineWidth=3;c.save();c.rotate(s*1.6);
  for(let i=0;i<4;i++){c.beginPath();c.arc(0,0,R,i*TAU/4+.2,i*TAU/4+1.2);c.stroke();}c.restore();
  for(let i=0;i<4;i++){c.save();c.rotate(i*TAU/4);c.beginPath();c.moveTo(R*.8,0);c.lineTo(R*1.18,-R*.1);c.lineTo(R*1.18,R*.1);c.closePath();c.fillStyle=colour;c.fill();c.restore();}
 },delay);
 const beam=(t,until,wide)=>stage.effect(until,'air',(c,p)=>{
  const s=act+p*until,w=point(s),end={x:t.x,y:t.y-t.size*.46},grow=ease(p*until/.12),fade=1-ease((p-.7)/.3),ex=lerp(w.x,end.x,grow),ey=lerp(w.y,end.y,grow);
  c.globalCompositeOperation='lighter';c.lineCap='round';
  for(const [k,style,alpha] of [[1,color,.35],[.5,color,.8],[.2,'#fff',1]]){c.globalAlpha=alpha*fade;c.strokeStyle=style;c.lineWidth=wide*k*(1+.15*Math.sin(s*46));c.beginPath();c.moveTo(w.x,w.y);
   if(kind==='attack')c.lineTo(ex,ey);else c.quadraticCurveTo((w.x+ex)/2,Math.min(w.y,ey)-S*.16,ex,ey);c.stroke();}
 },act);
 const rise=(t,colour,delay,shape='dot')=>{if(!reduced)stage.at(delay,()=>stage.spray({x:t.x,y:t.y-t.size*.1,n:16,color:colour,speed:t.size*.25,up:t.size*.95,spread:t.size*.35,life:.8,size:t.size*.065,gravity:-t.size*.2,shape}));};
 if(kind==='attack'){
  if(target){beam(target,.8,S*.07);mark(target,'#ff4a38',act+.08);if(!reduced)stage.at(act+.06,()=>{stage.shake(4);stage.spray({x:target.x,y:target.y-target.size*.46,n:22,color:'#ffb08a',speed:target.size*2.2,life:.4,size:target.size*.06,gravity:0,shape:'spark'});});}
  // His own fighters answer the order: each gains strength for one attack.
  team.forEach((t,i)=>{const at=act+.2+i*.05;rise(t,'#ff7a4d',at);stage.effect(.6,'behind',(c,p)=>{c.globalCompositeOperation='lighter';c.globalAlpha=Math.sin(p*Math.PI)*.5;c.drawImage(glow,t.x-t.size*.6,t.y-t.size*1.1,t.size*1.2,t.size*1.3);},at);});
 }else if(kind==='defense'){
  if(!reduced)stage.at(act,()=>{const w=point(act+.02);stage.shake(7);stage.spray({x:w.x,y:y,n:26,color:'#b9a37c',speed:S*1.1,up:S*.8,life:.7,size:S*.06,gravity:S*3,shape:'rock'});stage.spray({x:w.x,y,n:22,color,speed:S*2,up:S*.6,life:.5,size:S*.05,gravity:S*2,shape:'spark'});});
  for(let i=0;i<2;i++)stage.effect(.6,'ground',(c,p)=>{c.globalAlpha=1-p;c.strokeStyle=color;c.lineWidth=7*(1-p)+1;const r=S*(.2+2.2*ease(p));c.beginPath();c.ellipse(x+face*S*.36,y,r,r*.36,0,0,TAU);c.stroke();},act+i*.12);
  // A golden wall of light stands around every living ally; the chosen one gets a double wall.
  team.forEach((t,i)=>{const chosen=t===target,at=act+.12+i*.05;stage.effect(seconds-at,'air',(c,p)=>{
   const s=p*(seconds-at),up=ease(s/.22),fade=1-ease((p-.72)/.28),r=t.size*(chosen?.5:.42);c.translate(t.x,t.y-t.size*.46);
   for(let k=0;k<(chosen?2:1);k++){const R=r*(1+k*.13);c.globalAlpha=.95*fade;c.strokeStyle=chosen?'#fff0b8':color;c.lineWidth=chosen?3.5:2.5;c.beginPath();c.ellipse(0,0,R*up,R*1.18*up,0,0,TAU);c.stroke();}
   c.globalCompositeOperation='lighter';c.globalAlpha=(chosen?.34:.2)*fade;c.fillStyle=color;c.fill();
   // A shield emblem drops onto the hero.
   const k=t.size*(chosen?.15:.11)*lerp(2.2,1,up);c.translate(0,-t.size*.6);c.globalCompositeOperation='source-over';c.globalAlpha=fade*up;c.fillStyle='#ffe08a';c.strokeStyle='#8a5a12';c.lineWidth=2;c.beginPath();c.moveTo(-k*.8,-k);c.quadraticCurveTo(0,-k*.72,k*.8,-k);c.quadraticCurveTo(k*.85,k*.35,0,k*1.1);c.quadraticCurveTo(-k*.85,k*.35,-k*.8,-k);c.fill();c.stroke();
  },at);rise(t,color,at);});
 }else if(target){
  beam(target,.85,S*(kind==='magic'?.085:.07));
  stage.effect(seconds-act-.12,'air',(c,p)=>{
   const s=p*(seconds-act-.12),fade=1-ease((p-.7)/.3),cx=target.x,cy=target.y-target.size*.46;c.globalCompositeOperation='lighter';
   if(kind==='support'){const w=target.size*.5*ease(s/.18),q=c.createLinearGradient(cx-w,0,cx+w,0);q.addColorStop(0,'rgba(134,245,154,0)');q.addColorStop(.5,'rgba(225,255,228,.85)');q.addColorStop(1,'rgba(134,245,154,0)');c.globalAlpha=fade*.8;c.fillStyle=q;c.fillRect(cx-w,target.y-target.size*2.1,w*2,target.size*2.12);}
   c.globalAlpha=.6*fade;c.drawImage(glow,cx-target.size*.8,cy-target.size*.85,target.size*1.6,target.size*1.7);
   c.strokeStyle=color;c.lineWidth=2.5;for(let i=0;i<3;i++){c.globalAlpha=fade*.9;const lift=((s*.9+i/3)%1);c.globalAlpha*=1-lift;c.beginPath();c.ellipse(cx,target.y-lift*target.size*1.05,target.size*.46,target.size*.15,0,0,TAU);c.stroke();}
  },act+.12);
  rise(target,color,act+.14,kind==='support'?'plus':'dot');rise(target,'#ffffff',act+.3,kind==='support'?'plus':'dot');
 }
 return spot;
}
