import {isSeriesLength} from './series-rules.js';
// Sharing must never navigate away from the host's room or leave an empty tab.
export function inviteUrl(code,origin,rounds){
 if(!/^\d{3}$/.test(String(code)))throw new Error('Geçersiz oda kodu.');
 const url=new URL('/',origin);url.searchParams.set('join',code);
 if(isSeriesLength(rounds))url.searchParams.set('rounds',rounds);
 return url.toString();
}
export function createInviteSharer({origin,navigator,notify,showLink,getSeriesLength=()=>null}){
 let busy=false;
 async function copyLink(link){
  try{
   await navigator.clipboard.writeText(link);
   notify('Davet bağlantısı kopyalandı. WhatsApp sohbetine yapıştırabilirsin.');
  }catch{showLink(link);}
 }
 async function run(code,copyOnly){
  if(busy)return;
  busy=true;
  try{
   const rounds=getSeriesLength(code),url=inviteUrl(code,origin,rounds);
   if(copyOnly||typeof navigator.share!=='function'){await copyLink(url);return;}
   try{
    // No awaits before share: retain the click's transient user activation.
    await navigator.share({title:'Hero Auction',text:"⚔️ Hero Auction'da sana meydan okuyorum! "+(isSeriesLength(rounds)?rounds+" tur · ":"")+"Odaya katıl ve 20 krediyle takımını kur:",url});
   }catch(error){
    // Dismissing the share sheet is not a request to copy or navigate.
    if(error?.name!=='AbortError')await copyLink(url);
   }
  }catch(error){notify(error.message);}
  finally{busy=false;}
 }
 return {share:code=>run(code,false),copy:code=>run(code,true)};
}
