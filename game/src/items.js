// Item boxes and the five carnival items. Trailing racers draw stronger
// items, so a race is never decided on lap one — comebacks are the point.

export const ITEMS = {
  rocket: { name: 'Comet Rocket', icon: '🚀', color: '#e63946', blurb: 'Homes on the kart ahead. One clean spin.' },
  shield: { name: 'Bubble Shield', icon: '🫧', color: '#4cc9f0', blurb: 'Pops one hit for you.' },
  oil:    { name: 'Slick Oil',    icon: '🛢️', color: '#6c5849', blurb: 'Drop it on the racing line.' },
  boost:  { name: 'Star Boost',   icon: '⭐', color: '#ffb703', blurb: 'Two seconds of comet fire.' },
  triple: { name: 'Triple Boost', icon: '🌠', color: '#f72585', blurb: 'Three boosts, back to back.' },
  magnet: { name: 'Magnet Glove', icon: '🧲', color: '#9b5de5', blurb: 'Yanks you toward the kart ahead.' },
};

// Weighted draw by race position (1 = leading). Leaders defend, trailers hunt.
export function drawItem(position, fieldSize, rand) {
  const t = fieldSize <= 1 ? 0 : (position - 1) / (fieldSize - 1); // 0 front, 1 last
  const table = [
    ['oil', 26 - 14 * t], ['shield', 24 - 6 * t], ['boost', 22 + 6 * t],
    ['rocket', 10 + 22 * t], ['magnet', 4 + 12 * t], ['triple', 2 + 16 * t],
  ];
  let total = 0;
  for (const [, w] of table) total += Math.max(w, 0.5);
  let roll = rand() * total;
  for (const [id, w] of table) {
    roll -= Math.max(w, 0.5);
    if (roll <= 0) return id;
  }
  return 'boost';
}

// Rows of floating item boxes across the road at the track's item fractions.
export function placeItemBoxes(track, pointAt) {
  const boxes = [];
  for (const f of track.def.itemsAt) {
    for (const lat of [-track.width * 0.28, 0, track.width * 0.28]) {
      const p = pointAt(track, f, lat);
      boxes.push({ x: p.x, y: p.y, active: true, timer: 0, spin: Math.random() * 6.28 });
    }
  }
  return boxes;
}

export function placeBoostPads(track, pointAt) {
  return track.def.boostAt.map((f) => {
    const p = pointAt(track, f, 0);
    return { x: p.x, y: p.y, angle: p.angle };
  });
}
