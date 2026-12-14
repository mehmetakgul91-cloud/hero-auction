import {writeFileSync} from 'node:fs';
import {createRewardedPreview} from './rewarded-ad-preview-core.mjs';
const html=`<!doctype html>
<html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Hero Auction • Altın reklamı önizlemesi</title>
<style>
:root{font:16px/1.5 system-ui;color:#f6edda;background:#101820;color-scheme:dark}*{box-sizing:border-box}body{margin:0;padding:clamp(15px,5vw,50px);min-height:100vh;background:radial-gradient(ellipse at top,#283943,#101820 66%)}main{max-width:640px;margin:auto}.bar{display:flex;justify-content:space-between;gap:10px;align-items:center;color:#dac49a;font-weight:700;font-size:13px;letter-spacing:.07em}.pill{background:#283640;border:1px solid #586473;border-radius:18px;padding:5px 10px;white-space:nowrap}.card{margin-top:26px;background:#18232c;border:1px solid #52606c;border-radius:20px;padding:clamp(20px,6vw,38px);box-shadow:0 20px 40px #0004}h1{font:700 clamp(27px,7vw,43px)/1.12 Georgia;margin:8px 0 10px}h2{margin-top:0}.eyebrow{color:#efcb80;text-transform:uppercase;font-size:12px;font-weight:800;letter-spacing:.12em}p{color:#d1d8df}strong{color:#ffe2a1}button{font:700 16px system-ui;background:#efcb80;color:#171b1f;border:0;border-radius:10px;padding:12px 17px;min-height:46px;cursor:pointer}button:focus-visible{outline:3px solid #a8dfff;outline-offset:4px}button[disabled]{opacity:.47;cursor:default}.secondary{background:#283640;color:#fff;border:1px solid #667686}.controls{display:flex;gap:8px;flex-wrap:wrap}dialog{border-radius:16px;border:1px solid #6d7880;padding:24px;max-width:min(92vw,430px);background:#18232c;color:#fff}dialog::backdrop{background:#000b}footer{font-size:13px;color:#b7c4cf;margin-top:18px}
</style></head><body><main><div class="bar"><span>HERO AUCTION / MAĞAZA</span><span class="pill">TEST SÜRÜMÜ</span></div>
<section class="card"><span class="eyebrow">İsteğe bağlı ödül</span><h1>Reklam izle, 100 altın kazan</h1><p>Reklamı tamamladığında <strong>100 altın</strong> alırsın. Erken kapatırsan ödül verilmez.</p>
<p><strong id="balance">0</strong> test altını · <strong id="left">5</strong> izleme hakkı</p><div class="controls"><button id="request">Reklamı kontrol et</button><button id="noFill" class="secondary">Reklam bulunmazsa</button></div><p id="feedback" role="status"></p></section>
<footer>Bu bir önizlemedir. Gerçek reklam göstermez, oyun hesabına veya canlı cüzdana bağlanmaz.</footer></main>
<dialog id="dialog"><h2 id="heading"></h2><p id="details"></p><div class="controls"><button id="confirm"></button><button id="dismiss" class="secondary"></button></div></dialog>
<script>
const createRewardedPreview=${createRewardedPreview.toString()};
const $=id=>document.getElementById(id);
const dialog=$('dialog');let controls, noFill=false, finish, skip;
const api=createRewardedPreview({adBreak(config){
 if(noFill){noFill=false;config.adBreakDone({breakStatus:'noAdPreloaded'});return;}
 config.beforeReward(()=>{finish=()=>{config.adViewed();config.afterAd();config.adBreakDone()};skip=()=>{config.adDismissed();config.afterAd();config.adBreakDone()};config.beforeAd();});
},onChange:render});
function render(s){
 $('balance').textContent=String(s.gold);$('left').textContent=String(s.remaining);
 const busy=['checking','offer','starting','playing','watched'].includes(s.state);
 $('request').disabled=busy||!s.remaining;$('noFill').disabled=$('request').disabled;
 const msg={unavailable:'Şu anda reklam yok. Altın verilmedi.',earned:'Test ödülü eklendi: +100 altın.',skipped:'Reklam erken kapanınca ödül verilmez.'};
 $('feedback').textContent=msg[s.state]||'';
 if(s.state==='offer'||s.state==='playing'){
  const play=s.state==='playing';
  $('heading').textContent=play?'Reklam oynatılıyor (simülasyon)':'Ödüllü reklamı aç?';
  $('details').textContent=play?'İki sonuçtan birini deneyebilirsin.':'Tamamını izlersen 100 test altını alırsın.';
  $('confirm').textContent=play?'Tamamlandı':'İzle';$('dismiss').textContent=play?'Erken kapat':'Vazgeç';
  $('confirm').onclick=play?finish:api.accept;$('dismiss').onclick=play?skip:api.decline;
  if(!dialog.open)dialog.showModal();
 }else if(s.state!=='watched'&&dialog.open)dialog.close();
}
dialog.addEventListener('cancel',e=>{e.preventDefault();if(api.snapshot().state==='playing')skip();else api.decline()});
$('request').onclick=()=>api.request();$('noFill').onclick=()=>{noFill=true;api.request()};render(api.snapshot());
</script></body></html>`;
writeFileSync(process.argv[2]??'Hero-Auction-Odullu-Reklam-Onizleme.html',html);
