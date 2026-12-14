import {writeFileSync} from 'node:fs';
import {createRewardedPreview,createMatchDoublePreview,createShopRewardPreview} from './rewarded-ad-preview-core.mjs';
const html=`<!doctype html>
<html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Hero Auction • Altın reklamı önizlemesi</title>
<style>
:root{font:16px/1.5 system-ui;color:#f6edda;background:#101820;color-scheme:dark}*{box-sizing:border-box}body{margin:0;padding:clamp(15px,5vw,50px);min-height:100vh;background:radial-gradient(ellipse at top,#283943,#101820 66%)}main{max-width:640px;margin:auto}.bar{display:flex;justify-content:space-between;gap:10px;align-items:center;color:#dac49a;font-weight:700;font-size:13px;letter-spacing:.07em}.pill{background:#283640;border:1px solid #586473;border-radius:18px;padding:5px 10px;white-space:nowrap}.card{margin-top:26px;background:#18232c;border:1px solid #52606c;border-radius:20px;padding:clamp(20px,6vw,38px);box-shadow:0 20px 40px #0004}h1{font:700 clamp(27px,7vw,43px)/1.12 Georgia;margin:8px 0 10px}h2{margin-top:0}.eyebrow{color:#efcb80;text-transform:uppercase;font-size:12px;font-weight:800;letter-spacing:.12em}p{color:#d1d8df}strong{color:#ffe2a1}button{font:700 16px system-ui;background:#efcb80;color:#171b1f;border:0;border-radius:10px;padding:12px 17px;min-height:46px;cursor:pointer}button:focus-visible{outline:3px solid #a8dfff;outline-offset:4px}button[disabled]{opacity:.47;cursor:default}.secondary{background:#283640;color:#fff;border:1px solid #667686}.controls{display:flex;gap:8px;flex-wrap:wrap}dialog{border-radius:16px;border:1px solid #6d7880;padding:24px;max-width:min(92vw,430px);background:#18232c;color:#fff}dialog::backdrop{background:#000b}footer{font-size:13px;color:#b7c4cf;margin-top:18px}
</style></head><body><main><div class="bar"><span>HERO AUCTION / MAĞAZA</span><span class="pill">TEST SÜRÜMÜ</span></div>
<section class="card"><span class="eyebrow">İsteğe bağlı ödül</span><h1>Reklam izle, 250 altın kazan</h1><p>Reklamı tamamladığında <strong>250 altın</strong> alırsın. Erken kapatırsan ödül verilmez.</p><p>Ek ödül şansı: <strong>%10 +10 büyü tozu</strong> veya <strong>%2 +1 elmas</strong>. %88 yalnızca altın. Bir reklamda en fazla bir ek ödül.</p>
<p><strong id="balance">0</strong> test altını · <strong id="shop-dust">0</strong> büyü tozu · <strong id="shop-diamonds">0</strong> elmas · <strong id="left">5</strong> izleme hakkı</p><div class="controls"><button id="request">Reklamı kontrol et</button><button id="noFill" class="secondary">Reklam bulunmazsa</button></div><p id="feedback" role="status"></p></section>
<section class="card"><span class="eyebrow">Maç sonucu • Örnek galibiyet</span><h1>Ödülünü ikiye katla</h1><p>Bu bir örnek maç. Reklamı tamamlarsan maçta kazanılan üç ödül de ikiye katlanır.</p><p>Bu maçın ödülü: <strong id="match-gold">120</strong> altın · <strong id="match-dust">4</strong> büyü tozu · <strong id="match-diamonds">1</strong> elmas</p><div class="controls"><button id="match-request">Reklam izle · Ödülü 2× yap</button></div><p id="match-feedback" role="status"></p></section><footer>Bu bir önizlemedir. Gerçek reklam göstermez, oyun hesabına veya canlı cüzdana bağlanmaz.</footer></main>
<dialog id="dialog"><h2 id="heading"></h2><p id="details"></p><div class="controls"><button id="confirm"></button><button id="dismiss" class="secondary"></button></div></dialog>
<script>
const createRewardedPreview=${createRewardedPreview.toString()};
const createMatchDoublePreview=${createMatchDoublePreview.toString()};
const createShopRewardPreview=${createShopRewardPreview.toString()};
const $=id=>document.getElementById(id);
const dialog=$('dialog');let noFill=false, finish, skip, active=null;
function mockAdBreak(config) {
 if(noFill){noFill=false;config.adBreakDone({breakStatus:'noAdPreloaded'});return;}
 config.beforeReward(()=>{finish=()=>{config.adViewed();config.afterAd();config.adBreakDone()};skip=()=>{config.adDismissed();config.afterAd();config.adBreakDone()};config.beforeAd();});
}
const shop=createShopRewardPreview({adBreak:mockAdBreak,onChange:render});
const match=createMatchDoublePreview({rewards:{gold:120,dust:4,diamonds:1},adBreak:mockAdBreak,onChange:render});
function render(){
 const a=shop.snapshot(),b=match.snapshot(),s=active?.snapshot();
 $('balance').textContent=String(a.gold);$('shop-dust').textContent=String(a.dust);$('shop-diamonds').textContent=String(a.diamonds);$('left').textContent=String(a.remaining);$('match-gold').textContent=String(b.total.gold);$('match-dust').textContent=String(b.total.dust);$('match-diamonds').textContent=String(b.total.diamonds);
 const busy=Boolean(active&&['checking','offer','starting','playing','watched'].includes(s?.state));
 $('request').disabled=busy||!a.remaining;$('noFill').disabled=$('request').disabled;
 $('match-request').disabled=busy||!b.remaining;
 const msg={unavailable:'Şu anda reklam yok. Ek altın verilmedi.',earned:'Test ödülü eklendi: +250 altın.',skipped:'Reklam erken kapanınca ek ödül verilmez.'};
 $('feedback').textContent=(msg[a.state]||'')+(a.state==='earned'?(a.lastBonus==='diamond'?' Ayrıca +1 elmas.':a.lastBonus==='dust'?' Ayrıca +10 büyü tozu.':''):'');
 $('match-feedback').textContent=b.state==='earned'?'Ödüller ikiye katlandı.':b.state==='skipped'||b.state==='unavailable'?'Normal maç ödüllerin sende kaldı.':'';
 if(s?.state==='offer'||s?.state==='playing'){
  const play=s.state==='playing',isMatch=active===match;
  $('heading').textContent=play?'Reklam oynatılıyor (simülasyon)':isMatch?'Maç ödülünü ikiye katla?':'Ödüllü reklamı aç?';
  $('details').textContent=play?'İki sonuçtan birini deneyebilirsin.':isMatch?'Altın, büyü tozu ve elmas ödüllerin ikiye katlanır.':'Tamamını izlersen 250 test altını alırsın. Ayrıca %10 ihtimalle 10 büyü tozu veya %2 ihtimalle 1 elmas çıkar. %88 ihtimalle ek ödül çıkmaz.';
  $('confirm').textContent=play?'Tamamlandı':'İzle';$('dismiss').textContent=play?'Erken kapat':'Vazgeç';
  $('confirm').onclick=play?finish:active.accept;$('dismiss').onclick=play?skip:active.decline;
  if(!dialog.open)dialog.showModal();
 }else if(s?.state!=='watched'&&dialog.open)dialog.close();
}
dialog.addEventListener('cancel',e=>{e.preventDefault();if(active?.snapshot().state==='playing')skip();else active?.decline()});
function open(which,fill=true){active=which;noFill=!fill;which.request()}
$('request').onclick=()=>open(shop);$('noFill').onclick=()=>open(shop,false);$('match-request').onclick=()=>open(match);render();
</script></body></html>`;
writeFileSync(process.argv[2]??'Hero-Auction-Odullu-Reklam-Onizleme.html',html);
