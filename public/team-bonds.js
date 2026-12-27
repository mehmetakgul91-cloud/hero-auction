// Team bonds: heroes of one lineage strengthen each other. Shared by the
// server (authoritative, applied once before a NEW battle) and the browser
// (labels only). Client values are never read by a battle.
const e='original:expansion-';
const members={
 frost:['original:04','original:11','original:15',e+'18',e+'21',e+'28',e+'36'],
 ember:['original:01','original:03','original:07',e+'02',e+'05',e+'16',e+'32'],
 light:['original:06',e+'06',e+'07',e+'17',e+'24',e+'31',e+'34'],
 shadow:['original:05','original:09','original:12',e+'11',e+'12',e+'19',e+'26',e+'30',e+'33'],
 sky:['original:14',e+'01',e+'08',e+'13',e+'23',e+'29',e+'35'],
 wild:['original:08','original:13',e+'14',e+'15',e+'20',e+'25'],
 steel:['original:02','original:10',e+'03',e+'04',e+'10',e+'22',e+'27']
};
// size: heroes needed for the full bonus. Light bonds (size 2) give their full
// bonus with two heroes. Strong bonds (size 3) give a small bonus with two and
// the full bonus with three. Every further hero of the same lineage makes the
// bond stronger, up to a whole team of five.
// rates: the bonus with [2, 3, 4, 5] heroes of the lineage.
export const MAX_BOND_COUNT=5;
export const TEAM_BONDS=Object.freeze({
 frost:{size:2,icon:'❄️',color:'#5cb8e8',tr:'Buz',en:'Frost',effect:'enemyAttack',rates:[.08,.11,.14,.17],text:{tr:'Rakip saldırısı −%{0}',en:'Enemy attack −{0}%'}},
 ember:{size:2,icon:'🔥',color:'#e8743a',tr:'Kor',en:'Ember',effect:'attack',rates:[.08,.11,.14,.17],text:{tr:'Takım saldırısı +%{0}',en:'Team attack +{0}%'}},
 light:{size:2,icon:'☀️',color:'#d9a72c',tr:'Işık',en:'Light',effect:'maxHp',rates:[.11,.15,.19,.23],text:{tr:'Takım canı +%{0}',en:'Team health +{0}%'}},
 shadow:{size:2,icon:'🌙',color:'#8d62d9',tr:'Gölge',en:'Shadow',effect:'members',rates:[.06,.08,.10,.12],text:{tr:'Gölge kahramanlarının saldırısı ve hızı +%{0}',en:'Shadow heroes: attack and speed +{0}%'}},
 sky:{size:3,icon:'⚡',color:'#4f7fe0',tr:'Gök',en:'Sky',effect:'enemyDefense',rates:[.04,.16,.21,.26],text:{tr:'Rakip savunması −%{0}',en:'Enemy defense −{0}%'}},
 wild:{size:3,icon:'🌿',color:'#4fa04a',tr:'Doğa',en:'Wild',effect:'shield',rates:[.03,.13,.17,.21],text:{tr:'Takım, canının %{0} kadarı kalkanla başlar',en:'Team starts with a shield worth {0}% of health'}},
 steel:{size:3,icon:'⚔️',color:'#7d8a9c',tr:'Çelik',en:'Steel',effect:'defense',rates:[.04,.16,.21,.26],text:{tr:'Takım savunması +%{0}',en:'Team defense +{0}%'}}
});
// A commander strengthens the bond of its own lineage.
export const COMMANDER_BONDS=Object.freeze({attack:'ember',defense:'steel',magic:'sky',support:'light'});
export const COMMANDER_BOND_BOOST=1.25;
export const BOND_IDS=Object.freeze(Object.keys(TEAM_BONDS));
const byHero=new Map(Object.entries(members).flatMap(([bond,ids])=>ids.map(id=>[id,bond])));
export const heroBond=id=>byHero.get(String(id||'').toLowerCase())||null;
// Auction snapshots carry the public hero name but no ID.
const idByName=new Map(Object.entries({"Obsidyen Muhafız":"01","Demir Sur":"02","Kaya Titanı":"03","Buz Kalesi":"04","Gölge Suikastçı":"05","Altın Muhafız":"06","Alev Zırhı":"07","Kadim Koruyucu":"08","Morvan":"09","Brunn":"10","Drogar":"11","Vandra":"12","Eloren":"13","Kael":"14","Seraphine":"15","Yıldırım Hükümdarı":"expansion-01","Kum Hançeri":"expansion-02","Kuzey Baltası":"expansion-03","Kızıl Düellocu":"expansion-04","Fener Şifacısı":"expansion-05","Çan Muhafızı":"expansion-06","Şafak Azizesi":"expansion-07","Ay Cadısı":"expansion-08","Kara Siper":"expansion-10","Ruh Dokuyucu":"expansion-11","Kuzgun Hançer":"expansion-12","Astral Kâhin":"expansion-13","Sis Bilgesi":"expansion-14","Kök Dervişi":"expansion-15","Güneş Mızrağı":"expansion-16","Işık Serafı":"expansion-17","Buz Gölgesi":"expansion-18","Gece Orağı":"expansion-19","Zehir Sarmaşığı":"expansion-20","Kristal Şifacı":"expansion-21","Demir Düellocu":"expansion-22","Fırtına Çağıran":"expansion-23","Altın Ozan":"expansion-24","Kadim Meşe":"expansion-25","Mor Hilal":"expansion-26","Taş Yumruk":"expansion-27","Kış Kraliçesi":"expansion-28","Gök Çekici":"expansion-29","Mor Gölge":"expansion-30","Sancak Bekçisi":"expansion-31","Kül Bıçağı":"expansion-32","Kan Büyücüsü":"expansion-33","Ay Rahibesi":"expansion-34","Yıldız Kraliçesi":"expansion-35","Kristal Fırtına":"expansion-36"}).map(([name,id])=>[name,'original:'+id]));
const bondOf=hero=>heroBond(hero?.id)||heroBond(idByName.get(hero?.name));
export function countBonds(team=[]){
 const counts={};for(const hero of team){const bond=bondOf(hero);if(bond)counts[bond]=(counts[bond]||0)+1;}return counts;
}
export const bondSize=id=>TEAM_BONDS[id]?.size||3;
// 0: no bonus, 1: small bonus (strong bonds only), 2: full bonus.
export function bondTier(id,count=0){
 return count>=bondSize(id)?2:count>=2?1:0;
}
// The bonus a lineage gives with `count` heroes (0 below two).
export function bondRate(id,count=0){
 const rates=TEAM_BONDS[id]?.rates;if(!rates||count<2)return 0;
 return rates[Math.min(count,MAX_BOND_COUNT)-2];
}
// How many heroes past the full bonus, each one making the bond stronger.
export const bondExtra=(id,count=0)=>Math.max(0,Math.min(count,MAX_BOND_COUNT)-bondSize(id));
export function activeBonds(team=[]){
 const counts=countBonds(team);
 return BOND_IDS.filter(id=>bondTier(id,counts[id])).map(id=>{const count=Math.min(counts[id],MAX_BOND_COUNT);return {id,count,tier:bondTier(id,count),rate:bondRate(id,count)};});
}
const percentOf=(rate,lang,boosted)=>String(Math.round(rate*(boosted?COMMANDER_BOND_BOOST:1)*1000)/10).replace('.',lang==='tr'?',':'.');
// The bond's effect with `count` heroes.
export function bondTextAt(id,count,language='tr',boosted=false){
 const bond=TEAM_BONDS[id],lang=language==='en'?'en':'tr';
 return bond.text[lang].replace('{0}',percentOf(bondRate(id,count),lang,boosted));
}
// tier 1: the small bonus (two heroes), tier 2: the full bonus (size heroes).
export const bondText=(id,tier,language='tr',boosted=false)=>bondTextAt(id,tier===1?2:bondSize(id),language,boosted);
// Short value for a chip: "%11" in Turkish, "11%" in English.
export function bondPercent(id,count,language='tr',boosted=false){
 const lang=language==='en'?'en':'tr',value=percentOf(bondRate(id,count),lang,boosted);
 return lang==='tr'?'%'+value:value+'%';
}
// "1/2" while a bond is not full yet; the bonus once it works in full.
export function bondCountLabel(id,count=0,language='tr',boosted=false){
 return count>=bondSize(id)?bondPercent(id,count,language,boosted):count+'/'+bondSize(id);
}
// Every step of a bond: "2: %8 · 3: %11 · 4: %14 · 5: %17". The current
// count is wrapped in <b> when markup is asked for.
export function bondLadderText(id,{language='tr',count=0,markup=false,boosted=false}={}){
 const steps=[];for(let n=2;n<=MAX_BOND_COUNT;n++){const step=n+': '+bondPercent(id,n,language,boosted);steps.push(markup&&Math.min(count,MAX_BOND_COUNT)===n?'<b>'+step+'</b>':step);}
 return steps.join(' · ');
}
// Runs once, after every other starting modifier. All bonds read the stats as
// they were before bonds, so the order of teams and bonds never matters.
export function applyTeamBonds(teams,commanders=[null,null]){
 if(!Array.isArray(teams)||teams.length!==2||teams.some(team=>team.some(unit=>Object.hasOwn(unit,'teamBonds'))))return teams;
 const bonds=teams.map(activeBonds),factor=teams.map(team=>team.map(()=>({attack:1,defense:1,maxHp:1,speed:1,shield:0})));
 bonds.forEach((list,side)=>{for(const {id,rate:base} of list){
  const rate=COMMANDER_BONDS[commanders?.[side]?.commanderId??commanders?.[side]]===id?base*COMMANDER_BOND_BOOST:base;
  const {effect}=TEAM_BONDS[id],own=factor[side],foes=factor[1-side];
  if(effect==='enemyAttack')for(const f of foes)f.attack-=rate;
  else if(effect==='enemyDefense')for(const f of foes)f.defense-=rate;
  else if(effect==='members')teams[side].forEach((unit,i)=>{if(heroBond(unit.id)===id){own[i].attack+=rate;own[i].speed+=rate;}});
  else for(const f of own)f[effect]+=rate;
 }});
 if(!bonds.some(list=>list.length))return teams;
 teams.forEach((team,side)=>team.forEach((unit,i)=>{
  const f=factor[side][i];
  for(const key of ['attack','defense','speed'])if(f[key]!==1)unit[key]=Math.max(1,Math.round(unit[key]*f[key]));
  if(f.maxHp!==1){const full=unit.hp===unit.maxHp;unit.maxHp=Math.round(unit.maxHp*f.maxHp);if(full)unit.hp=unit.maxHp;}
  if(f.shield)unit.shield=(unit.shield||0)+Math.round(unit.maxHp*f.shield);
  unit.teamBonds=bonds[side].map(({id,tier,count})=>({id,tier,count}));
 }));
 return teams;
}
/* ---------- labels ---------- */
export const bondName=(id,language='tr')=>TEAM_BONDS[id]?.[language==='en'?'en':'tr']||'';
// Markup is built only from the constants above and integer counts.
export function bondChipsMarkup(team=[],{language='tr',minimum=1}={}){
 const counts=countBonds(team),chips=BOND_IDS.filter(id=>counts[id]>=minimum).sort((a,b)=>counts[b]-counts[a]).map(id=>{
  const n=counts[id],tier=bondTier(id,n),b=TEAM_BONDS[id];
  return `<span class="bond-chip" data-tier="${tier}" data-count="${Math.min(n,MAX_BOND_COUNT)}" style="--bond:${b.color}" title="${tier?bondTextAt(id,n,language):bondName(id,language)}">${b.icon} ${bondName(id,language)} <b>${bondCountLabel(id,n,language)}</b></span>`;
 });
 return chips.length?`<div class="bond-chips">${chips.join('')}</div>`:'';
}
export function bondOfferMarkup(card,own=[],rival=[],{language='tr'}={}){
 const id=bondOf(card);if(!id)return '';
 const b=TEAM_BONDS[id],en=language==='en',mine=countBonds(own)[id]||0,theirs=countBonds(rival)[id]||0,next=mine+1,completes=next===b.size,rivalCompletes=theirs===b.size-1;
 const grows=next>b.size&&next<=MAX_BOND_COUNT;
 const news=completes?(en?'Completes your bond!':'Bağını tamamlar!'):grows?(en?`Strengthens your bond: ${bondPercent(id,next,language)}`:`Bağını güçlendirir: ${bondPercent(id,next,language)}`):next===2&&b.size===3?(en?'Your 2nd hero of this bond':'Bu bağdan 2. kahramanın olur'):rivalCompletes?(en?'Would complete the rival’s bond!':'Rakibin bağını tamamlar!'):'';
 return `<div class="bond-offer" style="--bond:${b.color}"><strong>${b.icon} ${en?bondName(id,language)+' bond':bondName(id,language)+' bağı'}</strong><span>${b.size} ${en?'heroes':'kahraman'}: ${bondText(id,2,language)}</span><small>${en?'You':'Sende'} ${mine} · ${en?'Rival':'Rakipte'} ${theirs}</small>${news?`<em${completes||grows||rivalCompletes&&!(next===2&&b.size===3)?' class="is-key"':''}>${news}</em>`:''}</div>`;
}
// Hero names per lineage, in roster order, for the bond table.
const nameById=new Map([...idByName].map(([name,id])=>[id,name]));
export const bondHeroNames=id=>(members[id]||[]).map(hero=>nameById.get(hero)).filter(Boolean);
const escapeText=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
// One row per bond: its heroes, how many it needs and what it does. Heroes the
// player or the rival already owns are marked; the offered card's bond is lit.
export function bondMatrixMarkup(own=[],rival=[],{language='tr',card=null}={}){
 const en=language==='en',mine=countBonds(own),theirs=countBonds(rival),focus=card?bondOf(card):null;
 const owned=team=>new Set(team.map(hero=>hero?.name||nameById.get(String(hero?.id||'').toLowerCase())).filter(Boolean));
 const ownNames=owned(own),rivalNames=owned(rival);
 const rows=BOND_IDS.map(id=>{
  const b=TEAM_BONDS[id],need=b.size===3?(en?'2: small · 3: full':'2: küçük · 3: tam'):(en?'2 heroes':'2 kahraman');
  const effect=`${bondText(id,2,language)}<small class="bond-ladder">${en?'By heroes':'Kahraman sayısına göre'}: ${bondLadderText(id,{language,count:mine[id]||0,markup:true})}</small>`;
  const heroes=bondHeroNames(id).map(name=>`<li${ownNames.has(name)?' class="is-mine"':rivalNames.has(name)?' class="is-rival"':''}>${escapeText(name)}</li>`).join('');
  return `<tr data-bond="${id}" data-tier="${bondTier(id,mine[id])}"${id===focus?' class="is-offered"':''} style="--bond:${b.color}"><th scope="row">${b.icon} ${bondName(id,language)}${b.size===3?`<span class="bond-strong">${en?'Strong':'Güçlü'}</span>`:''}<small>${en?'You':'Sen'} ${(mine[id]||0)<b.size?`${mine[id]||0}/${b.size}`:`${mine[id]} (${bondPercent(id,mine[id],language)})`} · ${en?'Rival':'Rakip'} ${(theirs[id]||0)<b.size?`${theirs[id]||0}/${b.size}`:`${theirs[id]} (${bondPercent(id,theirs[id],language)})`}</small></th><td data-label="${en?'Needs':'Şart'}">${need}</td><td data-label="${en?'Effect':'Etki'}">${effect}</td><td data-label="${en?'Heroes':'Kahramanlar'}"><ul class="bond-heroes">${heroes}</ul></td></tr>`;
 }).join('');
 return `<table class="bond-matrix"><thead><tr><th scope="col">${en?'Bond':'Bağ'}</th><th scope="col">${en?'Needs':'Şart'}</th><th scope="col">${en?'Effect':'Etki'}</th><th scope="col">${en?'Heroes':'Kahramanlar'}</th></tr></thead><tbody>${rows}</tbody></table><p class="bond-matrix-legend"><span class="is-mine">${en?'Yours':'Sende'}</span> <span class="is-rival">${en?'Rival’s':'Rakipte'}</span></p>`;
}
// The small button that replaces the bond details on the auction card.
export function bondInfoButtonMarkup(card,{language='tr'}={}){
 const id=bondOf(card),b=id?TEAM_BONDS[id]:null,en=language==='en';
 return `<button type="button" class="bond-info-button" data-bond-info${b?` style="--bond:${b.color}"`:''}>${b?`${b.icon} ${bondName(id,language)} · `:''}${en?'Bonds':'Bağlar'}</button>`;
}

/* ---------- auction progress ---------- */
const bondProgressLabel=(id,count,language,boosted)=>{
 const b=TEAM_BONDS[id],en=language==='en',tier=bondTier(id,count),left=b.size-count,shown=Math.min(count,MAX_BOND_COUNT);
 const state=tier===2?(count>b.size?(en?'strengthened':'güçlendi'):(en?'complete':'tamamlandı')):tier===1?(en?'small bonus, 1 more for full':'küçük bonus, tam bonus için 1 kahraman daha'):(en?`${left} more needed`:`${left} kahraman daha gerekli`);
 const next=tier===2&&shown<MAX_BOND_COUNT?(en?`, next hero: ${bondPercent(id,shown+1,language,boosted)}`:`, sonraki kahramanla ${bondPercent(id,shown+1,language,boosted)}`):'';
 return `${bondName(id,language)} ${count>b.size?shown+(en?' heroes':' kahraman'):count+'/'+b.size}: ${state}${tier?' ('+bondTextAt(id,shown,language,boosted)+next+')':''}`;
};
// One compact row per player during the auction: every bond the player has
// started, with its count, filled in as it grows. Rebuilt from each snapshot,
// so it changes the moment a card is won. Tapping it opens the bond table.
export function auctionBondTrackerMarkup(team=[],{language='tr',fresh=null,commanderId=null}={}){
 const counts=countBonds(team),en=language==='en';
 const ids=BOND_IDS.filter(id=>counts[id]).sort((a,b)=>bondTier(b,counts[b])-bondTier(a,counts[a])||counts[b]-counts[a]||BOND_IDS.indexOf(a)-BOND_IDS.indexOf(b));
 if(!ids.length)return '';
 const chips=ids.map(id=>{
  const n=counts[id],tier=bondTier(id,n),b=TEAM_BONDS[id];
  return `<span class="auction-bond${fresh?.has?.(id)?' is-new':''}" data-bond="${id}" data-tier="${tier}" data-count="${Math.min(n,MAX_BOND_COUNT)}" style="--bond:${b.color}"><span aria-hidden="true">${b.icon}</span><span class="auction-bond-name">${bondName(id,language)}</span><b>${bondCountLabel(id,n,language,COMMANDER_BONDS[commanderId]===id)}</b></span>`;
 }).join('');
 const label=ids.map(id=>bondProgressLabel(id,counts[id],language,COMMANDER_BONDS[commanderId]===id)).join('; ');
 return `<button type="button" class="auction-bonds" data-bond-info aria-label="${en?'Bonds':'Bağlar'}: ${label}" title="${label}">${chips}</button>`;
}
// A small bond mark on an acquired hero's portrait; filled once its bond works.
export function heroBondBadgeMarkup(hero,team=[],{language='tr'}={}){
 const id=bondOf(hero);if(!id)return '';
 const b=TEAM_BONDS[id],tier=bondTier(id,countBonds(team)[id]||0);
 return `<span class="side-hero-bond" data-tier="${tier}" style="--bond:${b.color}" title="${bondName(id,language)}" aria-label="${language==='en'?bondName(id,language)+' bond':bondName(id,language)+' bağı'}">${b.icon}</span>`;
}
// Bonds that grew between two snapshots of one team.
export function bondChanges(before=[],after=[]){
 const from=countBonds(before),to=countBonds(after);
 return BOND_IDS.filter(id=>(to[id]||0)>(from[id]||0)).map(id=>({id,from:from[id]||0,to:to[id],tierFrom:bondTier(id,from[id]||0),tierTo:bondTier(id,to[id])}));
}
// A short notice when a bond starts working (the player's own small or full
// bonus, or the rival's full bonus) and when the player's full bond grows
// stronger with another hero. Other growth is shown by the row alone.
export function bondChangeNotice({id,from=0,to,tierFrom,tierTo},{language='tr',own=true,boosted=false}={}){
 if(!TEAM_BONDS[id])return '';
 const b=TEAM_BONDS[id],en=language==='en',name=bondName(id,language),effect=bondTextAt(id,to,language,boosted);
 if(own&&tierFrom===2&&tierTo===2&&Math.min(to,MAX_BOND_COUNT)>Math.min(from,MAX_BOND_COUNT))return en?`${b.icon} ${name} bond grew stronger with ${to} heroes: ${effect}`:`${b.icon} ${name} bağı ${to} kahramanla güçlendi: ${effect}`;
 if(tierTo<=tierFrom||(!own&&tierTo<2))return '';
 if(!own)return en?`Rival completed ${b.icon} ${name}: ${effect}`:`Rakip ${b.icon} ${name} bağını tamamladı: ${effect}`;
 if(tierTo===2)return en?`${b.icon} ${name} bond complete! ${effect}`:`${b.icon} ${name} bağı tamamlandı! ${effect}`;
 return en?`${b.icon} ${name} ${to}/${b.size}: small bonus, ${effect}. One more hero for the full bonus.`:`${b.icon} ${name} ${to}/${b.size}: küçük bonus, ${effect}. Tam bonus için 1 kahraman daha.`;
}
// Compares the previous and the new auction snapshot of the same match.
// fresh[seat] holds the bonds that just grew; messages are ready to show.
export function bondNews(before,after,{language='tr'}={}){
 const fresh=[new Set(),new Set()],messages=[];
 if(!before||!after||before.phase!=='auction'||after.phase!=='auction'||before.code!==after.code||before.matchKey!==after.matchKey)return {fresh,messages};
 for(const seat of [0,1]){
  const player=after.players?.[seat],commander=COMMANDER_BONDS[player?.commander?.commanderId];
  for(const change of bondChanges(before.players?.[seat]?.team||[],player?.team||[])){
   fresh[seat].add(change.id);
   const text=bondChangeNotice(change,{language,own:seat===after.me,boosted:commander===change.id});
   if(text)messages.push(text);
  }
 }
 return {fresh,messages};
}
