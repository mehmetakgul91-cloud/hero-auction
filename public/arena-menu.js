// On the fitted battle screen the top row (leave match, friend, sound) folds
// into one small menu button beside the score, so the arena gets that height.
// Reactions stay one tap away. Room status messages stay visible on their own.
// Outside the fitted screen the panel uses display:contents and nothing moves.
export function mountArenaMenu({document=globalThis.document}={}){
 const nav=document?.querySelector('.arena-room-nav');
 if(!nav||nav.querySelector('.arena-menu-toggle'))return null;
 const english=()=>document.documentElement.lang==='en';
 const toggle=document.createElement('button');
 toggle.type='button';toggle.className='arena-menu-toggle';toggle.id='arena-menu-toggle';
 toggle.setAttribute('aria-controls','arena-menu-panel');
 const panel=document.createElement('div');
 panel.className='arena-menu-panel';panel.id='arena-menu-panel';
 for(const node of [nav.querySelector('.arena-home-link'),document.getElementById('arena-friend-opponent'),document.getElementById('arena-music-toggle')])if(node)panel.append(node);
 nav.prepend(toggle);toggle.after(panel);
 function set(open){
  nav.classList.toggle('arena-menu-open',open);
  toggle.setAttribute('aria-expanded',String(open));
  toggle.textContent=open?'✕':'☰';
  const label=open?(english()?'Close menu':'Menüyü kapat'):(english()?'Menu: leave match, friend, sound':'Menü: maçtan ayrıl, arkadaş, ses');
  toggle.setAttribute('aria-label',label);toggle.title=label;
 }
 const open=()=>nav.classList.contains('arena-menu-open');
 toggle.addEventListener('click',()=>set(!open()));
 document.addEventListener('pointerdown',event=>{if(open()&&!nav.contains(event.target))set(false);});
 document.addEventListener('keydown',event=>{if(event.key==='Escape'&&open()){set(false);toggle.focus?.();}});
 set(false);
 return {toggle,panel,set,get open(){return open();}};
}
