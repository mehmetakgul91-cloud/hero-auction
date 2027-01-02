// Actor-local cosmetic lighting only. Coordinates are measured on the
// painted arena sheet's first pose, NOT the cropped auction portrait.
// All points are reflected by the actor transform for the opposing team.
import { heroRarity } from './hero-rarity.js';

const TAU = 2 * Math.PI;
const lerp = (a, b, t) => a + (b - a) * t;

// Legendary: tint, motif, light anchors (edge endpoints where needed), optional eye.
const presets = {
  /* Morvan */ 'original:09': ['#12f2b1', 'soul', [[0.747, 0.19]], [0.517, 0.172]],
  /* Drogar */ 'original:11': [
    '#27bfff',
    'frost',
    [
      [0.355, 0.517],
      [0.755, 0.54]
    ],
    [0.562, 0.17]
  ],
  /* Vandra */ 'original:12': [
    '#ff133a',
    'knife',
    [
      [0.361, 0.507, 0.452, 0.618],
      [0.701, 0.52, 0.796, 0.617]
    ]
  ],
  /* Kael */ 'original:14': [
    '#ff7814',
    'flame',
    [
      [0.451, 0.362],
      [0.683, 0.309]
    ]
  ],
  /* Seraphine */ 'original:15': ['#42acff', 'sky', [[0.726, 0.1]]],
  /* Kış Kraliçesi */ 'original:expansion-28': [
    '#62d4ff',
    'frost',
    [
      [0.323, 0.122],
      [0.726, 0.462]
    ]
  ],
  /* Altın Muhafız */ 'original:06': ['#ffb821', 'knife', [[0.378, 0.501, 0.711, 0.684]]],
  /* Mor Hilal */ 'original:expansion-26': [
    '#c051ff',
    'knife',
    [
      [0.368, 0.519, 0.481, 0.663],
      [0.701, 0.493, 0.832, 0.604]
    ]
  ],
  /* Gök Çekici */ 'original:expansion-29': ['#448cff', 'storm', [[0.283, 0.104]]],
  /* Ruh Dokuyucu */ 'original:expansion-11': [
    '#1effba',
    'soul',
    [
      [0.681, 0.175],
      [0.582, 0.408]
    ]
  ],
  /* Yıldız Kraliçesi */ 'original:expansion-35': [
    '#ffac4b',
    'star',
    [
      [0.326, 0.101],
      [0.772, 0.421]
    ]
  ],
  /* Obsidyen Muhafız */ 'original:01': [
    '#ff641e',
    'flame',
    [
      [0.427, 0.577],
      [0.737, 0.433]
    ]
  ],
  /* Gölge Suikastçı */ 'original:05': [
    '#a533ff',
    'knife',
    [
      [0.317, 0.503, 0.514, 0.577],
      [0.689, 0.544, 0.806, 0.608]
    ],
    [0.538, 0.126]
  ],
  /* Güneş Mızrağı */ 'original:expansion-16': ['#ff9515', 'knife', [[0.631, 0.382, 0.89, 0.378]]],
  /* Işık Serafı */ 'original:expansion-17': [
    '#ffbf35',
    'star',
    [
      [0.704, 0.126],
      [0.364, 0.46]
    ]
  ]
};

// Rare: a single, smaller light on the weapon, staff or hand. Use the
// existing sprite palette, without a legendary seal, halo or extra orbit.
const rareSpots = {
  'original:03': [0.28, 0.46], // Kaya Titanı
  'original:04': [0.485, 0.58, 0.828, 0.783], // Buz Kalesi
  'original:07': [0.408, 0.536, 0.742, 0.781], // Alev Zırhı
  'original:08': [0.744, 0.37], // Kadim Koruyucu
  'original:10': [0.55, 0.37], // Brunn
  'original:13': [0.677, 0.402], // Eloren
  'original:expansion-01': [0.706, 0.131], // Yıldırım Hükümdarı
  'original:expansion-03': [0.24, 0.158], // Kuzey Baltası
  'original:expansion-04': [0.384, 0.522, 0.685, 0.698], // Kızıl Düellocu
  'original:expansion-06': [0.728, 0.45], // Çan Muhafızı
  'original:expansion-07': [0.373, 0.106], // Şafak Azizesi
  'original:expansion-08': [0.75, 0.133], // Ay Cadısı
  'original:expansion-10': [0.364, 0.517, 0.767, 0.71], // Kara Siper
  'original:expansion-12': [0.353, 0.564, 0.519, 0.646], // Kuzgun Hançer
  'original:expansion-13': [0.739, 0.214], // Astral Kâhin
  'original:expansion-15': [0.376, 0.149], // Kök Dervişi
  'original:expansion-18': [0.331, 0.553, 0.39, 0.693], // Buz Gölgesi
  'original:expansion-20': [0.674, 0.493, 0.773, 0.593], // Zehir Sarmaşığı
  'original:expansion-21': [0.364, 0.143], // Kristal Şifacı
  'original:expansion-22': [0.394, 0.5, 0.79, 0.615], // Demir Düellocu
  'original:expansion-23': [0.375, 0.166], // Fırtına Çağıran
  'original:expansion-24': [0.473, 0.402], // Altın Ozan
  'original:expansion-25': [0.351, 0.132], // Kadim Meşe
  'original:expansion-30': [0.423, 0.514, 0.557, 0.652], // Mor Gölge
  'original:expansion-31': [0.47, 0.15], // Sancak Bekçisi
  'original:expansion-33': [0.347, 0.135], // Kan Büyücüsü
  'original:expansion-34': [0.334, 0.532, 0.425, 0.639], // Ay Rahibesi
  'original:expansion-36': [0.734, 0.129] // Kristal Fırtına
};

// Resolve once, at sync time. An unrecognised or unlit actor costs nothing
// in the animation loop. No state, timers or extra asset fetches per frame.
export function arenaLightProfile(unit, sprite) {
  const tier = heroRarity(unit),
    id = unit?.id;
  if (tier === 'legendary' && Object.hasOwn(presets, id)) {
    const [tint, kind, spots, eyes] = presets[id];
    return { tint, kind, spots, eyes, legendary: true, idle: 0.75, attack: 1 };
  }
  if (tier === 'rare' && Object.hasOwn(rareSpots, id)) {
    return {
      tint: sprite.color,
      kind: 'glint',
      spots: [rareSpots[id]],
      legendary: false,
      idle: 0.33,
      attack: 0.43
    };
  }
  return null;
}

export function heroLightLevel(actor, enabled) {
  if (!enabled || !actor.light || actor.dead || actor.dying || actor.stunned) return 0;
  return actor.cast ? actor.light.attack : actor.light.idle;
}

// One 64x64 tile per palette colour, scoped to the stage. Never allocate
// gradients or full-resolution offscreen buffers for individual sparks.
export function makeArenaHaze(doc) {
  const tiles = new Map();
  return (color) => {
    if (!tiles.has(color)) {
      const tile = doc.createElement('canvas');
      tile.width = tile.height = 64;
      const ctx = tile.getContext('2d');
      if (!ctx) return null;
      const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, color);
      g.addColorStop(0.34, color + 'a0');
      g.addColorStop(0.65, color + '34');
      g.addColorStop(1, color + '00');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 64, 64);
      tiles.set(color, tile);
    }
    return tiles.get(color);
  };
}

export function drawCloak(c, t, S, art, T) {
  // Continuous lateral displacement along the free edge of the cloak, anchored at feet & shoulders.
  const origin = -0.965 * S,
    left = -S / 2,
    w = art.cw,
    h = art.ch,
    N = 24;
  c.save();
  c.beginPath();
  c.rect(left - S * 0.06, origin, S * 1.12, S * 0.945);
  c.clip();
  const D = Math.max(1, Math.abs(c.getTransform().a));
  for (let i = 0; i < N; i++) {
    const z = i / N,
      f = Math.sin(Math.PI * z) * Math.min(1, z * 2.6),
      v = 3.4 * T + t.phase - 6 * z;
    const drift = (t.role === 'tank' ? 0.011 : 0.028) * f * Math.sin(v);
    const shift = drift * S,
      stretch = 0.035 * f * Math.sin(v + 1);
    c.drawImage(
      art.sheet,
      0,
      h * z,
      w,
      h / N,
      left + shift - S * stretch,
      origin + S * z,
      S * (1 + stretch),
      S / N + 0.55 / D
    );
  }
  c.restore();
}
export function drawHeroLight(c, t, o, S, T, front, level, quality, tile) {
  if (!level) return;
  const { tint, kind, spots, eyes, legendary } = t.light;
  const full = quality === 2;
  const phase = t.phase * 0.76,
    tt = T + phase,
    k = 0.5 - 0.5 * Math.cos(T * 2.4 + phase),
    energy = 0.47 + 0.53 * k;
  c.save();
  c.translate(-S * 0.5, -S * 0.965);
  c.scale(S, S);
  c.lineCap = 'round';
  c.lineJoin = 'round';
  const haze = (x, y, w, h, a, color = tint) => {
    const image = tile(color);
    if (!image) return;
    c.globalAlpha = level * Math.min(1, a);
    c.drawImage(image, x - w, y - h, 2 * w, 2 * h);
  };
  const path = (p, col, w, a) => {
    c.strokeStyle = col;
    c.globalAlpha = level * a;
    c.lineWidth = w;
    c.beginPath();
    p.forEach(([x, y], i) => {
      if (i) c.lineTo(x, y);
      else c.moveTo(x, y);
    });
    c.stroke();
  };
  const flare = (x, y, r, a = 1, col = tint) => {
    haze(x, y, r * 3, r * 3, a * 0.67, col);
    haze(x, y, r, r, a, '#fff7de');
    c.save();
    c.translate(x, y);
    c.rotate(-0.22 + 0.12 * Math.sin(tt * 3));
    for (let i = 0; i < 2; i++) {
      c.beginPath();
      c.moveTo(-r * 2.5, 0);
      c.lineTo(0, -0.0045);
      c.lineTo(r * 2.5, 0);
      c.lineTo(0, 0.0045);
      c.closePath();
      c.fillStyle = '#fff8e4';
      c.globalAlpha = level * (0.91 * a);
      c.fill();
      c.rotate(Math.PI / 2);
      c.scale(0.67, 0.6);
    }
    c.restore();
  };
  const spark = (x, y, l, w, a, col = tint) => {
    haze(x, y, w * 5, w * 5, a * 0.8, col);
    path(
      [
        [x - l * 0.13, y + l * 0.43],
        [x + l * 0.15, y - l * 0.57]
      ],
      col,
      w * 1.3,
      a
    );
    path(
      [
        [x, y],
        [x + l * 0.15, y - l * 0.57]
      ],
      '#fffede',
      w * 0.55,
      a
    );
  };
  const bolt = (x, y, X, Y, seed, A) => {
    let p = [];
    for (let j = 0; j <= 9; j++) {
      let z = j / 9,
        q = Math.sin(Math.PI * z),
        jit = 0.033 * Math.sin(j * 44 + Math.floor(T * 13) + seed) * q;
      p.push([lerp(x, X, z) + jit, lerp(y, Y, z) + 0.035 * Math.cos(j * 47 + Math.floor(T * 12) + seed) * q]);
    }
    path(p, tint, 0.027, A * 0.32);
    path(p, tint, 0.013, A * 0.75);
    path(p, '#d5fbff', 0.0055, A);
  };
  if (!front) {
    c.globalCompositeOperation = 'source-over';
    haze(0.5, 0.55, 0.54, 0.61, 0.82, '#060c1b');
    haze(0.5, 0.87, 0.56, 0.15, 0.76, '#050a16');
    c.globalCompositeOperation = 'screen';
    haze(0.48, 0.42, 0.56, 0.61, 0.32 + energy * 0.2);
    if (!legendary || quality === 0) {
      c.restore();
      return;
    }
    haze(0.53, 0.82, 0.47, 0.22, 0.14 + 0.25 * energy);
    for (let j = 0; j < (full ? 5 : 2); j++) {
      const q = (tt * 0.27 + j * 0.2) % 1,
        al = Math.sin(q * Math.PI) * 0.4;
      haze(0.46 + 0.256 * Math.sin(j * 17 + tt), 0.83 - 0.57 * q, 0.07 + q * 0.143, 0.29, al);
    }
    // Inlaid elliptical tracing on the floor. No glow touches the health bars.
    c.save();
    c.translate(0.5, 0.948 + o.lift / S);
    c.scale(1, 0.202);
    for (let j = 0; j < 3; j++) {
      const r = [0.435, 0.378, 0.327][j],
        p = (j % 2 ? 1 : -1) * tt * 0.65;
      c.beginPath();
      c.ellipse(0, 0, r, r, 0, 0, TAU);
      c.globalAlpha = level * [0.75, 0.48, 0.3][j];
      c.lineWidth = 0.006;
      c.strokeStyle = tint;
      c.stroke();
      for (let l = 0; l < 3; l++) {
        let a0 = p + (TAU * l) / 3;
        c.beginPath();
        c.arc(0, 0, r, a0, a0 + 0.64);
        c.globalAlpha = level * 0.94;
        c.lineWidth = 0.01;
        c.strokeStyle = j === 1 ? '#ffe29a' : tint;
        c.stroke();
      }
    }
    if (full)
      for (let j = 0; j < 24; j++) {
        let ang = tt * 0.36 + (Math.PI * j) / 12;
        c.save();
        c.rotate(ang);
        let L = j % 3 ? 0 : 0.021;
        path(
          [
            [0.386, 0],
            [0.419 + L, 0.001]
          ],
          j % 3 ? tint : '#ffe8a8',
          0.011,
          0.8
        );
        if (!L)
          path(
            [
              [0.392, -0.015],
              [0.404, 0.003],
              [0.392, 0.016]
            ],
            tint,
            0.007,
            0.94
          );
        c.restore();
      }
    c.restore();
    if (full)
      for (let n = 0; n < 2; n++) {
        let p = [];
        for (let j = 0; j <= 28; j++) {
          let d = j / 28,
            ang = tt * (1.2 + n * 0.14) + n * Math.PI + d * 3.8;
          p.push([0.49 + (0.12 + d * 0.31) * Math.cos(ang), 0.87 - d * 0.66 + 0.057 * Math.sin(ang * 2)]);
        }
        path(p, tint, 0.023, 0.13);
        path(p, tint, 0.005, 0.65);
      }
    if (!t.cast && (kind === 'sky' || kind === 'soul' || kind === 'star')) {
      const x = 0.5,
        y = 0.35,
        r = 0.35 + 0.012 * Math.sin(tt * 3);
      c.save();
      c.translate(x, y);
      c.rotate(tt * 0.25);
      c.scale(0.91, 1);
      for (const f of [1, 0.925]) {
        c.strokeStyle = tint;
        c.lineWidth = 0.005;
        c.globalAlpha = level * 0.52;
        c.beginPath();
        c.arc(0, 0, r * f, 0, TAU);
        c.stroke();
      }
      for (let i = 0; i < 12; i++) {
        c.rotate(TAU / 12);
        path(
          [
            [r - 0.025, -0.012],
            [r + 0.013, 0],
            [r - 0.025, 0.012]
          ],
          '#fff4ce',
          0.005,
          0.57
        );
      }
      c.restore();
    }
  } else {
    c.globalCompositeOperation = 'lighter';
    if (!t.cast || o.cell === 0) {
      for (let j = 0; j < spots.length; j++) {
        const [x, y, X, Y] = spots[j],
          q = tt + j * 2;
        if (kind === 'glint' || quality === 0) {
          // The simple version keeps the exact weapon anchor even on slow devices.
          if (X !== undefined) {
            const edge = [
                [x, y],
                [X, Y]
              ],
              u = 0.5 - 0.5 * Math.cos(3.62 * T + phase);
            path(edge, tint, 0.046, 0.6);
            path(edge, '#fff6df', 0.008, 0.9);
            flare(lerp(x, X, u), lerp(y, Y, u), 0.035, 0.96);
          } else {
            haze(x, y, 0.145, 0.145, 0.6 * energy);
            flare(x, y, 0.035 + 0.01 * k, 0.94);
          }
        } else if (kind === 'knife') {
          const curvature = t.profile.weapon === 'spear' || t.profile.weapon === 'sword' ? 0 : 0.016;
          const point = (u) => [
            lerp(x, X, u) - Math.sin(u * Math.PI) * curvature,
            lerp(y, Y, u) + Math.sin(u * Math.PI) * curvature
          ];
          const p = Array.from({ length: 17 }, (_, i) => point(i / 16));
          haze(x, y, 0.19, 0.16, 0.4 * energy);
          path(p, tint, 0.062, 0.26);
          path(p, tint, 0.031, 0.61);
          path(p, '#ffdfd6', 0.007, 0.97);
          const at = 0.5 - 0.5 * Math.cos(3.62 * T + phase + j * 0.32);
          flare(...point(at), 0.029 + 0.012 * energy, 0.98);
          const streak = [...p];
          for (let i = 1; i < 14; i++) {
            const u = i / 14;
            streak.push([X + 0.245 * u, Y + 0.027 * u - 0.186 * u * u + 0.038 * Math.sin(4 * T + 2 * j) * u]);
          }
          path(streak.slice(16), tint, 0.014, 0.42 * energy);
          path(streak.slice(16, 24), '#ffbda8', 0.004, 0.9 * energy);
          for (let i = 0; i < 5; i++) {
            const a = (q * 0.72 + i / 5) % 1;
            spark(
              X + a * 0.23,
              Y - 0.18 * a + 0.031 * Math.sin(i * 50),
              0.02,
              0.007,
              Math.sin(a * Math.PI) * 0.98
            );
          }
        } else if (kind === 'storm' || kind === 'frost') {
          haze(x, y, 0.235, 0.218, 0.64 * energy);
          for (let i = 0; i < 3; i++) {
            const theta = i * 2.09 + q * 2.15 + 0.27 * Math.sin(7 * T);
            bolt(x, y, x + 0.146 * Math.cos(theta), y + 0.135 * Math.sin(theta), 4 * i + j, 0.32 + 0.51 * k);
          }
          flare(x, y, 0.04, 0.85);
          if (full)
            for (let i = 0; i < 8; i++) {
              let a = (i / 8 + tt * 0.32) % 1,
                angle = i * 2.4 + q * 0.83;
              let xx = x + Math.sin(angle) * 0.133,
                yy = y - 0.185 * a + 0.065 * Math.cos(angle);
              c.save();
              c.translate(xx, yy);
              c.rotate(0.65 * Math.sin(angle));
              path(
                [
                  [0, -0.036],
                  [0.011, 0],
                  [0, 0.032],
                  [-0.009, 0],
                  [0, -0.036]
                ],
                tint,
                0.007,
                0.8 * Math.sin(a * Math.PI)
              );
              c.restore();
            }
        } else if (kind === 'flame') {
          haze(x, y, 0.17, 0.194, 0.77);
          haze(x, y, 0.118, 0.132, 0.47, '#ffb700');
          for (let i = 0; i < (full ? 12 : 6); i++) {
            const a = (q * 1.13 + i * 0.17) % 1,
              f = Math.sin(Math.PI * a),
              xx = x + 0.065 * Math.sin(i * 23 + q * 1.2) + 0.028 * Math.sin(i * 12 + a * 5),
              yy = y - a * 0.185 + 0.038;
            haze(xx, yy, 0.023 + f * 0.022, 0.049 + 0.023 * f, f * 0.37, i % 2 ? tint : '#ffb623');
            path(
              [
                [xx - 0.009, yy + 0.019],
                [xx, yy],
                [xx - 0.015 * Math.cos(9 * q + i), yy - 0.023]
              ],
              '#ffb729',
              0.005,
              f * 0.9
            );
          }
          flare(x, y, 0.026, 0.8);
        } else {
          haze(x, y, 0.185, 0.193, 0.7 * energy);
          flare(x, y, 0.041 + 0.012 * k, 0.9, kind === 'sky' ? '#3096ff' : tint);
          for (let i = 0; i < 3; i++) {
            const ang = q * (i % 2 ? 1.9 : -2.3) + i * 2.1,
              p = [];
            for (let j = 0; j <= 24; j++) {
              const theta = (j / 24) * Math.PI * 1.45,
                r = 0.071 + 0.091 * (j / 24);
              p.push([x + Math.cos(ang + theta) * r, y + Math.sin(ang + theta) * r * 0.68]);
            }
            path(p, tint, 0.014, 0.23);
            path(p, tint, 0.004, 0.82);
            flare(...p.at(-1), 0.009, 0.83);
          }
          if (kind === 'star' || kind === 'sky') {
            for (let i = 0; i < 4; i++) {
              const a = (i * Math.PI) / 4 + tt * 0.54;
              path(
                [
                  [x - 0.156 * Math.cos(a), y - 0.156 * Math.sin(a)],
                  [x + 0.156 * Math.cos(a), y + 0.156 * Math.sin(a)]
                ],
                tint,
                0.004,
                0.65 * energy
              );
            }
          }
        }
      }
      if (eyes && quality > 0) flare(eyes[0], eyes[1], 0.016, 0.82 * energy);
    } else {
      const contact = t.cast.special ? t.profile.specialContact : t.profile.contact;
      const [x, y] = contact || [0.8, 0.42];
      if (o.cell === 2 || o.cell === 5) flare(x, y, 0.055, 0.92);
      if (o.trail > 0.08) {
        for (let j = 0; j < (legendary ? 4 : 2); j++) {
          const p = [];
          for (let i = 0; i <= 20; i++) {
            const w = i / 20;
            p.push([
              0.53 - w * (0.55 + 0.5 * o.trail + 0.15 * Math.cos(j * 7)),
              0.44 + j * 0.069 + 0.14 * Math.sin(w * 4 + T * 6 + j * 1.15) * w
            ]);
          }
          for (let m = 1; m < p.length; m++) {
            const a = 1 - m / 21;
            path([p[m - 1], p[m]], tint, 0.072 * a, 0.2 * o.trail * a);
            path([p[m - 1], p[m]], tint, 0.018 * a, 0.87 * o.trail * a);
          }
        }
      }
    }
    const count = quality === 0 ? 0 : legendary ? (full ? 19 : 8) : full ? 5 : 2;
    for (let j = 0; j < count; j++) {
      const q = (T * (0.32 + 0.14 * Math.cos(j * 12)) + j * 0.618 + phase) % 1,
        theta = j * 5.1 + tt * 1.57 + 2 * q;
      const x = 0.5 + Math.cos(theta) * (0.27 + 0.18 * Math.sin(3.17 * j)),
        y = 0.947 - 0.81 * q + 0.055 * Math.sin(theta * 0.8);
      const al = Math.sin(Math.PI * q);
      if (j % 6 === 0) flare(x, y, 0.009 + 0.009 * k, 0.83 * al);
      else spark(x, y, 0.016 + 0.012 * k, 0.006 + 0.003 * Math.sin(j), 0.83 * al);
    }
  }
  c.restore();
}
