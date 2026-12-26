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
// rates: [two members, three or more members]
export const TEAM_BONDS=Object.freeze({
 frost:{icon:'❄️',color:'#5cb8e8',tr:'Buz',en:'Frost',effect:'enemyAttack',rates:[.02,.08],text:{tr:'Rakip saldırısı −%{0}',en:'Enemy attack −{0}%'}},
 ember:{icon:'🔥',color:'#e8743a',tr:'Kor',en:'Ember',effect:'attack',rates:[.02,.08],text:{tr:'Takım saldırısı +%{0}',en:'Team attack +{0}%'}},
 light:{icon:'☀️',color:'#d9a72c',tr:'Işık',en:'Light',effect:'maxHp',rates:[.03,.11],text:{tr:'Takım canı +%{0}',en:'Team health +{0}%'}},
 shadow:{icon:'🌙',color:'#8d62d9',tr:'Gölge',en:'Shadow',effect:'members',rates:[.02,.06],text:{tr:'Gölge kahramanlarının saldırısı ve hızı +%{0}',en:'Shadow heroes: attack and speed +{0}%'}},
 sky:{icon:'⚡',color:'#4f7fe0',tr:'Gök',en:'Sky',effect:'enemyDefense',rates:[.04,.16],text:{tr:'Rakip savunması −%{0}',en:'Enemy defense −{0}%'}},
 wild:{icon:'🌿',color:'#4fa04a',tr:'Doğa',en:'Wild',effect:'shield',rates:[.03,.13],text:{tr:'Takım, canının %{0} kadarı kalkanla başlar',en:'Team starts with a shield worth {0}% of health'}},
 steel:{icon:'⚔️',color:'#7d8a9c',tr:'Çelik',en:'Steel',effect:'defense',rates:[.04,.16],text:{tr:'Takım savunması +%{0}',en:'Team defense +{0}%'}}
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
export function activeBonds(team=[]){
 const counts=countBonds(team);
 return BOND_IDS.filter(id=>counts[id]>=2).map(id=>({id,count:counts[id],tier:counts[id]>=3?2:1,rate:TEAM_BONDS[id].rates[counts[id]>=3?1:0]}));
}
export function bondText(id,tier,language='tr',boosted=false){
 const bond=TEAM_BONDS[id],lang=language==='en'?'en':'tr';
 return bond.text[lang].replace('{0}',String(Math.round(bond.rates[tier-1]*(boosted?COMMANDER_BOND_BOOST:1)*1000)/10).replace('.',lang==='tr'?',':'.'));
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
  unit.teamBonds=bonds[side].map(({id,tier})=>({id,tier}));
 }));
 return teams;
}
/* ---------- labels ---------- */
export const bondName=(id,language='tr')=>TEAM_BONDS[id]?.[language==='en'?'en':'tr']||'';
// Markup is built only from the constants above and integer counts.
export function bondChipsMarkup(team=[],{language='tr',minimum=1}={}){
 const counts=countBonds(team),chips=BOND_IDS.filter(id=>counts[id]>=minimum).sort((a,b)=>counts[b]-counts[a]).map(id=>{
  const n=counts[id],tier=n>=3?2:n===2?1:0,b=TEAM_BONDS[id];
  return `<span class="bond-chip" data-tier="${tier}" style="--bond:${b.color}" title="${tier?bondText(id,tier,language):bondName(id,language)}">${b.icon} ${bondName(id,language)} <b>${n}/3</b></span>`;
 });
 return chips.length?`<div class="bond-chips">${chips.join('')}</div>`:'';
}
export function bondOfferMarkup(card,own=[],rival=[],{language='tr'}={}){
 const id=bondOf(card);if(!id)return '';
 const b=TEAM_BONDS[id],en=language==='en',mine=countBonds(own)[id]||0,theirs=countBonds(rival)[id]||0,next=mine+1;
 const news=next===3?(en?'Completes your bond!':'Bağını tamamlar!'):next===2?(en?'Your 2nd hero of this bond':'Bu bağdan 2. kahramanın olur'):theirs===2?(en?'Would complete the rival’s bond!':'Rakibin bağını tamamlar!'):'';
 return `<div class="bond-offer" style="--bond:${b.color}"><strong>${b.icon} ${en?bondName(id,language)+' bond':bondName(id,language)+' bağı'}</strong><span>${en?'3 heroes':'3 kahraman'}: ${bondText(id,2,language)}</span><small>${en?'You':'Sende'} ${mine} · ${en?'Rival':'Rakipte'} ${theirs}</small>${news?`<em${next===3||theirs===2&&next<2?' class="is-key"':''}>${news}</em>`:''}</div>`;
}
