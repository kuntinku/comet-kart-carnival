// Three original carnival circuits. Each track is a closed Catmull-Rom spline
// through control points; we sample it into a centerline with tangents,
// normals and curvature that physics, AI and the minimap all share.

export const TRACKS = [
  {
    id: 'sunset-bay',
    name: 'Sunset Bay Circuit',
    tagline: 'Palm shadows, a pier hairpin and one very brave shortcut.',
    laps: 3,
    width: 150,
    theme: {
      sky: ['#ffd9a0', '#ff9e7d'], ground: '#57b368', groundDark: '#479a58',
      sand: '#f2d492', water: '#3fa7c4', road: '#4a4e69', roadEdge: '#f7f3e9',
      kerbA: '#e63946', kerbB: '#fff6e5', tree: '#2d7a4f', treeTop: '#3fa065',
      accent: '#ffb703', night: false, crowd: ['#ef476f', '#ffd166', '#06d6a0', '#118ab2', '#f78c6b'],
    },
    points: [
      [0, -560], [420, -520], [700, -300], [640, -40], [820, 180], [700, 460],
      [380, 560], [60, 430], [-240, 580], [-560, 470], [-720, 200], [-560, -60],
      [-760, -330], [-480, -540], [-180, -430],
    ],
    shortcut: { x: -640, y: -190, r: 150, label: 'Pier Cut' },
    boostAt: [0.08, 0.38, 0.62, 0.88],
    itemsAt: [0.16, 0.47, 0.74, 0.9],
  },
  {
    id: 'pinewood',
    name: 'Pinewood Loop',
    tagline: 'Forest switchbacks, a log-bridge straight and muddy edges.',
    laps: 3,
    width: 138,
    theme: {
      sky: ['#cdeac0', '#8fd0a8'], ground: '#3e7d4e', groundDark: '#326842',
      sand: '#c9a86a', water: '#4a90a4', road: '#5b4a3f', roadEdge: '#e8dcc3',
      kerbA: '#d1495b', kerbB: '#f4ead5', tree: '#1f5130', treeTop: '#2c6e42',
      accent: '#f2c14e', night: false, crowd: ['#e07a5f', '#f2cc8f', '#81b29a', '#5f8d7a', '#e9c46a'],
    },
    points: [
      [0, -600], [380, -560], [560, -320], [330, -120], [560, 60], [760, 320],
      [520, 560], [160, 470], [-60, 620], [-420, 560], [-640, 300], [-430, 90],
      [-680, -140], [-560, -430], [-260, -500],
    ],
    shortcut: { x: 460, y: -20, r: 140, label: 'Logger’s Cut' },
    boostAt: [0.05, 0.33, 0.58, 0.83],
    itemsAt: [0.2, 0.44, 0.7, 0.88],
  },
  {
    id: 'neon-harbor',
    name: 'Neon Harbor Nights',
    tagline: 'A dockside sprint under string lights and a paper moon.',
    laps: 3,
    width: 144,
    theme: {
      sky: ['#241447', '#3b1d6e'], ground: '#2a2a4a', groundDark: '#22223e',
      sand: '#4a4470', water: '#173a5e', road: '#33334f', roadEdge: '#8be9fd',
      kerbA: '#ff2e88', kerbB: '#e8f6ff', tree: '#1d3b34', treeTop: '#27604f',
      accent: '#ffe74c', night: true, crowd: ['#ff2e88', '#ffe74c', '#3bf4fb', '#9b5de5', '#00f5d4'],
    },
    points: [
      [0, -580], [460, -500], [720, -240], [540, 20], [800, 260], [620, 540],
      [260, 500], [-40, 620], [-430, 540], [-700, 280], [-520, 30], [-740, -260],
      [-500, -520], [-200, -420],
    ],
    shortcut: { x: -620, y: -110, r: 145, label: 'Dockyard Cut' },
    boostAt: [0.1, 0.4, 0.66, 0.9],
    itemsAt: [0.18, 0.5, 0.78, 0.91],
  },
];

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

// Sample the spline into ~900 centerline points with arc-length parameter s.
export function buildTrack(def) {
  const pts = def.points, n = pts.length, per = 64, samples = [];
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    for (let j = 0; j < per; j++) {
      const [x, y] = catmullRom(p0, p1, p2, p3, j / per);
      samples.push({ x, y, s: 0, tx: 0, ty: 0, nx: 0, ny: 0, curve: 0 });
    }
  }
  const m = samples.length;
  let length = 0;
  for (let i = 0; i < m; i++) {
    const a = samples[i], b = samples[(i + 1) % m];
    a.s = length;
    length += Math.hypot(b.x - a.x, b.y - a.y);
  }
  for (let i = 0; i < m; i++) {
    const prev = samples[(i - 2 + m) % m], next = samples[(i + 2) % m], a = samples[i];
    let dx = next.x - prev.x, dy = next.y - prev.y;
    const d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d;
    a.tx = dx; a.ty = dy; a.nx = -dy; a.ny = dx;
    const far = samples[(i + 14) % m];
    a.curve = Math.abs(Math.atan2(far.y - a.y, far.x - a.x) - Math.atan2(dy, dx));
    if (a.curve > Math.PI) a.curve = 2 * Math.PI - a.curve;
  }
  // Rotate the sample ring so the start line sits on the straightest stretch:
  // the grid forms two clean columns instead of bunching around a bend.
  let bestStart = 0, bestCurve = Infinity;
  for (let i = 0; i < m; i += 4) {
    let sum = 0;
    for (let k = -46; k <= 10; k += 4) sum += samples[(((i + k) % m) + m) % m].curve;
    if (sum < bestCurve) { bestCurve = sum; bestStart = i; }
  }
  const rotated = samples.slice(bestStart).concat(samples.slice(0, bestStart));
  return { def, samples: rotated, length, width: def.width };
}

// Point at fraction f of a lap, offset laterally by `lat` pixels.
export function pointAt(track, f, lat = 0) {
  const m = track.samples.length;
  const idx = ((Math.floor(f * m) % m) + m) % m;
  const a = track.samples[idx];
  return { x: a.x + a.nx * lat, y: a.y + a.ny * lat, angle: Math.atan2(a.ty, a.tx), idx, curve: a.curve };
}

// Nearest centerline sample near a hint index (karts move continuously, so a
// local window search is exact and cheap). Returns index + signed lateral.
export function locate(track, x, y, hint = 0) {
  const m = track.samples.length;
  let best = hint, bestD = Infinity;
  for (let k = -70; k <= 90; k++) {
    const i = (((hint + k) % m) + m) % m;
    const a = track.samples[i];
    const d = (a.x - x) ** 2 + (a.y - y) ** 2;
    if (d < bestD) { bestD = d; best = i; }
  }
  const a = track.samples[best];
  const lat = (x - a.x) * a.nx + (y - a.y) * a.ny;
  return { idx: best, lat, dist: Math.sqrt(bestD), frac: best / m };
}

export function seededRandom(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
