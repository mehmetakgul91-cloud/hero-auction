// The bond table, opened from the small "Bağlar" button on the auction card.
// It is rebuilt from the latest room snapshot every time it opens, so it never
// shows an older team than the one on screen.
import {bondMatrixMarkup} from '/team-bonds.js';

export function installBondMatrixDialog({document,getRoom}){
 let dialog=null;
 const english=()=>document.documentElement.lang==='en';
 function build(){
  dialog=document.createElement('dialog');dialog.className='bond-matrix-dialog';dialog.setAttribute('aria-labelledby','bond-matrix-title');
  dialog.addEventListener('click',event=>{
   if(event.target.closest?.('[data-bond-close]')){dialog.close();return;}
   if(event.target!==dialog)return;
   const rect=dialog.getBoundingClientRect();
   if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom)dialog.close();
  });
  document.body.append(dialog);
 }
 function render(){
  const r=getRoom(),en=english(),language=en?'en':'tr',seat=r?.me===1?1:0,players=r?.players||[];
  const own=players[seat]?.team||[],rival=players[1-seat]?.team||[];
  dialog.innerHTML=`<div class="bond-matrix-head"><h2 id="bond-matrix-title">${en?'Team bonds':'Takım bağları'}</h2><button type="button" class="bond-matrix-close" data-bond-close aria-label="${en?'Close':'Kapat'}">✕</button></div><p class="bond-matrix-intro">${en?'Heroes of one lineage form a bond. Most bonds need 2 heroes; strong bonds need 3 for the full bonus. Every extra hero of the lineage makes the bond stronger, up to 5.':'Aynı soydan kahramanlar bağ kurar. Çoğu bağ 2 kahramanla tamamlanır; güçlü bağlar tam bonus için 3 kahraman ister. Aynı soydan her ek kahraman bağı 5 kahramana kadar güçlendirir.'}</p><div class="bond-matrix-scroll">${bondMatrixMarkup(own,rival,{language,card:r?.phase==='auction'?r.card:null})}</div>`;
 }
 function open(){
  if(!dialog)build();
  render();
  if(!dialog.open)dialog.showModal();
  dialog.querySelector('tr.is-offered')?.scrollIntoView?.({block:'nearest'});
  dialog.querySelector('[data-bond-close]')?.focus({preventScroll:true});
 }
 document.addEventListener('click',event=>{if(event.target.closest?.('[data-bond-info]')){event.preventDefault();open();}});
 return {open,close:()=>dialog?.close()};
}
