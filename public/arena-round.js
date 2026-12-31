// The result and the choice share one arena. Art, score and timing are
// presentation only. The server alone records results and selects each offer.
import {heroSpriteProfile} from './hero-melee-sprites.js';
import {heroPortraitSource} from './hero-rarity.js';

export function roundScore(series,seat){
 return [series.wins?.[seat]||0,series.wins?.[1-seat]||0];
}
export function reviewDelay(series,serverNow,elapsed=0){
 if(series.phase!=='choice')return 2650;
 // Never spend the player's choice clock on a cutscene.
 return Math.min(2650,Math.max(0,series.choiceStartsAt-serverNow-elapsed-700))||0;
}

export function createRoundScene({dialog,winner,heroes,theme,origins=[],onFinish,english=false,reduced=false,resume=false}){
 const canvas=dialog.querySelector('canvas'),skip=dialog.querySelector('.round-skip'),c=canvas.getContext('2d');
 const pick=(tr,en)=>english?en:tr,loss=winner===1,draw=winner===null;
 const title=draw?pick('BERABERLİK','DRAW'):loss?pick('YENİLGİ','DEFEAT'):pick('ZAFER','VICTORY');
 const team=draw?'ARENA':loss?pick('KIRMIZI TAKIM','RED TEAM'):pick('MAVİ TAKIM','BLUE TEAM');
 const W=390,U=754,PI=Math.PI,T=2*PI;
 let frame=0,timer=null,closed=false,series=null,scoreline=null,transition=null,skipped=false;
 const start=performance.now();
 const redraw=()=>{if(!closed&&!frame)frame=requestAnimationFrame(render)};
 function image(url){
  const im=new Image();
  im.onload=redraw;
  if(url)im.src=url;
  return im;
 }
 const ground=['ruins','fjord','savanna'].includes(theme)?theme:'ruins';
 const I={crest:image('/images/lobby-crest.svg'),floor:image('/images/arena-themes/'+ground+'-premium.webp')};
 const art=heroes.map(hero=>{const sheet=heroSpriteProfile(hero)?.src;return {im:image(sheet||heroPortraitSource(hero)),sheet};});
 document.fonts?.load('60px Royal').then(redraw).catch(()=>{});
const clip=x=>Math.min(1,Math.max(0,x)),mix=(a,b,p)=>a+(b-a)*p,smooth=x=>(x=clip(x),x*x*(3-2*x)),s=(t,a,b)=>smooth((t-a)/(b-a)),back=x=>1+2.70158*(clip(x)-1)**3+1.70158*(clip(x)-1)**2,sin=Math.sin,cos=Math.cos;
let seed=309,random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
const dust=Array.from({length:126},()=>[random(),random(),random(),random(),random()]);
const gold='#f8d58a',ink='#0c1722',cream='#fff2d1',pale='#f5f3ef',blue='#7edfff';
const save=(fn,a=1)=>{if(a<=0)return;c.save();c.globalAlpha*=clip(a);fn();c.restore()};
const paint=(fill,stroke,w)=>{if(fill){c.fillStyle=fill;c.fill()}if(stroke){c.strokeStyle=stroke;c.lineWidth=w||1;c.stroke()}};
function box(x,y,w,h,r,fill,stroke,lw){c.beginPath();if(r&&c.roundRect)c.roundRect(x,y,w,h,r);else c.rect(x,y,w,h);paint(fill,stroke,lw)}
function oval(x,y,rx,ry,fill,stroke,lw){c.beginPath();c.ellipse(x,y,Math.max(0,rx),Math.max(0,ry),0,0,T);paint(fill,stroke,lw)}
function poly(points,fill,stroke,lw,open=false){c.beginPath();for(let i=0;i<points.length;i+=2)i?c.lineTo(points[i],points[i+1]):c.moveTo(points[i],points[i+1]);if(!open)c.closePath();paint(fill,stroke,lw)}
const line=(p,col,w)=>poly(p,null,col,w,true);
function grad(x,y,X,Y,...colors){let g=c.createLinearGradient(x,y,X,Y);colors.forEach((q,i)=>g.addColorStop(i/(colors.length-1),q));return g}
const g=(a,b,...cols)=>grad(0,a,0,b,...cols),metal=(a,b)=>g(a,b,'#fff9df','#ffdc85','#c8883b','#ffe9a2'),bar=(x,y,to)=>grad(x,y,to,y,'#a16c3100','#ffd982dd','#b3793b00');
function glow(x,y,r,col,a=1,sy=1){save(()=>{c.translate(x,y);c.scale(1,sy);let gr=c.createRadialGradient(0,0,0,0,0,r);gr.addColorStop(0,col);gr.addColorStop(1,col.slice(0,7)+'00');c.fillStyle=gr;c.fillRect(-r,-r,2*r,2*r)},a)}
function txt(str,x,y,size,color=pale,f='Bold',align='center',limit=390,spacing=0){c.font=f==='Royal'?size+'px Royal, Georgia, serif':'bold '+size+'px '+(f==='LoraB'?'Georgia, serif':'system-ui, sans-serif');c.fillStyle=color;c.textAlign=align;c.textBaseline='middle';c.letterSpacing=spacing+'px';c.fillText(str,x,y,limit);c.letterSpacing='0px'}
function diamond(x,y,r,col,stroke,lw){poly([x,y-r,x+r*.82,y,x,y+r,x-r*.82,y],col,stroke,lw)}
function sparkle(x,y,r,a=1,col='#ffeac1'){save(()=>{glow(x,y,r*1.2,col,.37);poly([x-r,y,x-r*.10,y-r*.1,x,y-r*1.25,x+r*.10,y-r*.1,x+r,y,x+r*.1,y+r*.1,x,y+r*1.25,x-r*.1,y+r*.1],col)},a)}
function crest(x,y,k){if(I.crest.naturalWidth)c.drawImage(I.crest,x-k/2,y-k*.5625,k,k*1.125)}
function decor(y,w){for(const side of [-1,1]){let x=195+side*w;line([195+side*10,y,x,y],bar(195+side*2,y,x),1);diamond(195+side*(w-8),y,2.6,gold)}diamond(195,y,5,gold);diamond(195,y,2.5,ink)}
function shadow(x,y,size){glow(x,y+1,size*.47,'#030509',.94,.26);oval(x,y+1,size*.25,size*.043,'#05070a75')}
function floorRing(x,y,size,k,clr,t){save(()=>{glow(x,y,size*.62,clr,.62,.28);oval(x,y,size*.445,size*.136,null,clr,1.05);oval(x,y,size*.39,size*.114,null,clr+'77',.6);for(let j=0;j<10;j++){let a=j*T/10+t*.7;diamond(x+size*.442*cos(a),y+size*.135*sin(a),j%2?1.2:2.3,clr)}},k)}
const pos=[[45,468,120],[118,514,163],[195,551,197],[273,511,154],[345,466,117]];
const deck=[[42,236,94],[117,236,96],[195,236,102],[273,236,96],[348,236,92]];
function backdrop(t,z,panel){
 let zoom=1+.22*z-.105*panel,dx=35*(z-panel),dy=-11*z+19*panel;
 let w=U*(2/3)*zoom,h=U*zoom;if(I.floor.naturalWidth)c.drawImage(I.floor,(W-w)/2+dx,(U-h)/2+dy,w,h);
 let a=z*.56+panel*.13;box(0,0,W,U,0,'rgba(3,10,20,'+a+')');
 let v=c.createRadialGradient(195,354-135*panel,80,195,345-135*panel,397);v.addColorStop(0,'#151e3100');v.addColorStop(.7,'#07112345');v.addColorStop(1,'#020711ea');box(0,0,W,U,0,v);
 save(()=>{c.globalCompositeOperation='screen';glow(195,352-168*panel,291,'#ebad41',.41);glow(195,276-123*panel,217,'#227bd5',.36);
 for(let j=0;j<19;j++){const a=-1.2+j*.13+sin(t*.29)*.08,r=450,d=.023+.027*cos(j*27),Y=365-158*panel;poly([195,Y,195+sin(a-d)*r,Y-cos(a-d)*r,195+sin(a+d)*r,Y-cos(a+d)*r],g(Y-r,Y,'#f9d99b00','#ffd37820','#f9d99b03'))}
 },z);
 save(()=>{for(let [i,j,k,m] of dust){let x=W*i+9*sin(t*m+5*i),y=((j*U+U*2-t*(8+k*33))%U);let a=(.3+.7*sin(t*m*3+i*52)**2);if(k>.91)sparkle(x,y,1.5+k*2,a*.87);else oval(x,y,.32+.91*k,.4+1.3*k,'rgba(253,211,120,'+a*.92+')')}},.15+z*.85);
}
function banner(t,p){
 const open=s(t,1.55,2.61),a=open*(1-p);if(a<=0)return;
 save(()=>{
 c.translate(195,42-90*(1-open));c.scale(.99+.01*open,1);
 const drop=back((t-1.55)/1.15);
 save(()=>{c.scale(1,Math.max(.005,drop));
 for(const j of [-1,1])save(()=>{c.scale(j,1);poly([68,24,124,24,117,226,94,191,70,245],g(33,240,'#143860','#152f4c','#081421'),'#996f32',1.25);line([118,32,112,208,94,182,77,215],gold,.65);diamond(97,78,15,'#947644');diamond(97,78,12,'#19324a')});
 let cloth=loss?grad(-84,0,85,0,'#321323','#81243c','#53182d','#983b42','#441729'):grad(-84,0,85,0,'#101e34','#204477','#132f55','#1b4277','#102d57','#183157','#10203b');
 poly([-84,16,84,16,84,249,0,308,-84,249],cloth,'#ffe59e',1.7);
 line([-78,17,-78,246,0,298,78,246,78,17],gold,.8);
 for(let i=0;i<15;i++){let x=-74+i*10;box(x,23,5,224,0,g(22,243,'#ffffff05','#ffd48200','#ebc88704'))}
 for(let j of [-1,1])save(()=>{c.scale(j,1);line([18,279,68,244,68,47,47,47,68,67],gold,.8);diamond(68,234,5,gold);diamond(69,49,4,gold)});
 oval(0,85,39,39,'#07182a77','#d4ad60',1.1);oval(0,85,34,34,null,'#ffd27090',.7);crest(0,85,50);
 },open);
 box(-144,14,288,6,2,metal(13,21));for(let j of [-1,1]){diamond(j*148,17,10,metal(8,26),'#ab6f33',1);diamond(j*148,17,4,ink);for(let x of [75,63,115])box(j*x-3,11,6,12,1,metal(9,24))}
 },a);
 const show=s(t,2.29,2.74)*(1-s(t,4.0,4.52));
 save(()=>{
  glow(195,233,196,'#030813',1,.62);
  box(0,188,W,100,0,grad(0,0,W,0,'#0a101800','#0b1828df','#081931ea','#0b1828df','#0a101800'));
  for(let j of [-1,1])save(()=>{c.translate(195,241);c.scale(j,1);for(let f=0;f<5;f++)poly([100,2+f*4,125+f*3,-5+f*6,178-f*9,-30+f*14,148-f*7,-5+f*11],metal(-28,34),'#231b11',.5)});
  line([6,189,384,189],bar(6,0,384),1);line([12,278,378,278],bar(12,0,378),1);
  txt(team,195,176,11,cream,'Bold','center',192,2.6);
  save(()=>{let m=1+(1-s(t,2.15,2.78))*.44;c.translate(195,235);c.scale(m,m);c.shadowColor='#08070b';c.shadowBlur=12;c.shadowOffsetY=3;txt(title,0,3,60,'#633311','Royal','center',224,3.2);txt(title,0,0,60,metal(-22,20),'Royal','center',224,3.2)});
  const k=s(t,2.36,3.45);if(k<1)sparkle(80+233*k,214,18,sin(k*PI));
  decor(279,125);
 },show)
}
function score(t,p){
 if(!scoreline)return;let q=s(t,2.58,3.18);save(()=>{
 let y=mix(324,46,p)+10*(1-q);
 save(()=>{c.translate(195,y);box(-111,-24,222,48,20,grad(-112,0,114,0,'#133353','#0a1528','#220f1ae6'),'#ad915a',.9);txt(pick('SERİ SKORU','SERIES SCORE'),0,-14,8.1,cream,'Bold','center',88,1.5);txt(pick('MAVİ','BLUE'),-77,2,10,blue,'Bold','center',60,1.3);txt(pick('KIRMIZI','RED'),75,2,10,'#fe9a98','Bold','center',64,1);
 txt(String(Math.max(0,scoreline[0]-(t<2.9&&winner===0?1:0))),-23,6,23+(1-s(t,2.91,3.4))*7,blue,'LoraB');txt(String(Math.max(0,scoreline[1]-(t<2.9&&winner===1?1:0))),23,6,23,'#ffaaa0','LoraB');diamond(0,6,3,gold);
 if(!draw&&t>2.9&&t<3.5)sparkle(loss?32:-12,1,13,sin(PI*(t-2.9)/.6));})
 },q)
}

 // Follow the actual positions from the last strike, then lift the party
 // into formation. When red wins, dissolve their line into the local deck.
 function field(t,p){
  for(const i of [0,4,1,3,2]){
   const asset=art[i];if(!asset)continue;
   const {im,sheet}=asset,[x,y,size]=pos[i],origin=origins[i];
   const m=s(t,1.53+.05*Math.abs(i-2),2.83+.06*Math.abs(i-2));
   const X=mix(mix(origin?.x??x,x,m),deck[i][0],p);
   const Y=mix(mix(origin?.y??y,y,m),deck[i][1],p);
   const scale=mix(mix(90,size,m),deck[i][2],p);
   save(()=>{
    glow(X,Y-scale*.37,scale*.72,'#ffb854',.55*m*(1-p));
    shadow(X,Y,scale);floorRing(X,Y,scale,.5+.34*m,'#f6c978',t);
    c.translate(X,Y-(reduced?0:2*sin(t*2.2+i*2.2)));
    if(im.naturalWidth){
     if(sheet){
      if(m>.5?i>2:loss)c.scale(-1,1);
      c.drawImage(im,0,0,im.naturalWidth/3,im.naturalHeight/2,-scale/2,-scale*.965,scale,scale);
     }else c.drawImage(im,-scale*.32,-scale*.9,scale*.64,scale*.88);
    }else txt(heroes[i].name,0,-20,11,cream,'Bold','center',70);
   },(origin?.dead?m:1)*(1-s(p,loss ? .12 : .64,1)));
  }
 }
 function render(now){
  frame=0;
  if(closed||!c)return;
  const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
  const ratio=Math.min(2,devicePixelRatio||1,1350/h);
  const cw=Math.round(w*ratio),ch=Math.round(h*ratio);
  if(canvas.width!==cw||canvas.height!==ch){canvas.width=cw;canvas.height=ch;}
  c.setTransform(cw/W,0,0,ch/U,0,0);
  const p=transition===null?0:skipped||reduced||resume?1:s(now,transition,transition+660);
  const t=reduced?3.7:Math.min(3.95,1.53+(now-start)/1000)+p;
  box(0,0,W,U,0,'#0a121d');
  backdrop(t,s(t,1.53,2.72),p);
  if(p<1){
   banner(t,p);
   save(()=>score(t,p),1-s(p,.68,1));
   field(t,p);
   save(()=>{
    const caption=draw?pick('TUR BERABERE','ROUND DRAWN'):loss?pick('RAKİP KAZANDI','OPPONENT WINS'):
     series?.phase==='done'&&series.length>1?pick('SERİ SENİN','SERIES WON'):
     series?.battles===1&&series.length>1?pick('İLK TUR SENİN','FIRST ROUND WON'):pick('ZAFER SENİN','YOU WIN');
    glow(195,585,165,'#02090e',.85,.42);
    txt(caption,195,601,13.6,cream,'Bold','center',310,2.8);decor(628,87);
   },s(t,2.97,3.51)*(1-p));
  }
  if(!reduced&&p<1&&(transition!==null||now-start<3000))redraw();
 }
 function close(){
  if(closed)return;
  closed=true;
  clearTimeout(timer);cancelAnimationFrame(frame);
  window.removeEventListener('resize',redraw);
  dialog.oncancel=null;skip.onclick=null;
  dialog.close?.();dialog.hidden=true;dialog.removeAttribute('open');
 }
 function proceed(){
  if(closed||transition!==null)return;
  clearTimeout(timer);
  if(!dialog.querySelector('.series-choice')){close();onFinish?.();return;}
  transition=performance.now();
  skip.hidden=true;
  dialog.dataset.phase='choice';
  dialog.setAttribute('aria-label',pick('Tur hazırlığı','Prepare for the next battle'));
  if(skipped||resume||reduced)dialog.dataset.instant='true';
  dialog.querySelector('.series-tab')?.focus({preventScroll:true});
  redraw();
 }
 function plan(delay){
  clearTimeout(timer);
  timer=setTimeout(proceed,Math.max(0,start+delay-performance.now()));
 }
 dialog.hidden=false;dialog.dataset.phase='reveal';
 dialog.dataset.instant=String(resume||reduced);
 dialog.style.setProperty('--round-ground','url("'+I.floor.src+'")');
 dialog.setAttribute('aria-label',title+' · '+team);
 skip.textContent=pick('Devam →','Continue →');skip.hidden=false;
 skip.onclick=()=>{skipped=true;proceed()};
 dialog.oncancel=event=>{event.preventDefault();if(transition===null)skip.click()};
 if(dialog.showModal)dialog.showModal();else dialog.setAttribute('open','');
 window.addEventListener('resize',redraw);
 redraw();plan(resume||!c?0:reduced?900:2650);
 return {
  close,get closed(){return closed},
  setScore(value,seat){
   series=value;
   if(value?.length>1)scoreline=roundScore(value,seat);
   redraw();
  },
  ready(value,serverNow){
   if(closed||transition!==null||value.phase!=='choice')return;
   const allowance=reviewDelay(value,serverNow);
   if(!allowance||value.chosen||resume||reduced){skipped=true;proceed();}
   else plan(Math.min(2650,performance.now()-start+allowance));
  }
 };
}
