// Every hero's special is staged here. A spec picks a scene and its palette;
// scenes only draw. Names, targets, damage and timing come from the server.
const TAU=Math.PI*2,clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v)),ease=t=>{t=clamp(t);return t*t*(3-2*t);},lerp=(a,b,t)=>a+(b-a)*t;
const e='original:expansion-';
export const ABILITY_SPECS=Object.freeze({
 'original:01':['bastion','#ff9450','stone'],'original:02':['bastion','#8cc4ff','steel'],'original:03':['quake','#ff8a3c','lava'],
 'original:04':['bastion','#9fe4ff','ice'],'original:05':['shadow','#c07bff'],'original:06':['bastion','#ffdf83','holy'],
 'original:07':['fire','#ff7a2e'],'original:08':['volley','#b6f28c'],'original:09':['souls','#67e9cb'],
 'original:10':['bastion','#ffb35c','turret'],'original:11':['bastion','#8fd8ff','ice'],'original:12':['blood','#ff4c66'],
 'original:13':['volley','#8fe0ff'],'original:14':['storm','#8fd4ff'],'original:15':['bastion','#8fe8ff','dragon'],
 [e+'01']:['storm','#ffe36e'],[e+'02']:['sand','#f0c070'],[e+'03']:['cleave','#ffce8a'],[e+'04']:['blood','#ff5a4e'],
 [e+'05']:['grace','#ffcf70','lantern'],[e+'06']:['bastion','#ffd98a','bell'],[e+'07']:['grace','#ffd0a0','dawn'],
 [e+'08']:['moon','#b9a6ff'],[e+'10']:['bastion','#9a8cc0','steel'],[e+'11']:['grace','#8ff0e0','soul'],
 [e+'12']:['ravens','#a58cff'],[e+'13']:['starfall','#a88cff'],[e+'14']:['mist','#c6d6e8'],[e+'15']:['grace','#8fe07a','roots'],
 [e+'16']:['sunbeam','#ffd257'],[e+'17']:['grace','#fff0b0','wings'],[e+'18']:['ice','#a6ecff'],[e+'19']:['shadow','#8f9cff'],
 [e+'20']:['vines','#9be25a'],[e+'21']:['grace','#a8f0ff','crystal'],[e+'22']:['cleave','#cfe0ff'],[e+'23']:['storm','#a6f0e6'],
 [e+'24']:['grace','#ffdc6a','song'],[e+'25']:['bastion','#9fd06a','roots'],[e+'26']:['shadow','#e07bff'],[e+'27']:['quake','#d9b48a','stone'],
 [e+'28']:['ice','#c2f0ff'],[e+'29']:['storm','#7fc4ff'],[e+'30']:['shadow','#b45cff'],[e+'31']:['bastion','#ff9a7a','banner'],
 [e+'32']:['fire','#ff9a5a'],[e+'33']:['blood','#ff3355'],[e+'34']:['grace','#cbd4ff','moon'],[e+'35']:['starfall','#ffd98f'],[e+'36']:['crystals','#8fdcff']
});
export function abilitySpec(profile={},signature='blade'){
 const known=ABILITY_SPECS[profile.id];
 if(known)return {scene:known[0],color:known[1],motif:known[2]||''};
 return {scene:{heal:'grace',shield:'bastion',magic:'starfall',lightning:'storm',arrow:'volley',hammer:'quake'}[signature]||'cleave',color:profile.color||'#ffd08a',motif:''};
}

/* ---------- drawing vocabulary ---------- */
const add=c=>{c.globalCompositeOperation='lighter';};
function flash(S,x,y,r,color,life=.35,delay=0){S.effect(life,'air',(c,p)=>{add(c);c.globalAlpha=(1-p)*.55;const k=r*(.4+.55*ease(p));c.drawImage(S.glow(color),x-k,y-k,k*2,k*2);},delay);}
function wave(S,x,y,r,color,life=.55,delay=0,flat=true){S.effect(life,flat?'ground':'air',(c,p)=>{add(c);c.globalAlpha=1-p;c.strokeStyle=color;c.lineWidth=lerp(r*.12,1,p);c.beginPath();c.ellipse(x,y,r*ease(p),r*ease(p)*(flat?.34:1),0,0,TAU);c.stroke();},delay);}
function pillar(S,x,y,w,color,life=.7,delay=0){S.effect(life,'air',(c,p)=>{add(c);const k=Math.sin(Math.min(1,p*1.15)*Math.PI),h=S.height*1.6,q=c.createLinearGradient(x-w,0,x+w,0);c.globalAlpha=Math.max(0,k)*.5;q.addColorStop(0,'rgba(0,0,0,0)');q.addColorStop(.3,color);q.addColorStop(.5,'#fff');q.addColorStop(.7,color);q.addColorStop(1,'rgba(0,0,0,0)');c.fillStyle=q;c.translate(x,0);c.scale(.35+.65*k,1);c.translate(-x,0);c.fillRect(x-w,y-h,w*2,h);c.drawImage(S.glow(color),x-w*2,y-w*.7,w*4,w*1.4);},delay);}
function jag(x0,y0,x1,y1,rough,n=9){const pts=[[x0,y0]];const L=Math.hypot(x1-x0,y1-y0)||1,nx=-(y1-y0)/L,ny=(x1-x0)/L;for(let i=1;i<n;i++){const k=i/n,o=(Math.random()-.5)*rough*Math.sin(Math.PI*k)*2;pts.push([lerp(x0,x1,k)+nx*o,lerp(y0,y1,k)+ny*o]);}pts.push([x1,y1]);return pts;}
const trace=(c,pts)=>{c.beginPath();pts.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));};
function bolt(S,x0,y0,x1,y1,color,size,delay=0){
 // A strike and one softer after-image; never a rapid strobe.
 const main=jag(x0,y0,x1,y1,size*.5,11),twigs=[3,5,7].map(i=>jag(main[i][0],main[i][1],main[i][0]+(Math.random()-.5)*size*1.6,main[i][1]+size*(.3+Math.random()*.5),size*.2,5));
 S.effect(.42,'air',(c,p)=>{add(c);c.lineJoin='round';c.lineCap='round';const f=p<.1?p/.1:1-(p-.1)/.9;for(const [w,s,al] of [[size*.2,color,.32],[size*.075,color,.95],[size*.03,'#fff',1]]){c.globalAlpha=f*al;c.strokeStyle=s;c.lineWidth=w;trace(c,main);c.stroke();c.lineWidth=w*.5;for(const t of twigs){trace(c,t);c.stroke();}}},delay);
 flash(S,x1,y1,size*.9,color,.4,delay);
}
function crescent(S,x,y,r,angle,color,delay=0,life=.36,layer='air'){S.effect(life,layer,(c,p)=>{const f=p<.35?1:1-(p-.35)/.65,end=-1.3+2.6*ease(p/.32),begin=-1.3+2.2*ease((p-.3)/.7);if(end-begin<.05)return;c.translate(x,y);c.rotate(angle);c.scale(1,.86);add(c);
 // A tapering blade trail: thick in the middle, sharp at both ends.
 for(const [w,col,al] of [[.2,color,.5],[.11,color,.95],[.045,'#fff',1]]){c.globalAlpha=f*al;c.fillStyle=col;c.beginPath();const n=14;for(let i=0;i<=n;i++){const u=lerp(begin,end,i/n);c[i?'lineTo':'moveTo'](Math.cos(u)*r,Math.sin(u)*r);}for(let i=n;i>=0;i--){const u=lerp(begin,end,i/n),k=r*(1-w*Math.sin(Math.PI*i/n));c.lineTo(Math.cos(u)*k,Math.sin(u)*k);}c.fill();}},delay);}
function rupture(S,x0,y0,x1,y1,width,hot,life=1.5,delay=0){
 const spine=jag(x0,y0,x1,y1,width*1.1,10),branches=spine.slice(2,-1).map(([x,y],i)=>jag(x,y,x+(Math.random()-.5)*width*4,y+(i%2?1:-1)*width*(1.2+Math.random()),width*.4,4));
 S.effect(life,'ground',(c,p)=>{const open=ease(p/.16),f=p>.7?1-(p-.7)/.3:1,n=Math.max(2,Math.ceil(spine.length*open));c.lineJoin='round';c.lineCap='round';
  for(const [s,w,al,glow] of [['#140a06',1.25,.95,false],[hot,.62,.95,true],['#fff3cf',.2,.85*(1-p),true]]){c.globalCompositeOperation=glow?'lighter':'source-over';c.globalAlpha=f*al;c.strokeStyle=s;c.lineWidth=width*w;trace(c,spine.slice(0,n));c.stroke();c.lineWidth=width*w*.42;branches.slice(0,Math.max(0,n-2)).forEach(b=>{trace(c,b);c.stroke();});}},delay);
}
function spikes(S,x,y,size,color,{n=7,spread=.8,life=1,delay=0,dark='#2a5a86'}={}){
 const list=Array.from({length:n},(_,i)=>{const k=n>1?i/(n-1)*2-1:0;return {x:x+k*size*spread*.6,h:size*(.45+.65*(1-Math.abs(k))*(.7+Math.random()*.5)),w:size*(.1+Math.random()*.07),lean:k*.45,d:Math.abs(k)*.08,y:y+(Math.random()-.3)*size*.12};}).sort((a,b)=>a.y-b.y);
 S.effect(life,'air',(c,p)=>{for(const s of list){const t=p*life-s.d;if(t<0)continue;const up=t<.13?ease(t/.13)*1.12:1,f=p>.68?1-(p-.68)/.32:1;c.save();c.translate(s.x,s.y);c.rotate(s.lean);c.scale(1,up*(.3+.7*f));c.globalAlpha=f*.95;const q=c.createLinearGradient(0,-s.h,0,0);q.addColorStop(0,'#fff');q.addColorStop(.35,color);q.addColorStop(1,dark);c.fillStyle=q;c.beginPath();c.moveTo(-s.w,0);c.lineTo(-s.w*.6,-s.h*.6);c.lineTo(0,-s.h);c.lineTo(s.w*.7,-s.h*.52);c.lineTo(s.w,0);c.fill();c.globalAlpha*=.6;c.fillStyle='#fff';c.beginPath();c.moveTo(-s.w*.15,0);c.lineTo(0,-s.h);c.lineTo(s.w*.18,-s.h*.45);c.fill();c.restore();}},delay);
}
function charge(S,a,color,time,shape='dot'){
 const at=S.chest(a);S.effect(time+.12,'behind',(c,p)=>{add(c);const k=ease(p*1.1),r=a.size*(.45+.75*k);c.globalAlpha=.75*Math.sin(Math.min(1,p*1.05)*Math.PI*.62);const h=S.chest(a);c.drawImage(S.glow(color),h.x-r,h.y-r,r*2,r*2);});
 S.effect(time,'ground',(c,p)=>{add(c);c.translate(a.hx,a.hy);c.scale(1,.36);c.globalAlpha=Math.sin(p*Math.PI)*.5;c.strokeStyle=color;c.lineWidth=2;const r=a.size*.62;c.rotate(p*2.4);c.beginPath();c.arc(0,0,r,0,TAU);c.stroke();c.beginPath();for(let i=0;i<=6;i++){const k=i*2%6*TAU/6+(i>2?TAU/12:0);c[i?'lineTo':'moveTo'](Math.cos(k)*r,Math.sin(k)*r);}c.stroke();c.beginPath();c.arc(0,0,r*.62,0,TAU);c.stroke();});
 S.spray({x:at.x,y:a.hy,n:20,color,speed:a.size*.3,up:a.size*.9,spread:a.size*.55,life:time,size:a.size*.06,gravity:-a.size*.4,shape});
}
function flyer(S,from,to,start,time,draw,{arc=0,layer='air',tail=null}={}){
 let spat=0;S.effect(time,layer,(c,p)=>{const k=p*p*(1.6-.6*p),x=lerp(from.x,to.x,k),y=lerp(from.y,to.y,k)-arc*Math.sin(Math.PI*k),q=Math.min(1,k+.03),r=Math.atan2(lerp(from.y,to.y,q)-arc*Math.sin(Math.PI*q)-y,lerp(from.x,to.x,q)-x);if(tail&&p>spat){spat=p+.06;tail(x,y);}c.translate(x,y);c.rotate(r);draw(c,p);},start);
}
const crystal=(c,s,color)=>{c.fillStyle=color;c.beginPath();c.moveTo(s,0);c.lineTo(0,-s*.36);c.lineTo(-s,0);c.lineTo(0,s*.36);c.fill();c.fillStyle='#ffffffcc';c.beginPath();c.moveTo(s,0);c.lineTo(0,-s*.36);c.lineTo(-s*.2,0);c.fill();};

/* ---------- ordinary strikes: the weapon decides ---------- */
export function playStrike({stage:S,actor,target,dir,signature,special,critical,spec}){
 const p=S.chest(target),z=target.size*(critical?1.15:1),color=spec.color,heavy=critical;
 S.spray({x:p.x,y:p.y,n:heavy?24:12,color:'#ffe2a0',speed:z*3.4,angle:dir>0?-.25:Math.PI+.25,cone:1.7,life:.36,size:z*.07,gravity:z*2,shape:'spark'});
 if(signature==='hammer'){wave(S,target.x,target.hy,z*1.05,'#ffd79a',.45);rupture(S,target.x-dir*z*.2,target.hy,target.x+dir*z*.55,target.hy+z*.05,z*.045,'#ffb066',.9);S.spray({x:target.x,y:target.hy,n:heavy?18:9,color:'#8b7355',speed:z*1.3,up:z*1.7,spread:z*.25,life:.75,size:z*.075,gravity:z*5,shape:'rock'});S.spray({x:target.x,y:target.hy,n:8,color:'#cbb48c',speed:z*.8,spread:z*.3,life:.6,size:z*.1,gravity:0,shape:'smoke'});}
 else if(signature==='dagger'){crescent(S,p.x-dir*z*.12,p.y,z*.62,dir>0?-.75:Math.PI+.75,color,0,.28);crescent(S,p.x-dir*z*.12,p.y,z*.62,dir>0?.75:Math.PI-.75,color,.08,.28);}
 else if(signature==='arrow'){flash(S,p.x,p.y,z*.45,color,.25);S.effect(.7,'air',(c,t)=>{const h=S.chest(target);c.globalAlpha=t>.7?1-(t-.7)/.3:1;c.translate(h.x,h.y);c.rotate(dir>0?.12:Math.PI-.12);shaft(c,z*.6,color);});}
 else if(signature==='magic'||signature==='light'){flash(S,p.x,p.y,z*.85,color,.38);wave(S,p.x,p.y,z*.75,color,.4,0,false);S.spray({x:p.x,y:p.y,n:heavy?22:12,color,speed:z*1.8,life:.55,size:z*.09,gravity:0});}
 else if(signature==='lightning'){bolt(S,actor.x+dir*actor.size*.3,actor.y-actor.size*.7,p.x,p.y,color,z*.8);}
 else{crescent(S,p.x-dir*z*.2,p.y,z*.78,dir>0?-.35:Math.PI+.35,heavy?color:'#fff0cf',0,.3);flash(S,p.x,p.y,z*.42,'#fff0c8',.18);}
}
function shaft(c,s,color){c.lineCap='round';c.strokeStyle='#5b3b20';c.lineWidth=s*.075;c.beginPath();c.moveTo(-s,0);c.lineTo(0,0);c.stroke();c.fillStyle='#eef6ff';c.beginPath();c.moveTo(s*.2,0);c.lineTo(-s*.06,-s*.1);c.lineTo(-s*.06,s*.1);c.fill();c.fillStyle=color;c.beginPath();c.moveTo(-s,0);c.lineTo(-s*1.2,-s*.13);c.lineTo(-s*.88,-s*.13);c.lineTo(-s*.7,0);c.lineTo(-s*.88,s*.13);c.lineTo(-s*1.2,s*.13);c.fill();}

/* ---------- signature scenes ---------- */
const SCENES={
 quake({stage:S,actor:a,target:t,targets,spec,arrival:d,dir}){
  const hot=spec.motif==='lava'?'#ff6a22':'#f0c88a',goals=t===a?S.foes(a.side):targets;charge(S,a,spec.color,d);
  for(const g of goals)rupture(S,a.hx+dir*a.size*.2,a.hy,g.hx,g.hy+g.size*.04,a.size*.1,hot,1.7,d*.72);
  for(const g of goals)for(let i=1;i<=3;i++){const k=i/3,x=lerp(a.hx,g.hx,k),y=lerp(a.hy,g.hy,k);S.spray({x,y,n:7,color:spec.motif==='lava'?'#5a4238':'#94795a',speed:a.size*.9,up:a.size*2.1,spread:a.size*.2,life:.95,size:a.size*.095,gravity:a.size*5.4,shape:'rock',delay:d*(.72+.26*k)});}
  wave(S,a.hx,a.hy,a.size*2.6,spec.color,.8,d*.72);S.at(d*.72,()=>S.shake(3));
  if(spec.motif==='lava')for(const g of goals)S.spray({x:g.hx,y:g.hy,n:16,color:'#ff8a3c',speed:a.size*.8,up:a.size*1.9,spread:a.size*.3,life:1,size:a.size*.075,gravity:a.size*2.6,delay:d});
 },
 ice({stage:S,actor:a,targets,spec,arrival:d}){
  charge(S,a,spec.color,d);
  for(const g of targets){const n=5;for(let i=1;i<=n;i++){const k=i/n,x=lerp(a.hx,g.hx,k),y=lerp(a.hy,g.hy,k);spikes(S,x,y,g.size*(i===n?1.15:.5),spec.color,{n:i===n?9:4,life:i===n?1.15:.75,delay:d*(.5+.46*k)});}
   S.effect(.9,'air',(c,p)=>{const h=S.chest(g);add(c);c.globalAlpha=(1-p)*.55;c.drawImage(S.glow(spec.color),h.x-g.size*.75,h.y-g.size*.75,g.size*1.5,g.size*1.5);},d);
   S.spray({x:g.hx,y:g.hy-g.size*.5,n:22,color:'#e8fbff',speed:g.size*1.7,life:.9,size:g.size*.075,gravity:g.size*1.2,shape:'rock',delay:d});}
 },
 starfall({stage:S,actor:a,side=a.side,spec,arrival:d}){
  charge(S,a,spec.color,d);const foes=S.foes(side),n=Math.max(foes.length,8);
  S.effect(d+.7,'behind',(c,p)=>{c.globalAlpha=Math.sin(Math.min(1,p*1.2)*Math.PI*.8)*.6;const q=c.createLinearGradient(0,0,0,S.height*.6);q.addColorStop(0,'#24104e');q.addColorStop(1,'rgba(20,8,50,0)');c.fillStyle=q;c.fillRect(-S.width,-S.height,S.width*3,S.height*1.6);add(c);for(let i=0;i<26;i++){c.globalAlpha=.35+.35*Math.sin(p*9+i*2);const x=(i*97%100)/100*S.width*1.4-S.width*.2,y=(i*53%60)/100*S.height-S.height*.2;c.drawImage(S.glow('#fff'),x,y,7,7);}});
  for(let i=0;i<n;i++){const g=foes[i%Math.max(1,foes.length)];if(!g)break;const last=i<foes.length,x=g.hx+(last?0:(Math.random()-.5)*g.size*1.7),y=g.hy-(last?g.size*.3:(Math.random()*.4-.1)*g.size),r=g.size*(last?.24:.13),t0=last?d*.55:d*.5+Math.random()*.6,fly=last?d*.45:.34,from={x:x-S.width*.42*(side?-1:1),y:y-S.height*.95};
   flyer(S,from,{x,y},t0,fly,c=>{add(c);const q=c.createLinearGradient(-r*13,0,0,0);q.addColorStop(0,'rgba(0,0,0,0)');q.addColorStop(1,spec.color);c.fillStyle=q;c.beginPath();c.moveTo(-r*13,0);c.lineTo(0,-r*.75);c.lineTo(0,r*.75);c.fill();c.drawImage(S.glow(spec.color),-r*2,-r*2,r*4,r*4);c.fillStyle='#fff';c.beginPath();for(let k=0;k<10;k++){const u=k*TAU/10,v=k%2?r*.42:r;c[k?'lineTo':'moveTo'](Math.cos(u)*v,Math.sin(u)*v);}c.fill();});
   flash(S,x,y,g.size*(last?.95:.5),spec.color,.4,t0+fly);wave(S,x,y+g.size*.25,g.size*(last?1.05:.55),spec.color,.5,t0+fly);S.spray({x,y,n:last?12:5,color:spec.color,speed:g.size*1.6,up:g.size*.6,life:.6,size:g.size*.075,gravity:g.size*1.6,delay:t0+fly});
   }
 },
 storm({stage:S,actor:a,targets,spec,arrival:d}){
  charge(S,a,spec.color,d,'spark');
  S.effect(d+.6,'behind',(c,p)=>{c.globalAlpha=Math.sin(Math.min(1,p*1.15)*Math.PI*.85)*.8;for(let i=0;i<9;i++){const x=S.width*(i/8),r=S.width*.24,y=-S.height*.04+Math.sin(i*2.1)*S.height*.05;const q=c.createRadialGradient(x,y,0,x,y,r);q.addColorStop(0,'#2b3550');q.addColorStop(1,'rgba(30,38,60,0)');c.fillStyle=q;c.fillRect(x-r,y-r,r*2,r*2);}});
  for(const [i,g] of targets.entries()){const p=S.chest({x:g.hx,y:g.hy,size:g.size});bolt(S,g.hx+(i%2?1:-1)*g.size*.9,-S.height*.35,p.x,g.hy-g.size*.1,spec.color,g.size*1.05,d+i*.03);wave(S,g.hx,g.hy,g.size*1.15,spec.color,.6,d+i*.03);
   for(let k=0;k<3;k++){const u=k*TAU/3+i;S.effect(.5,'ground',(c,q)=>{add(c);c.globalAlpha=1-q;c.strokeStyle=spec.color;c.lineWidth=2.5;trace(c,arcs[k]);c.stroke();},d+.05);const arcs=[0,1,2].map(j=>jag(g.hx,g.hy,g.hx+Math.cos(u+j*TAU/3)*g.size*1.1,g.hy+Math.sin(u+j*TAU/3)*g.size*.4,g.size*.16,6));}}
 },
 fire({stage:S,actor:a,targets,spec,arrival:d,dir}){
  charge(S,a,spec.color,d);const g=targets[0],steps=8;
  for(let i=0;i<steps;i++){const k=(i+1)/steps,x=lerp(a.hx,g.hx,k),y=lerp(a.hy,g.hy,k);tongue(S,x,y,g.size*(.55+.75*k),spec.color,d*(.55+.45*k),.62+.25*k);}
  for(let i=0;i<5;i++)tongue(S,g.hx+(i-2)*g.size*.2,g.hy+Math.abs(i-2)*2,g.size*(1.35-Math.abs(i-2)*.2),spec.color,d+.02*i,1);
  flash(S,g.hx,g.hy-g.size*.45,g.size*1.5,'#ffb04a',.5,d);S.spray({x:g.hx,y:g.hy-g.size*.3,n:34,color:'#ffb257',speed:g.size*1.5,up:g.size*1.3,spread:g.size*.35,life:1.1,size:g.size*.06,gravity:-g.size*.5,delay:d});
  crescent(S,g.hx-dir*g.size*.2,g.hy-g.size*.45,g.size*1.15,dir>0?-.4:Math.PI+.4,'#ff8a2e',d,.45);
 },
 shadow({stage:S,actor:a,targets,spec,arrival:d,dir}){
  charge(S,a,spec.color,d);const g=targets[0];S.spray({x:a.hx,y:a.hy-a.size*.4,n:18,color:'#1a0c2c',speed:a.size*.9,spread:a.size*.25,life:.8,size:a.size*.16,gravity:0,shape:'smoke'});
  const p={x:g.hx,y:g.hy-g.size*.46};for(let i=0;i<2;i++){const u=-.6+i*1.2+(i%2?Math.PI:0);crescent(S,p.x,p.y,g.size*(.78+.12*(i%2)),u,spec.color,d-.1+i*.065,.36);}
  S.effect(.55,'air',(c,q)=>{add(c);c.translate(p.x,p.y);c.rotate(dir*-.5);c.globalAlpha=1-q;const w=g.size*2.7*ease(q*3),h=g.size*.1*(1-q);const s=c.createLinearGradient(-w,0,w,0);s.addColorStop(0,'rgba(0,0,0,0)');s.addColorStop(.5,'#fff');s.addColorStop(1,'rgba(0,0,0,0)');c.fillStyle=s;c.fillRect(-w,-h,w*2,h*2);},d+.2);
  S.spray({x:p.x,y:p.y,n:20,color:'#2a1244',speed:g.size*1.1,spread:g.size*.2,life:.9,size:g.size*.15,gravity:0,shape:'smoke',delay:d});S.spray({x:p.x,y:p.y,n:18,color:spec.color,speed:g.size*2.2,life:.6,size:g.size*.075,gravity:0,delay:d});
 },
 ravens(o){
  const {stage:S,actor:a,targets,spec,arrival:d}=o,g=targets[0];SCENES.shadow(o);
  for(let i=0;i<6;i++){const u=i*TAU/6;flyer(S,{x:a.hx+Math.cos(u)*a.size*.7,y:a.hy-a.size*(.5+.4*Math.sin(u))},{x:g.hx+Math.cos(u*2)*g.size*.3,y:g.hy-g.size*(.35+.25*Math.sin(u))},d*.32+i*.025,d*.68,(c,p)=>{const f=Math.sin(p*34+i)*.7,s=a.size*.2;c.fillStyle='#120b1f';c.beginPath();c.moveTo(s,0);c.quadraticCurveTo(0,-s*.3,-s,0);c.quadraticCurveTo(0,s*.3,s,0);c.fill();c.beginPath();c.moveTo(s*.2,0);c.lineTo(-s*.5,-s*1.25*f);c.lineTo(-s*.45,0);c.lineTo(-s*.5,s*1.25*f);c.fill();c.fillStyle=spec.color;c.fillRect(s*.55,-s*.1,s*.14,s*.14);},{arc:a.size*.7*Math.sin(u*1.5)});}
  S.spray({x:g.hx,y:g.hy-g.size*.5,n:16,color:'#1b1330',speed:g.size*1.1,life:1.3,size:g.size*.1,gravity:g.size*.6,shape:'feather',delay:d});
 },
 blood({stage:S,actor:a,targets,spec,arrival:d,dir}){
  charge(S,a,spec.color,d);const g=targets[0],p={x:g.hx,y:g.hy-g.size*.46};
  crescent(S,p.x-dir*g.size*.1,p.y,g.size*1.2,dir>0?-.6:Math.PI+.6,spec.color,d-.05,.5);crescent(S,p.x-dir*g.size*.1,p.y,g.size*1.05,dir>0?.7:Math.PI-.7,'#ff9aa8',d+.08,.45);
  S.spray({x:p.x,y:p.y,n:26,color:spec.color,speed:g.size*2.4,angle:dir>0?0:Math.PI,cone:1.6,life:.7,size:g.size*.08,gravity:g.size*2.4,delay:d});
  for(let i=0;i<12;i++)flyer(S,p,{x:a.hx,y:a.hy-a.size*.46},d+.16+i*.035,.5,c=>{add(c);const r=a.size*.1;c.drawImage(S.glow(spec.color),-r*2.4,-r,r*4.8,r*2);},{arc:g.size*(i%2?.7:-.55)*(1-i/16)});
  S.effect(.6,'air',(c,q)=>{const h=S.chest(a);add(c);c.globalAlpha=Math.sin(q*Math.PI)*.7;const r=a.size*.8;c.drawImage(S.glow(spec.color),h.x-r,h.y-r,r*2,r*2);},d+.5);
 },
 souls({stage:S,actor:a,targets,spec,arrival:d}){
  charge(S,a,spec.color,d);
  targets.forEach((g,gi)=>{for(let i=0;i<(targets.length>2?3:7);i++)flyer(S,{x:a.hx+(i-1)*a.size*.25,y:a.hy-a.size*.2},{x:g.hx,y:g.hy-g.size*.45},d*(.34+.05*i),d*(.66-.05*i)+.02*gi,(c,p)=>{ghost(c,a.size*.24,spec.color,p*18+i);},{arc:a.size*(i%2?.95:-.4)*(1+gi*.1),tail:(x,y)=>S.spray({x,y,n:1,color:spec.color,speed:6,life:.4,size:a.size*.08,gravity:0})});
   pillar(S,g.hx,g.hy,g.size*.34,spec.color,.6,d);wave(S,g.hx,g.hy,g.size*1.1,spec.color,.6,d);S.spray({x:g.hx,y:g.hy-g.size*.4,n:12,color:spec.color,speed:g.size*1.1,up:g.size*.9,life:1,size:g.size*.08,gravity:-g.size*.3,delay:d});});
 },
 moon({stage:S,actor:a,targets,spec,arrival:d}){
  charge(S,a,spec.color,d);const g=targets[0],r=g.size*.5;
  S.effect(d+.95,'air',(c,p)=>{const k=ease(p*2.2),f=p>.8?1-(p-.8)/.2:1,x=g.hx,y=g.hy-g.size*1.75;c.globalAlpha=k*f;add(c);c.drawImage(S.glow(spec.color),x-r*2.4,y-r*2.4,r*4.8,r*4.8);c.globalCompositeOperation='source-over';c.fillStyle='#f4efff';c.beginPath();c.arc(x,y,r*k,0,TAU);c.fill();c.fillStyle='#8d78cf';c.beginPath();c.arc(x+r*.42*k,y-r*.14,r*.86*k,0,TAU);c.fill();});
  pillar(S,g.hx,g.hy,g.size*.55,spec.color,.85,d*.85);wave(S,g.hx,g.hy,g.size*1.25,spec.color,.7,d);S.spray({x:g.hx,y:g.hy-g.size*.6,n:22,color:spec.color,speed:g.size*.8,spread:g.size*.35,life:1.1,size:g.size*.07,gravity:g.size*.5,delay:d});
 },
 vines({stage:S,actor:a,targets,spec,arrival:d}){
  charge(S,a,spec.color,d,'leaf');const g=targets[0];rupture(S,a.hx,a.hy,g.hx,g.hy,a.size*.06,'#3c5a1c',1.3,d*.45);
  for(let i=0;i<7;i++){const s=(i-3)/3,h=g.size*(1.2-.25*Math.abs(s));S.effect(1.2,'air',(c,p)=>{const k=ease(p/.22),f=p>.72?1-(p-.72)/.28:1;c.globalAlpha=f;c.lineCap='round';c.translate(g.hx+s*g.size*.42,g.hy+Math.abs(s)*4);for(const [w,col] of [[.1,'#1f3a12'],[.06,spec.color]]){c.strokeStyle=col;c.lineWidth=g.size*w;c.beginPath();c.moveTo(0,0);c.bezierCurveTo(s*g.size*.3,-h*.4*k,-s*g.size*.75,-h*.65*k,-s*g.size*.1,-h*k);c.stroke();}c.fillStyle=spec.color;for(const q of [.35,.65,.95]){c.save();c.translate(-s*g.size*.3*q,-h*q*k);c.rotate(s+q*3);c.beginPath();c.ellipse(g.size*.08,0,g.size*.1*k,g.size*.045*k,0,0,TAU);c.fill();c.restore();}},d*.86+Math.abs(s)*.06);}
  S.spray({x:g.hx,y:g.hy-g.size*.4,n:26,color:spec.color,speed:g.size*1.1,spread:g.size*.3,life:1,size:g.size*.09,gravity:g.size*.6,shape:'leaf',delay:d});S.spray({x:g.hx,y:g.hy-g.size*.3,n:12,color:'#5f8f2a',speed:g.size*.5,spread:g.size*.4,life:1.1,size:g.size*.18,gravity:-14,shape:'smoke',delay:d});
 },
 crystals({stage:S,actor:a,targets,spec,arrival:d}){
  charge(S,a,spec.color,d);
  targets.forEach((g,gi)=>{for(let i=0;i<5;i++){const u=i*TAU/5+gi;flyer(S,{x:a.hx+Math.cos(u)*a.size*.75,y:a.hy-a.size*(.7+.45*Math.sin(u))},{x:g.hx+(i-2)*g.size*.12,y:g.hy-g.size*(.3+.08*i)},d*(.4+.04*i),d*(.6-.04*i),c=>{add(c);c.drawImage(S.glow(spec.color),-a.size*.25,-a.size*.18,a.size*.5,a.size*.36);c.globalCompositeOperation='source-over';crystal(c,a.size*.2,spec.color);});}
   spikes(S,g.hx,g.hy,g.size*.95,spec.color,{n:6,life:.95,delay:d,dark:'#3b3a9a'});flash(S,g.hx,g.hy-g.size*.4,g.size,spec.color,.4,d);});
 },
 volley({stage:S,actor:a,targets,spec,arrival:d,dir}){
  charge(S,a,spec.color,d,'leaf');const g=targets[0],h={x:a.hx+dir*a.size*.35,y:a.hy-a.size*.55},p={x:g.hx,y:g.hy-g.size*.46};
  flyer(S,h,p,d*.55,d*.45,c=>{add(c);const l=a.size*2,q=c.createLinearGradient(-l,0,0,0);q.addColorStop(0,'rgba(0,0,0,0)');q.addColorStop(1,spec.color);c.fillStyle=q;c.fillRect(-l,-a.size*.06,l,a.size*.12);c.drawImage(S.glow(spec.color),-a.size*.4,-a.size*.4,a.size*.8,a.size*.8);c.globalCompositeOperation='source-over';shaft(c,a.size*.55,spec.color);});
  for(let i=0;i<6;i++){const x=g.hx+(i-2.5)*g.size*.24,y=g.hy+((i*7)%5-2)*g.size*.07;flyer(S,{x:x-dir*g.size*1.3,y:y-S.height*.9},{x,y},d*.72+(i*3%11)*.03,.3,c=>{c.globalAlpha=.95;shaft(c,g.size*.42,spec.color);});S.effect(.65,'air',(c,q)=>{c.globalAlpha=1-q*q;c.translate(x,y);c.rotate(Math.PI/2-dir*.18);shaft(c,g.size*.42,spec.color);},d*.72+(i*3%11)*.03+.3);}
  S.effect(.3,'air',(c,q)=>{add(c);c.globalAlpha=(1-q);c.strokeStyle='#fff';c.lineWidth=g.size*.09*(1-q);c.beginPath();c.moveTo(h.x,h.y);c.lineTo(p.x+dir*g.size*1.3,p.y);c.stroke();},d);flash(S,p.x,p.y,g.size*.9,spec.color,.35,d);
 },
 sunbeam({stage:S,actor:a,targets,spec,arrival:d,dir}){
  charge(S,a,spec.color,d);const g=targets[0];S.effect(d+.6,'behind',(c,p)=>{add(c);const h=S.chest(a),r=a.size*(1.2+.5*p);c.translate(h.x,h.y);c.rotate(p*.8);c.globalAlpha=Math.sin(Math.min(1,p*1.1)*Math.PI*.85)*.7;c.fillStyle=spec.color;for(let i=0;i<12;i++){c.rotate(TAU/12);c.beginPath();c.moveTo(a.size*.4,-a.size*.035);c.lineTo(r,0);c.lineTo(a.size*.4,a.size*.035);c.fill();}});
  pillar(S,g.hx,g.hy,g.size*.62,spec.color,.8,d*.94);S.effect(.42,'air',(c,q)=>{add(c);const h=S.chest(a);c.globalAlpha=1-q;const l=Math.hypot(g.hx-h.x,g.hy-g.size*.46-h.y)+g.size*1.6;c.translate(g.hx-dir*l*.55,g.hy-g.size*.46);c.fillStyle=spec.color;c.beginPath();c.ellipse(l*.5*dir,0,l*.62,g.size*.17*(1-q),0,0,TAU);c.fill();c.fillStyle='#fff';c.beginPath();c.ellipse(l*.5*dir,0,l*.6,g.size*.06*(1-q),0,0,TAU);c.fill();},d);
  wave(S,g.hx,g.hy,g.size*1.4,spec.color,.6,d);S.spray({x:g.hx,y:g.hy-g.size*.4,n:26,color:spec.color,speed:g.size*2,life:.8,size:g.size*.08,gravity:0,delay:d});
 },
 sand({stage:S,actor:a,targets,spec,arrival:d}){
  charge(S,a,spec.color,d);const g=targets[0];S.effect(d*.7+.9,'air',(c,p)=>{const k=Math.sin(Math.min(1,p*1.1)*Math.PI);c.lineCap='round';for(let i=0;i<16;i++){const u=p*17+i*.8,h=i/16,r=g.size*(.2+.52*h);c.globalAlpha=k*.6;c.strokeStyle=i%3?spec.color:'#8a5f2c';c.lineWidth=g.size*.055;c.beginPath();c.ellipse(g.hx+Math.sin(p*7+h*4)*g.size*.08,g.hy-h*g.size*1.5,r,r*.27,0,u,u+2.1);c.stroke();}},d*.5);
  S.spray({x:g.hx,y:g.hy,n:30,color:'#e2bd80',speed:g.size*1.3,up:g.size*.7,spread:g.size*.35,life:1,size:g.size*.13,gravity:0,shape:'smoke',delay:d});const p={x:g.hx,y:g.hy-g.size*.46};for(let i=0;i<2;i++)crescent(S,p.x,p.y,g.size*.85,i*2.6,'#ffe2a8',d-.04+i*.07,.32);
 },
 mist({stage:S,actor:a,targets,spec,arrival:d}){
  charge(S,a,spec.color,d);const g=targets[0];for(let i=0;i<16;i++){const u=i*TAU/16,k=i%3;S.effect(d*.5+1,'air',(c,p)=>{const f=Math.sin(p*Math.PI),r=g.size*(1.5-p*.95),x=g.hx+Math.cos(u+p*3)*r,y=g.hy-g.size*.4+Math.sin(u+p*3)*r*.42,s=g.size*(.36+.08*k),q=c.createRadialGradient(x,y,0,x,y,s);q.addColorStop(0,'rgba(214,228,244,.5)');q.addColorStop(1,'rgba(214,228,244,0)');c.globalAlpha=f*.8;c.fillStyle=q;c.fillRect(x-s,y-s,s*2,s*2);},d*.35);}
  S.effect(.9,'air',(c,p)=>{add(c);c.globalAlpha=Math.sin(p*Math.PI);c.translate(g.hx,g.hy-g.size*.5);c.rotate(p*1.2);c.strokeStyle=spec.color;c.lineWidth=3;const r=g.size*.62*(1.35-.35*ease(p*3));for(const n of [0,TAU/8]){c.beginPath();for(let i=0;i<=4;i++)c[i?'lineTo':'moveTo'](Math.cos(n+i*TAU/4)*r,Math.sin(n+i*TAU/4)*r);c.stroke();}c.beginPath();c.arc(0,0,r,0,TAU);c.stroke();},d);wave(S,g.hx,g.hy,g.size*1.1,spec.color,.6,d);
 },
 cleave({stage:S,actor:a,targets,spec,arrival:d,dir}){
  charge(S,a,spec.color,d);const g=targets[0];S.effect(.62,'air',(c,p)=>{const k=ease(p/.42),f=p>.6?1-(p-.6)/.4:1,l=g.size*2.1;c.globalAlpha=f;c.translate(g.hx-dir*g.size*.35,g.hy+g.size*.05);c.rotate(dir*(-1.45+1.5*k));c.scale(dir,1);add(c);c.drawImage(S.glow(spec.color),-g.size*.5,-l*1.05,g.size,l*1.15);c.globalCompositeOperation='source-over';const q=c.createLinearGradient(-g.size*.2,0,g.size*.2,0);q.addColorStop(0,'#56637c');q.addColorStop(.5,'#fff');q.addColorStop(1,spec.color);c.fillStyle=q;c.beginPath();c.moveTo(-g.size*.11,0);c.lineTo(-g.size*.13,-l*.86);c.lineTo(0,-l);c.lineTo(g.size*.13,-l*.86);c.lineTo(g.size*.11,0);c.fill();},d-.24);
  crescent(S,g.hx-dir*g.size*.35,g.hy-g.size*.4,g.size*1.55,dir>0?-.25:Math.PI+.25,spec.color,d-.08,.5);rupture(S,g.hx-dir*g.size*.3,g.hy,g.hx+dir*g.size*1.15,g.hy+g.size*.06,g.size*.075,spec.color,1.2,d);S.spray({x:g.hx,y:g.hy,n:14,color:'#8f8068',speed:g.size*1.2,up:g.size*2,spread:g.size*.25,life:.8,size:g.size*.08,gravity:g.size*5,shape:'rock',delay:d});
 },
 grace({stage:S,actor:a,target:t,spec,arrival:d}){
  charge(S,a,spec.color,d,spec.motif==='roots'?'leaf':spec.motif==='song'?'note':'dot');const m=spec.motif;pillar(S,t.hx,t.hy,t.size*.5,spec.color,1,d*.45);wave(S,t.hx,t.hy,t.size*1.3,spec.color,.8,d*.6);wave(S,t.hx,t.hy,t.size*1,spec.color,.8,d*.85);
  if(t!==a)for(let i=0;i<6;i++)flyer(S,{x:a.hx,y:a.hy-a.size*.6},{x:t.hx,y:t.hy-t.size*.45},d*(.15+.06*i),d*.55,c=>{add(c);const r=a.size*.12;c.drawImage(S.glow(spec.color),-r*2,-r,r*4,r*2);},{arc:a.size*(i%2?.8:.25)});
  S.spray({x:t.hx,y:t.hy,n:28,color:spec.color,speed:t.size*.35,up:t.size*1.25,spread:t.size*.45,life:1.3,size:t.size*.085,gravity:-t.size*.25,shape:m==='roots'?'leaf':m==='song'?'note':m==='wings'?'feather':'plus',delay:d*.55});
  if(m==='wings'||m==='dawn')S.effect(1.15,'behind',(c,p)=>{const k=ease(p*2.6),h=S.chest(t);add(c);c.globalAlpha=Math.sin(Math.min(1,p*1.05)*Math.PI)*.9;c.translate(h.x,h.y);for(const s of [-1,1])for(let i=0;i<7;i++){c.save();c.scale(s,1);c.rotate((-1.15+i*.24)*k);c.fillStyle=i%2?spec.color:'#fff';c.beginPath();c.ellipse(t.size*.62,0,t.size*(.62-.05*i)*k,t.size*.07,0,0,TAU);c.fill();c.restore();}},d*.4);
  if(m==='crystal')spikes(S,t.hx,t.hy+4,t.size*.6,spec.color,{n:8,spread:1.8,life:1.1,delay:d*.5});
  if(m==='roots'){for(let i=0;i<8;i++){const u=i*TAU/8;S.effect(1.2,'ground',(c,p)=>{const k=ease(p*2.4),f=p>.7?1-(p-.7)/.3:1;c.globalAlpha=f;c.translate(t.hx,t.hy);c.scale(1,.4);c.rotate(u);c.strokeStyle='#5f9a3c';c.lineWidth=t.size*.05;c.lineCap='round';c.beginPath();c.moveTo(0,0);c.quadraticCurveTo(t.size*.4*k,t.size*.25,t.size*.95*k,0);c.stroke();c.fillStyle=i%2?'#ffd1ec':'#fff3a8';c.beginPath();c.arc(t.size*.95*k,0,t.size*.1*k,0,TAU);c.fill();},d*.45);}}
  if(m==='moon')S.effect(1.2,'behind',(c,p)=>{const h=S.chest(t),r=t.size*.95;c.globalAlpha=Math.sin(p*Math.PI)*.9;add(c);c.drawImage(S.glow(spec.color),h.x-r*1.5,h.y-r*1.5,r*3,r*3);c.fillStyle='#e9ecff';c.beginPath();c.arc(h.x,h.y,r*.8,.5,TAU-.5);c.arc(h.x+r*.36,h.y,r*.62,TAU-.72,.72,true);c.fill();},d*.4);
  if(m==='song')wave(S,a.hx,a.hy-a.size*.5,a.size*.9,spec.color,.8,d*.25,false);
  if(m==='lantern')S.effect(1.2,'air',(c,p)=>{const y=t.hy-t.size*(1.25+.06*Math.sin(p*9)),s=t.size*.17;c.globalAlpha=Math.sin(p*Math.PI);add(c);c.drawImage(S.glow('#ffb84a'),t.hx-s*5,y-s*5,s*10,s*10);c.globalCompositeOperation='source-over';c.fillStyle='#5b3714';c.fillRect(t.hx-s,y-s*1.3,s*2,s*.35);c.fillRect(t.hx-s,y+s,s*2,s*.35);c.fillStyle='#fff0b8';c.fillRect(t.hx-s*.8,y-s,s*1.6,s*2);},d*.35);
  if(m==='soul')for(let i=0;i<4;i++)S.effect(1.2,'air',(c,p)=>{const u=p*7+i*TAU/4;c.globalAlpha=Math.sin(p*Math.PI);c.translate(t.hx+Math.cos(u)*t.size*.62,t.hy-t.size*(.15+.9*p)+Math.sin(u)*t.size*.14);ghost(c,t.size*.17,spec.color,u);},d*.4);
 },
 bastion({stage:S,actor:a,target:t,friendly,spec,arrival:d,dir}){
  charge(S,a,spec.color,d,spec.motif==='roots'?'leaf':'dot');const m=spec.motif,all=friendly&&t!==a?[t]:S.allies(a.side).filter(x=>x===a||x.lane==='front');
  for(const [i,g] of all.entries())dome(S,g,spec.color,d*.62+i*.07,g===a?1.15:.95);
  wave(S,a.hx,a.hy,a.size*1.9,spec.color,.8,d*.62);S.at(d*.62,()=>S.shake(3));
  if(m==='stone'||m==='turret')for(let i=0;i<5;i++){const s=(i-2)*.36,h=a.size*(.95-.1*Math.abs(i-2));S.effect(1.15,'air',(c,p)=>{const k=ease(p/.16),f=p>.76?1-(p-.76)/.24:1;c.globalAlpha=f;c.translate(a.hx+dir*a.size*.42+s*a.size*.5,a.hy+a.size*.1-Math.abs(s)*4);c.scale(1,k);const q=c.createLinearGradient(0,-h,0,0);q.addColorStop(0,m==='stone'?'#6d5a88':'#c99a5a');q.addColorStop(1,'#1f1a2a');c.fillStyle=q;const w=a.size*.105;c.beginPath();c.moveTo(-w,0);c.lineTo(-w*.9,-h*.82);c.lineTo(m==='turret'?-w*.9:0,-h);c.lineTo(m==='turret'?w*.9:w*.5,-h);c.lineTo(w,-h*.75);c.lineTo(w,0);c.fill();c.strokeStyle=spec.color;c.lineWidth=2;c.beginPath();c.moveTo(-w*.3,-h*.1);c.lineTo(w*.2,-h*.45);c.lineTo(-w*.2,-h*.8);c.stroke();},d*.6+Math.abs(s)*.1);}
  if(m==='turret')for(let i=0;i<4;i++)S.effect(.2,'air',(c,p)=>{add(c);c.globalAlpha=1-p;const x=a.hx+dir*a.size*.75,y=a.hy-a.size*.75;c.drawImage(S.glow('#ffb347'),x-a.size*.4,y-a.size*.25,a.size*.8,a.size*.5);c.fillStyle='#fff';c.fillRect(x,y-2,dir*a.size*(1+p*2),4);},d*.7+i*.12);
  if(m==='ice'){spikes(S,a.hx+dir*a.size*.35,a.hy+6,a.size*.95,spec.color,{n:8,spread:1.3,life:1.15,delay:d*.6});S.spray({x:a.hx,y:a.hy-a.size*.5,n:24,color:'#e8fbff',speed:a.size*1.1,life:1.1,size:a.size*.06,gravity:a.size*.4,shape:'rock',delay:d*.62});}
  if(m==='steel')for(let i=0;i<3;i++)S.effect(1.05,'air',(c,p)=>{const k=ease(p/.2),f=p>.75?1-(p-.75)/.25:1,w=a.size*.25,h=a.size*.72;c.globalAlpha=f*.96;c.translate(a.hx+dir*a.size*(.3+.2*i),a.hy-a.size*(.06-.02*i));c.translate(0,-(1-k)*a.size*1.4);const q=c.createLinearGradient(-w,0,w,0);q.addColorStop(0,'#2f3d56');q.addColorStop(.45,'#e8f1ff');q.addColorStop(1,spec.color);c.fillStyle=q;c.beginPath();c.moveTo(-w,-h);c.lineTo(w,-h);c.lineTo(w,-h*.35);c.quadraticCurveTo(w*.7,-h*.06,0,h*.08);c.quadraticCurveTo(-w*.7,-h*.06,-w,-h*.35);c.fill();c.strokeStyle='#fff9';c.lineWidth=2;c.stroke();},d*.5+i*.08);
  if(m==='holy'||m==='bell')pillar(S,a.hx,a.hy,a.size*.55,spec.color,1,d*.55);
  if(m==='bell')S.effect(1.2,'air',(c,p)=>{const s=a.size*.42,f=Math.sin(Math.min(1,p*1.05)*Math.PI);c.globalAlpha=f;c.translate(a.hx,a.hy-a.size*1.65);c.rotate(Math.sin(p*13)*.3*(1-p));const q=c.createLinearGradient(-s,0,s,0);q.addColorStop(0,'#7a4f16');q.addColorStop(.45,'#fff0b8');q.addColorStop(1,'#b9802c');c.fillStyle=q;c.beginPath();c.moveTo(-s*.35,0);c.quadraticCurveTo(-s*.45,-s*.45,0,-s*.5);c.quadraticCurveTo(s*.45,-s*.45,s*.35,0);c.quadraticCurveTo(s*.5,s*.7,s*.85,s*.95);c.lineTo(-s*.85,s*.95);c.quadraticCurveTo(-s*.5,s*.7,-s*.35,0);c.fill();c.beginPath();c.arc(0,s*1.05,s*.17,0,TAU);c.fill();},d*.3);
  if(m==='bell')wave(S,a.hx,a.hy-a.size*1.4,a.size*1.1,spec.color,.8,d*.6,false);
  if(m==='roots'){for(let i=0;i<6;i++){const s=(i-2.5)/2.5;S.effect(1.2,'air',(c,p)=>{const k=ease(p/.25),f=p>.75?1-(p-.75)/.25:1,h=a.size*1.15;c.globalAlpha=f;c.lineCap='round';for(const [w,col] of [[.13,'#3a2714'],[.07,'#8a6236']]){c.strokeStyle=col;c.lineWidth=a.size*w;c.beginPath();c.moveTo(a.hx+s*a.size*.62,a.hy+4);c.quadraticCurveTo(a.hx+s*a.size*.85,a.hy-h*.6*k,a.hx+s*a.size*.18,a.hy-h*k);c.stroke();}},d*.55);}S.spray({x:a.hx,y:a.hy-a.size*.6,n:22,color:spec.color,speed:a.size*.9,life:1.2,size:a.size*.09,gravity:a.size*.4,shape:'leaf',delay:d*.62});}
  if(m==='banner')S.effect(1.25,'air',(c,p)=>{const k=ease(p/.2),f=p>.78?1-(p-.78)/.22:1,h=a.size*1.75;c.globalAlpha=f;c.translate(a.hx-dir*a.size*.32,a.hy-(1-k)*a.size*1.4);c.strokeStyle='#5a3a1c';c.lineWidth=a.size*.055;c.beginPath();c.moveTo(0,0);c.lineTo(0,-h);c.stroke();const g=c.createLinearGradient(0,0,dir*a.size*.8,0);g.addColorStop(0,'#c23a2e');g.addColorStop(1,'#ff8a5a');c.fillStyle=g;c.beginPath();c.moveTo(0,-h);for(let i=0;i<=8;i++)c.lineTo(dir*a.size*.09*i,-h+Math.sin(p*16-i*.8)*a.size*.05);for(let i=8;i>=0;i--)c.lineTo(dir*a.size*.09*i,-h+a.size*.55+Math.sin(p*16-i*.8)*a.size*.05);c.fill();},d*.4);
  if(m==='dragon')S.effect(1.3,'air',(c,p)=>{add(c);const k=ease(p*1.5),n=30;c.globalAlpha=Math.sin(Math.min(1,p*1.03)*Math.PI);let hx=0,hy=0,px=0,py=0;for(let i=0;i<n;i++){const q=k-i*.017;if(q<0)break;const u=q*TAU*1.75,r=a.size*.68*(1-q*.25),x=a.hx+Math.cos(u)*r,y=a.hy-a.size*(.05+1.35*q)+Math.sin(u)*r*.3,s=a.size*(.2-.0055*i);if(!i){hx=x;hy=y;}if(i===1){px=x;py=y;}c.drawImage(S.glow(spec.color),x-s,y-s,s*2,s*2);}c.translate(hx,hy);c.rotate(Math.atan2(hy-py,hx-px));c.globalCompositeOperation='source-over';c.fillStyle='#e6fbff';const s=a.size*.2;c.beginPath();c.moveTo(s*1.5,s*.12);c.lineTo(s*.3,-s*.55);c.lineTo(-s*1.1,-s*1.15);c.lineTo(-s*.4,-s*.2);c.lineTo(-s*1.2,s*.1);c.lineTo(-s*.2,s*.5);c.lineTo(s*.7,s*.42);c.fill();c.fillStyle='#1b6fa8';c.beginPath();c.arc(s*.35,-s*.12,s*.13,0,TAU);c.fill();},d*.35);
 }
};
export const ABILITY_SCENES=Object.freeze(Object.keys(SCENES));
function ghost(c,s,color,k){c.globalAlpha*=.85;const q=c.createLinearGradient(-s*2.6,0,s,0);q.addColorStop(0,'rgba(0,0,0,0)');q.addColorStop(.6,color);q.addColorStop(1,'#fff');c.fillStyle=q;c.beginPath();c.arc(0,0,s*.72,-Math.PI/2,Math.PI/2);c.quadraticCurveTo(-s*1.3,s*(.7+.25*Math.sin(k)),-s*2.6,s*.35*Math.sin(k));c.quadraticCurveTo(-s*1.3,-s*(.6+.2*Math.cos(k)),0,-s*.72);c.fill();c.fillStyle='#0b2b2a';for(const y of [-.25,.25]){c.beginPath();c.arc(s*.28,s*y,s*.12,0,TAU);c.fill();}}
function dome(S,g,color,delay,scale){S.effect(1.1,'air',(c,p)=>{const k=p<.16?ease(p/.16)*1.06:1,f=p>.65?1-(p-.65)/.35:1,h=S.chest(g),rx=g.size*.56*scale*k,ry=g.size*.68*scale*k;add(c);c.translate(h.x,h.y);const q=c.createRadialGradient(0,0,rx*.35,0,0,ry);q.addColorStop(0,'rgba(255,255,255,0)');q.addColorStop(.82,color);q.addColorStop(1,'#fff');c.globalAlpha=f*.4;c.fillStyle=q;c.beginPath();c.ellipse(0,0,rx,ry,0,0,TAU);c.fill();c.save();c.clip();c.globalAlpha=f*.22;c.strokeStyle='#fff';c.lineWidth=1.1;const s=g.size*.15;for(let y=-ry;y<ry;y+=s*1.5)for(let x=-rx-(Math.round(y/s/1.5)%2?s*.87:0);x<rx;x+=s*1.73){c.beginPath();for(let i=0;i<=6;i++){const u=i*TAU/6+TAU/12;c[i?'lineTo':'moveTo'](x+Math.cos(u)*s,y+Math.sin(u)*s);}c.stroke();}c.restore();c.globalAlpha=f;c.strokeStyle='#fff';c.lineWidth=3;c.beginPath();c.ellipse(0,0,rx*.93,ry*.93,0,-2.4+p*3,-1.2+p*3);c.stroke();},delay);}
function tongue(S,x,y,size,color,delay,life){const k=Math.random()*9;S.effect(life,'air',(c,p)=>{const h=size*Math.sin(Math.min(1,p*1.3+.12)*Math.PI*.78),w=size*.27*(1-p*.4),s=Math.sin(p*16+k)*size*.11;add(c);c.translate(x,y);for(const [z,col,al] of [[1,'#d8300c',.8],[.74,color,.85],[.42,'#fff0a8',.9]]){c.globalAlpha=al*(1-p*p);c.fillStyle=col;c.beginPath();c.moveTo(-w*z,0);c.bezierCurveTo(-w*z*1.25,-h*z*.5,s*.3,-h*z*.55,s,-h*z);c.bezierCurveTo(w*z*.35,-h*z*.62,w*z*1.3,-h*z*.4,w*z,0);c.quadraticCurveTo(0,w*z*.45,-w*z,0);c.fill();}},delay);}
export function playAbility(scene){(SCENES[scene.spec.scene]||SCENES.cleave)(scene);}
