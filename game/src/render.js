// Rendering: the whole circuit is pre-painted once onto an offscreen canvas
// (grass, water, kerbs, grandstands, trees, string lights), then each frame
// blits the camera window and draws karts, items, particles and the HUD.

import { seededRandom } from './tracks.js';
import { ITEMS } from './items.js';

export const WORLD = { minX: -1150, minY: -950, w: 2300, h: 1900 };

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function ribbon(ctx, track, halfWidth, style) {
  const s = track.samples;
  ctx.beginPath();
  for (let i = 0; i <= s.length; i++) {
    const a = s[i % s.length];
    const x = a.x + a.nx * halfWidth, y = a.y + a.ny * halfWidth;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  for (let i = s.length; i >= 0; i--) {
    const a = s[i % s.length];
    ctx.lineTo(a.x - a.nx * halfWidth, a.y - a.ny * halfWidth);
  }
  ctx.closePath();
  ctx.fillStyle = style;
  ctx.fill();
}

function strokeCenterline(ctx, track, lat, width, style, dash) {
  const s = track.samples;
  ctx.beginPath();
  for (let i = 0; i <= s.length; i++) {
    const a = s[i % s.length];
    const x = a.x + a.nx * lat, y = a.y + a.ny * lat;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.strokeStyle = style; ctx.lineWidth = width;
  ctx.setLineDash(dash || []);
  ctx.stroke();
  ctx.setLineDash([]);
}

// Paint the static circuit: scenery first, then road, kerbs and markings.
export function paintTrack(track) {
  const theme = track.def.theme;
  const canvas = document.createElement('canvas');
  canvas.width = WORLD.w; canvas.height = WORLD.h;
  const ctx = canvas.getContext('2d');
  ctx.translate(-WORLD.minX, -WORLD.minY);
  const rand = seededRandom(track.def.id.length * 7919 + 13);

  const groundGrad = ctx.createLinearGradient(0, WORLD.minY, 0, WORLD.minY + WORLD.h);
  groundGrad.addColorStop(0, theme.ground);
  groundGrad.addColorStop(1, theme.groundDark);
  ctx.fillStyle = groundGrad;
  ctx.fillRect(WORLD.minX, WORLD.minY, WORLD.w, WORLD.h);

  // Mown stripes and scattered texture
  ctx.globalAlpha = 0.07; ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 14; i++) if (i % 2 === 0) ctx.fillRect(WORLD.minX + i * (WORLD.w / 14), WORLD.minY, WORLD.w / 14, WORLD.h);
  ctx.globalAlpha = 1;
  for (let i = 0; i < 900; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.06)';
    ctx.beginPath();
    ctx.arc(WORLD.minX + rand() * WORLD.w, WORLD.minY + rand() * WORLD.h, 3 + rand() * 14, 0, 6.29);
    ctx.fill();
  }

  // Water blobs and sandy aprons away from the road
  for (const [wx, wy, wr] of [[-950, 700, 260], [980, -720, 300], [60, 60, 210]]) {
    ctx.fillStyle = theme.sand;
    ctx.beginPath(); ctx.ellipse(wx, wy, wr + 26, (wr + 26) * 0.72, 0.4, 0, 6.29); ctx.fill();
    ctx.fillStyle = theme.water;
    ctx.beginPath(); ctx.ellipse(wx, wy, wr, wr * 0.72, 0.4, 0, 6.29); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 3;
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.ellipse(wx, wy, wr * (0.35 + i * 0.14), wr * 0.72 * (0.35 + i * 0.14), 0.4, rand() * 3, rand() * 3 + 2.2);
      ctx.stroke();
    }
  }

  // Shortcut apron (packed dirt / dock boards) with a painted label
  const sc = track.def.shortcut;
  if (sc) {
    ctx.fillStyle = theme.sand;
    ctx.beginPath(); ctx.arc(sc.x, sc.y, sc.r, 0, 6.29); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.18)'; ctx.lineWidth = 4; ctx.setLineDash([14, 12]);
    ctx.beginPath(); ctx.arc(sc.x, sc.y, sc.r - 8, 0, 6.29); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(60,40,20,0.75)';
    ctx.font = 'bold 26px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('★ ' + sc.label.toUpperCase() + ' ★', sc.x, sc.y + 8);
  }

  const half = track.width / 2;
  ribbon(ctx, track, half + 26, theme.sand);            // run-off apron
  // Kerbs: alternating blocks hugging both edges
  const s = track.samples;
  for (let i = 0; i < s.length; i += 6) {
    const a = s[i];
    ctx.fillStyle = (Math.floor(i / 6) % 2 === 0) ? theme.kerbA : theme.kerbB;
    for (const side of [1, -1]) {
      ctx.save();
      ctx.translate(a.x + a.nx * side * (half + 7), a.y + a.ny * side * (half + 7));
      ctx.rotate(Math.atan2(a.ty, a.tx));
      ctx.fillRect(-17, -8, 34, 16);
      ctx.restore();
    }
  }
  ribbon(ctx, track, half, theme.road);
  // Asphalt speckle + racing-line sheen + edge lines + center dashes
  for (let i = 0; i < 2600; i++) {
    const a = s[Math.floor(rand() * s.length)];
    const lat = (rand() * 2 - 1) * (half - 8);
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.12)';
    ctx.fillRect(a.x + a.nx * lat, a.y + a.ny * lat, 3, 3);
  }
  strokeCenterline(ctx, track, 0, half * 1.15, 'rgba(255,255,255,0.05)');
  strokeCenterline(ctx, track, half - 5, 5, theme.roadEdge);
  strokeCenterline(ctx, track, -half + 5, 5, theme.roadEdge);
  strokeCenterline(ctx, track, 0, 4, 'rgba(255,255,255,0.55)', [26, 30]);

  // Start / finish checker band + gantry posts
  const start = s[0];
  ctx.save();
  ctx.translate(start.x, start.y);
  ctx.rotate(Math.atan2(start.ty, start.tx));
  const cols = 10, rows = 3, cw = track.width / cols, ch = 13;
  for (let rI = 0; rI < rows; rI++) for (let cI = 0; cI < cols; cI++) {
    ctx.fillStyle = (rI + cI) % 2 ? '#14141c' : '#ffffff';
    ctx.fillRect(-ch * rows / 2 + rI * ch, -half + cI * cw, ch, cw);
  }
  ctx.restore();

  // Grandstands with a dotted crowd near the start and the far hairpin
  for (const frac of [0.015, 0.52]) {
    const a = s[Math.floor(frac * s.length)];
    const gx = a.x + a.nx * (half + 105), gy = a.y + a.ny * (half + 105);
    ctx.save(); ctx.translate(gx, gy); ctx.rotate(Math.atan2(a.ty, a.tx));
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; rr(ctx, -118, -34, 236, 84, 10); ctx.fill();
    ctx.fillStyle = theme.night ? '#3a3a5e' : '#e8e3d8'; rr(ctx, -124, -44, 236, 84, 10); ctx.fill();
    for (let row = 0; row < 4; row++) for (let seat = 0; seat < 26; seat++) {
      ctx.fillStyle = theme.crowd[Math.floor(rand() * theme.crowd.length)];
      ctx.beginPath(); ctx.arc(-108 + seat * 8.6 + (row % 2) * 4, -30 + row * 17, 3.6, 0, 6.29); ctx.fill();
    }
    ctx.fillStyle = theme.accent; rr(ctx, -124, -58, 236, 16, 7); ctx.fill();
    ctx.restore();
  }

  // Trees / lamps scattered off-road (kept clear of the ribbon)
  let planted = 0, guard = 0;
  while (planted < 150 && guard++ < 2600) {
    const x = WORLD.minX + 40 + rand() * (WORLD.w - 80);
    const y = WORLD.minY + 40 + rand() * (WORLD.h - 80);
    let clear = true;
    for (let i = 0; i < s.length; i += 10) {
      const a = s[i];
      if ((a.x - x) ** 2 + (a.y - y) ** 2 < (half + 52) ** 2) { clear = false; break; }
    }
    if (!clear) continue;
    if (sc && Math.hypot(x - sc.x, y - sc.y) < sc.r + 30) continue;
    planted++;
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath(); ctx.ellipse(x + 7, y + 9, 24, 10, 0, 0, 6.29); ctx.fill();
    if (theme.night && planted % 3 === 0) {
      ctx.strokeStyle = '#22223e'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(x, y + 16); ctx.lineTo(x, y - 26); ctx.stroke();
      const glow = ctx.createRadialGradient(x, y - 30, 2, x, y - 30, 44);
      glow.addColorStop(0, 'rgba(255,231,76,0.85)'); glow.addColorStop(1, 'rgba(255,231,76,0)');
      ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(x, y - 30, 44, 0, 6.29); ctx.fill();
      ctx.fillStyle = '#ffe74c'; ctx.beginPath(); ctx.arc(x, y - 30, 6, 0, 6.29); ctx.fill();
    } else {
      ctx.fillStyle = '#6b4a2f'; ctx.fillRect(x - 4, y, 8, 16);
      ctx.fillStyle = theme.tree;
      ctx.beginPath(); ctx.arc(x, y - 8, 25, 0, 6.29); ctx.fill();
      ctx.fillStyle = theme.treeTop;
      ctx.beginPath(); ctx.arc(x - 9, y - 18, 17, 0, 6.29); ctx.fill();
      ctx.beginPath(); ctx.arc(x + 11, y - 14, 14, 0, 6.29); ctx.fill();
      if (rand() > 0.72) {
        ctx.fillStyle = theme.accent;
        for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.arc(x - 16 + rand() * 32, y - 26 + rand() * 26, 3, 0, 6.29); ctx.fill(); }
      }
    }
  }
  return canvas;
}

// One top-down kart: shadow, wheels, body, spoiler, driver helmet, number.
export function drawKart(ctx, kart, time) {
  const { color, trim, helmet } = kart.racer;
  ctx.save();
  ctx.translate(kart.x, kart.y);
  ctx.scale(1.3, 1.3);
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath(); ctx.ellipse(4, 7, 24, 15, kart.angle, 0, 6.29); ctx.fill();
  ctx.rotate(kart.angle);
  if (kart.shield > 0) {
    ctx.strokeStyle = 'rgba(76,201,240,0.85)'; ctx.lineWidth = 3.5;
    ctx.fillStyle = 'rgba(76,201,240,0.16)';
    ctx.beginPath(); ctx.arc(0, 0, 33 + Math.sin(time * 6) * 2.5, 0, 6.29); ctx.fill(); ctx.stroke();
  }
  // wheels (front pair steers)
  ctx.fillStyle = '#191922';
  for (const [wx, wy, front] of [[13, -15, 1], [13, 15, 1], [-14, -16, 0], [-14, 16, 0]]) {
    ctx.save(); ctx.translate(wx, wy); if (front) ctx.rotate(kart.steerVis);
    rr(ctx, -8, -4.5, 16, 9, 3.5); ctx.fill();
    ctx.fillStyle = '#3a3a4a'; rr(ctx, -3, -2, 6, 4, 2); ctx.fill();
    ctx.fillStyle = '#191922'; ctx.restore();
  }
  // body
  ctx.fillStyle = color; rr(ctx, -20, -13, 42, 26, 9); ctx.fill();
  ctx.fillStyle = trim; rr(ctx, 4, -10, 17, 20, 7); ctx.fill();           // nose cone
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath(); ctx.ellipse(15, -6, 4, 2.6, 0, 0, 6.29); ctx.fill();  // headlights
  ctx.beginPath(); ctx.ellipse(15, 6, 4, 2.6, 0, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#23232f'; rr(ctx, -9, -10, 15, 20, 5); ctx.fill();     // seat
  ctx.fillStyle = color; rr(ctx, -24, -16, 7, 32, 3); ctx.fill();        // spoiler
  ctx.fillStyle = trim; rr(ctx, -24, -16, 7, 6, 3); ctx.fill(); rr(ctx, -24, 10, 7, 6, 3); ctx.fill();
  // driver: suit + helmet with visor stripe
  ctx.fillStyle = trim; ctx.beginPath(); ctx.arc(-2, 0, 8.5, 0, 6.29); ctx.fill();
  ctx.fillStyle = helmet; ctx.beginPath(); ctx.arc(0, 0, 7.6, 0, 6.29); ctx.fill();
  ctx.fillStyle = color; ctx.beginPath(); ctx.arc(0, 0, 7.6, -0.7, 0.7); ctx.fill();
  ctx.fillStyle = '#23232f'; rr(ctx, 3.4, -4.6, 4.4, 9.2, 2); ctx.fill();
  ctx.restore();

  // name tag for rivals, position arrow for the player
  ctx.save();
  ctx.translate(kart.x, kart.y);
  if (kart.hideTag) { ctx.restore(); return; }
  ctx.font = 'bold 14px system-ui, sans-serif'; ctx.textAlign = 'center';
  if (kart.isPlayer) {
    const bob = Math.sin(time * 5) * 3;
    ctx.fillStyle = '#ffd166'; ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, -40 + bob); ctx.lineTo(-9, -54 + bob); ctx.lineTo(9, -54 + bob);
    ctx.closePath(); ctx.fill(); ctx.stroke();
  } else {
    ctx.lineWidth = 3.5; ctx.strokeStyle = 'rgba(0,0,0,0.55)';
    ctx.strokeText(kart.racer.name, 0, -30);
    ctx.fillStyle = '#ffffff'; ctx.fillText(kart.racer.name, 0, -30);
  }
  ctx.restore();
}

export function drawItemBox(ctx, box, time) {
  if (!box.active) return;
  const bob = Math.sin(time * 3.2 + box.spin) * 4;
  ctx.save();
  ctx.translate(box.x, box.y + bob);
  ctx.rotate(Math.sin(time * 2 + box.spin) * 0.16);
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath(); ctx.ellipse(0, 20 - bob, 17, 6, 0, 0, 6.29); ctx.fill();
  const grad = ctx.createLinearGradient(-17, -17, 17, 17);
  grad.addColorStop(0, '#ffe74c'); grad.addColorStop(0.55, '#ffb703'); grad.addColorStop(1, '#fb8500');
  ctx.fillStyle = grad; rr(ctx, -17, -17, 34, 34, 8); ctx.fill();
  ctx.strokeStyle = '#fff3d6'; ctx.lineWidth = 3; rr(ctx, -17, -17, 34, 34, 8); ctx.stroke();
  ctx.fillStyle = '#7c2d12'; ctx.font = '900 25px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('?', 0, 1.5);
  ctx.restore();
}

export function drawBoostPad(ctx, pad, time) {
  ctx.save();
  ctx.translate(pad.x, pad.y); ctx.rotate(pad.angle);
  const pulse = 0.75 + Math.sin(time * 6) * 0.25;
  ctx.fillStyle = `rgba(0,245,212,${0.24 * pulse})`;
  rr(ctx, -34, -46, 68, 92, 12); ctx.fill();
  ctx.strokeStyle = `rgba(0,245,212,${0.9 * pulse})`; ctx.lineWidth = 5; ctx.lineCap = 'round';
  for (const off of [-20, 2, 24]) {
    ctx.beginPath();
    ctx.moveTo(off - 10, -26); ctx.lineTo(off + 8, 0); ctx.lineTo(off - 10, 26);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawSlick(ctx, slick) {
  ctx.save(); ctx.translate(slick.x, slick.y);
  ctx.fillStyle = 'rgba(24,20,28,0.88)';
  ctx.beginPath(); ctx.ellipse(0, 0, 26, 18, slick.angle, 0, 6.29); ctx.fill();
  ctx.fillStyle = 'rgba(155,93,229,0.4)';
  ctx.beginPath(); ctx.ellipse(-6, -4, 13, 7, slick.angle, 0, 6.29); ctx.fill();
  ctx.fillStyle = 'rgba(76,201,240,0.35)';
  ctx.beginPath(); ctx.ellipse(8, 5, 9, 5, slick.angle, 0, 6.29); ctx.fill();
  ctx.restore();
}

export function drawRocket(ctx, rocket, time) {
  ctx.save(); ctx.translate(rocket.x, rocket.y); ctx.rotate(rocket.angle);
  ctx.fillStyle = 'rgba(255,140,0,0.85)';
  ctx.beginPath(); ctx.moveTo(-14, 0); ctx.lineTo(-26 - Math.sin(time * 40) * 5, -5); ctx.lineTo(-26, 5); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#e63946'; rr(ctx, -13, -6, 27, 12, 6); ctx.fill();
  ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.moveTo(14, -6); ctx.lineTo(23, 0); ctx.lineTo(14, 6); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffd166'; rr(ctx, -15, -11, 7, 6, 2); ctx.fill(); rr(ctx, -15, 5, 7, 6, 2); ctx.fill();
  ctx.restore();
}

export function formatTime(seconds) {
  if (!isFinite(seconds) || seconds <= 0) return '--:--.-';
  const m = Math.floor(seconds / 60), s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

const ORDINAL = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];

// In-race HUD: position, lap, clock, speed, item slot, standings, minimap.
export function drawHud(ctx, W, H, race, time) {
  const player = race.player;
  ctx.save();
  ctx.textBaseline = 'alphabetic';

  // position + lap, top-left
  ctx.fillStyle = 'rgba(16,12,34,0.62)'; rr(ctx, 18, 16, 252, 104, 16); ctx.fill();
  ctx.fillStyle = '#ffd166'; ctx.font = '900 58px system-ui, sans-serif'; ctx.textAlign = 'left';
  ctx.fillText(ORDINAL[player.position - 1], 36, 78);
  ctx.fillStyle = '#ffffff'; ctx.font = '700 21px system-ui, sans-serif';
  ctx.fillText(`of ${race.karts.length}`, 150, 78);
  ctx.font = '800 27px system-ui, sans-serif'; ctx.fillStyle = '#8be9fd';
  ctx.fillText(`LAP ${Math.min(player.lap, race.track.def.laps)}/${race.track.def.laps}`, 36, 110);

  // clock + best lap, top-center
  ctx.fillStyle = 'rgba(16,12,34,0.62)'; rr(ctx, W / 2 - 118, 16, 236, 64, 16); ctx.fill();
  ctx.textAlign = 'center'; ctx.fillStyle = '#ffffff'; ctx.font = '800 31px system-ui, sans-serif';
  ctx.fillText(formatTime(race.time), W / 2, 52);
  ctx.font = '600 16px system-ui, sans-serif'; ctx.fillStyle = '#cfc7ff';
  ctx.fillText(`best lap ${formatTime(player.bestLap)}`, W / 2, 74);

  // standings, top-right
  const sx = W - 216;
  ctx.fillStyle = 'rgba(16,12,34,0.62)'; rr(ctx, sx, 16, 198, 26 + race.karts.length * 25, 16); ctx.fill();
  ctx.textAlign = 'left'; ctx.font = '800 15px system-ui, sans-serif'; ctx.fillStyle = '#ffd166';
  ctx.fillText('STANDINGS', sx + 16, 40);
  const ordered = [...race.karts].sort((a, b) => a.position - b.position);
  ordered.forEach((kart, i) => {
    const y = 66 + i * 25;
    ctx.fillStyle = kart.racer.color; rr(ctx, sx + 14, y - 13, 16, 16, 4); ctx.fill();
    ctx.font = kart.isPlayer ? '900 17px system-ui, sans-serif' : '600 17px system-ui, sans-serif';
    ctx.fillStyle = kart.isPlayer ? '#ffd166' : '#ffffff';
    ctx.fillText(`${i + 1}. ${kart.racer.name}${kart.finished ? ' 🏁' : ''}`, sx + 40, y);
  });

  // item slot, bottom-left
  const ix = 24, iy = H - 132;
  ctx.fillStyle = 'rgba(16,12,34,0.68)'; rr(ctx, ix, iy, 108, 108, 18); ctx.fill();
  ctx.strokeStyle = player.item ? ITEMS[player.item].color : 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 4; rr(ctx, ix, iy, 108, 108, 18); ctx.stroke();
  ctx.textAlign = 'center';
  if (player.roulette > 0) {
    const ids = Object.keys(ITEMS);
    const shown = ITEMS[ids[Math.floor(time * 14) % ids.length]];
    ctx.font = '52px system-ui, sans-serif'; ctx.fillText(shown.icon, ix + 54, iy + 68);
  } else if (player.item) {
    ctx.font = '52px system-ui, sans-serif'; ctx.fillText(ITEMS[player.item].icon, ix + 54, iy + 66);
    ctx.font = '800 15px system-ui, sans-serif'; ctx.fillStyle = '#ffffff';
    ctx.fillText(ITEMS[player.item].name.toUpperCase(), ix + 54, iy + 94);
  } else {
    ctx.font = '900 44px system-ui, sans-serif'; ctx.fillStyle = 'rgba(255,255,255,0.4)';
    ctx.fillText('?', ix + 54, iy + 70);
  }
  ctx.font = '700 14px system-ui, sans-serif'; ctx.fillStyle = '#cfc7ff';
  ctx.fillText('SPACE = item', ix + 54, iy - 10);

  // speedometer, bottom-right
  const kmh = Math.round(Math.abs(player.forwardSpeed || 0) * 0.42);
  ctx.fillStyle = 'rgba(16,12,34,0.62)'; rr(ctx, W - 196, H - 108, 172, 84, 16); ctx.fill();
  ctx.textAlign = 'right'; ctx.fillStyle = player.boostTime > 0 ? '#00f5d4' : '#ffffff';
  ctx.font = '900 48px system-ui, sans-serif';
  ctx.fillText(String(kmh), W - 84, H - 46);
  ctx.font = '700 17px system-ui, sans-serif'; ctx.fillStyle = '#cfc7ff';
  ctx.fillText('km/h', W - 36, H - 46);
  if (player.drift > 0) {
    ctx.fillStyle = 'rgba(255,255,255,0.25)'; rr(ctx, W - 180, H - 118, 156, 10, 5); ctx.fill();
    ctx.fillStyle = player.drift > 1.05 ? '#f72585' : '#4cc9f0';
    rr(ctx, W - 180, H - 118, 156 * Math.min(player.drift / 1.05, 1), 10, 5); ctx.fill();
  }

  drawMinimap(ctx, W, H, race);
  ctx.restore();
}

function drawMinimap(ctx, W, H, race) {
  const mw = 218, mh = 180, mx = W / 2 - mw / 2, my = H - mh - 18;
  ctx.fillStyle = 'rgba(16,12,34,0.55)'; rr(ctx, mx, my, mw, mh, 16); ctx.fill();
  const s = race.track.samples;
  const px = (x) => mx + ((x - WORLD.minX) / WORLD.w) * mw;
  const py = (y) => my + ((y - WORLD.minY) / WORLD.h) * mh;
  ctx.beginPath();
  for (let i = 0; i <= s.length; i += 4) {
    const a = s[i % s.length];
    if (i === 0) ctx.moveTo(px(a.x), py(a.y)); else ctx.lineTo(px(a.x), py(a.y));
  }
  ctx.closePath();
  ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 7; ctx.lineJoin = 'round'; ctx.stroke();
  ctx.strokeStyle = '#4a4e69'; ctx.lineWidth = 4; ctx.stroke();
  // start tick
  ctx.fillStyle = '#ffd166';
  ctx.beginPath(); ctx.arc(px(s[0].x), py(s[0].y), 4.5, 0, 6.29); ctx.fill();
  for (const kart of race.karts) {
    ctx.fillStyle = kart.racer.color;
    ctx.strokeStyle = kart.isPlayer ? '#ffffff' : 'rgba(0,0,0,0.5)';
    ctx.lineWidth = kart.isPlayer ? 2.6 : 1.4;
    ctx.beginPath(); ctx.arc(px(kart.x), py(kart.y), kart.isPlayer ? 6.5 : 5, 0, 6.29); ctx.fill(); ctx.stroke();
  }
}

// Big center banner (countdown numbers, FINAL LAP!, warnings).
export function drawBanner(ctx, W, H, text, sub, color = '#ffd166', scale = 1, yFrac = 0.27) {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.font = `900 ${Math.round(92 * scale)}px system-ui, sans-serif`;
  ctx.lineWidth = 12; ctx.strokeStyle = 'rgba(16,12,34,0.85)'; ctx.lineJoin = 'round';
  ctx.strokeText(text, W / 2, H * yFrac);
  ctx.fillStyle = color;
  ctx.fillText(text, W / 2, H * yFrac);
  if (sub) {
    ctx.font = '800 30px system-ui, sans-serif';
    ctx.lineWidth = 7; ctx.strokeText(sub, W / 2, H * yFrac + 48);
    ctx.fillStyle = '#ffffff'; ctx.fillText(sub, W / 2, H * yFrac + 48);
  }
  ctx.restore();
}
