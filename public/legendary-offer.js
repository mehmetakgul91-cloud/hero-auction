// Native card art direction, keyed only by the current public offer.
// [tint, effect, weapon/spell origin, target, eye pair, curve, horizontal focus]
const FLARE = 0, EDGE = 1, ARC = 2, SPIRIT = 3;
const profiles = {
  // Obsidyen Muhafız • hammer and shield
  "Obsidyen Muhafız": ["#ff7829", FLARE, [.333,.813], [.847,.657], [.603,.140,.646,.154], 0., .510],
  // Gölge Suikastçı • void dagger
  "Gölge Suikastçı": ["#ba42ff", EDGE, [.323,.585], [.645,.826], [.611,.177,.66,.195], .38, .486],
  // Altın Muhafız • sun blade
  "Altın Muhafız": ["#ffb234", EDGE, [.294,.612], [.705,.932], [0,0,0,0], -.07, .526],
  // Morvan • spirit in hand and staff
  "Morvan": ["#16ffc6", SPIRIT, [.268,.329], [.912,.312], [.586,.181,.618,.196], 0., .589],
  // Drogar • frozen gauntlet
  "Drogar": ["#51bcff", ARC, [.233,.546], [.699,.41], [.59,.18,.648,.197], 0., .5],
  // Vandra • blood crescent
  "Vandra": ["#ff143c", EDGE, [.312,.63], [.677,.785], [.497,.188,.592,.196], .55, .5],
  // Kael • thunder fist
  "Kael": ["#ff9a21", ARC, [.177,.47], [.867,.39], [.593,.231,.658,.245], 0., .5],
  // Seraphine • dragon and staff
  "Seraphine": ["#65baff", FLARE, [.289,.11], [.942,.216], [0,0,0,0], 0., .5],
  // Ruh Dokuyucu • two spirit orbs
  "Ruh Dokuyucu": ["#56ffd9", SPIRIT, [.285,.394], [.889,.251], [0,0,0,0], 0., .5],
  // Güneş Mızrağı • lance
  "Güneş Mızrağı": ["#ff8521", EDGE, [.553,.351], [.985,.291], [0,0,0,0], -.025, .5],
  // Işık Serafı • sun and halo
  "Işık Serafı": ["#ffd052", FLARE, [.205,.111], [.949,.232], [0,0,0,0], 0., .5],
  // Mor Hilal • curved twin blades
  "Mor Hilal": ["#aa50ff", EDGE, [.319,.609], [.605,.767], [.53,.152,.586,.167], .66, .5],
  // Kış Kraliçesi • frost and crystal
  "Kış Kraliçesi": ["#75ceff", SPIRIT, [.888,.245], [.144,.122], [0,0,0,0], 0., .5],
  // Gök Çekici • lightning
  "Gök Çekici": ["#478fff", ARC, [.196,.125], [.368,.478], [0,0,0,0], 0., .5],
  // Yıldız Kraliçesi • star and orrery
  "Yıldız Kraliçesi": ["#ffb35c", FLARE, [.884,.231], [.128,.085], [0,0,0,0], 0., .5],
};

export function offerProfile(card) {
  if (card?.universe !== 'original' || card.rarity !== 'legendary') return null;
  return Object.hasOwn(profiles,card.name) ? profiles[card.name] : null;
}

// Reuse the original localized name and rarity instead of adding a second label.
// The frame lives beside the image so a failed load can't remove the name.
let lastOffer = null;
export function prepareLegendaryOffer(art,card,roundKey) {
  const profile = offerProfile(card);
  const scene = art.closest('.auction-deck-scene');
  const hero = scene?.closest('.auction-hero');
  if (!profile || !hero) {
    lastOffer = null;
    return null;
  }
  const name = hero.querySelector('.card-name');
  const rarity = hero.querySelector('.rarity-feature');
  if (!name || !rarity) return null;
  const tint = profile[0], focus = profile[6];
  const snow = card.name === 'Drogar' || card.name === 'Kış Kraliçesi';
  scene.style.setProperty('--jewel',tint);
  scene.style.setProperty('--portrait-x',Math.max(0,Math.min(100,(focus-.365)/.27*100))+'%');
  scene.classList.add('legend-offer');
  // The first four paintings are 1374×1145, the others are 768×1152.
  scene.classList.toggle('legend-wide', ['Obsidyen Muhafız','Gölge Suikastçı','Altın Muhafız','Morvan'].includes(card.name));
  const overlay = document.createElement('div');
  overlay.className = 'legend-bezel';
  overlay.innerHTML = `<svg viewBox="0 0 200 280" preserveAspectRatio="none" aria-hidden="true">
    <defs><linearGradient id="offerGilt" x2=".35" y2="1">
      <stop stop-color="#fff2b8"/><stop offset=".4" stop-color="#b3793c"/>
      <stop offset=".7" stop-color="#ffe6a3"/><stop offset="1" stop-color="#bd8345"/>
    </linearGradient></defs>
    <g fill="none" stroke="url(#offerGilt)" stroke-linejoin="round">
      <path stroke-width="2" d="M13 1H187L199 13V267L187 279H13L1 267V13Z"/>
      <path stroke-width=".6" d="M15 5H185L195 15V265L185 275H15L5 265V15Z"/>
    </g>
    <g fill="url(#offerGilt)">
      <path d="M0 32V12L12 0H32L13 4L4 13ZM168 0H188L200 12V32L196 13L187 4ZM0 248V268L12 280H32L13 276L4 267ZM168 280H188L200 268V248L196 267L187 276Z"/>
      <path d="M40 1L100 -3L160 1L100 4Z"/>
    </g>
    <path fill="var(--jewel)" stroke="#ffe7a6" d="M100 -6L105 1L100 8L95 1Z"/>
  </svg>`;
  const caption = document.createElement('div');
  caption.className = 'legend-caption';
  if (document.documentElement.lang==='en') rarity.textContent = '✦ LEGENDARY';
  if (card.name.length>12) name.classList.add('legend-long');
  caption.append(rarity,name);
  overlay.append(caption);
  const sparks = document.createElement('div');
  sparks.className = 'legend-sparks'+(snow?' snow':'');
  sparks.setAttribute('aria-hidden','true');
  for (let i=0;i<16;i++) {
    const mote = document.createElement('i');
    const side = i%2 ? 'right':'left';
    mote.style[side] = (i*7%17)+'%';
    mote.style.animationDelay = (-i*.73)+'s';
    mote.style.animationDuration = (3.2+i%5*.56)+'s';
    sparks.append(mote);
  }
  overlay.append(sparks);
  scene.append(overlay);
  if (!lastOffer || lastOffer.key!==roundKey) lastOffer = {key:roundKey,since:performance.now()};
  const {since} = lastOffer;
  return image => {
    if (!image.isConnected || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    import('/legendary-shader.js?v=legend-1').then(({animatePortrait})=>{
      if (art.contains(image)) animatePortrait(image,profile,since);
    }).catch(()=>{}); // Static artwork and the bid controls stay usable offline.
  };
}
