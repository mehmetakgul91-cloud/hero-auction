// Words over the battle scene: special names, the final blow and the triumph.
// Movement, camera and spells live in arena-stage.js.
export function showSpecialBanner({arena,effects,side=0,heroName='',skillName='',ms=840}){
 if(!arena||!effects||!(ms>0))return;
 const doc=arena.ownerDocument,banner=doc.createElement('span');
 banner.className='arena-special-banner '+(side?'is-red':'is-blue');banner.setAttribute('aria-hidden','true');banner.style.setProperty('--special-ms',(ms+420)+'ms');
 for(const [tag,text] of [['small',heroName],['strong',skillName]]){const line=doc.createElement(tag);line.textContent=text;banner.append(line);}
 effects.node(banner,arena,ms+440);
}
export const FINALE_BLOW_MS=2100,FINALE_TOTAL_MS=4000;
// Runs only after the server result is final and before the podium, so it can
// never move two clients apart. onDone always fires, including on clear().
export function createArenaFinale({arena,setTimer=setTimeout,clearTimer=clearTimeout}){
 let timers=[],nodes=[],active=false,done=null;
 function clear(){
  timers.forEach(clearTimer);timers=[];nodes.forEach(n=>n.remove());nodes=[];active=false;
  const finished=done;done=null;finished?.();
 }
 function stage(className,text){
  const doc=arena.ownerDocument,node=doc.createElement('div');node.className='arena-stage '+className;node.setAttribute('aria-hidden','true');
  for(const [tag,value] of text){if(!value)continue;const line=doc.createElement(tag);line.textContent=value;node.append(line);}
  arena.append(node);nodes.push(node);return node;
 }
 function play({blow=true,winner,label='',strike='',victory='',team='',confetti=true,onVictory=()=>{},onDone=null}){
  if(active||!arena?.isConnected)return false;
  clear();active=true;done=onDone;
  if(blow)timers.push(setTimer(()=>stage('arena-blow',[['strong',label],['span',strike]]),60));
  timers.push(setTimer(()=>{
   if(winner!==0&&winner!==1)return;
   if(victory){
    const scene=stage('arena-triumph '+(winner?'is-red':'is-blue'),[['strong',victory],['span',team]]);
    if(confetti)for(let i=0;i<26;i++){const spark=arena.ownerDocument.createElement('i');for(const [k,v] of [['--x',(i*37%100)+'%'],['--d',(i*83%700)+'ms'],['--r',(i*67%360)+'deg'],['--s',(6+i*29%8)+'px']])spark.style.setProperty(k,v);scene.append(spark);}
   }
   onVictory();
  },blow?FINALE_BLOW_MS-150:100));
  timers.push(setTimer(()=>{const finished=done;done=null;finished?.();},victory?(blow?FINALE_TOTAL_MS:1900):(blow?FINALE_BLOW_MS:100)));
  return true;
 }
 return {play,clear};
}
