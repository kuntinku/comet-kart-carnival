// Comet Kart Carnival — a complete kart racer: three carnival circuits,
// eight karts on a grid, drift-charged boosts, item boxes with comeback
// items, boost pads, shortcuts, a lap counter and a finish to cross first.

import { TRACKS, buildTrack, pointAt, seededRandom } from './tracks.js';
import { RACERS, makeKart, stepKart, collideKarts, hitKart } from './physics.js';
import { aiControls, aiWantsItem } from './ai.js';
import { ITEMS, drawItem, placeItemBoxes, placeBoostPads } from './items.js';
import { paintTrack, drawKart, drawItemBox, drawBoostPad, drawSlick, drawRocket, drawHud, drawBanner, formatTime, WORLD } from './render.js';
import { keys, pointer, initInput, consumeItemPress, consumeClick } from './input.js';
import { initAudio, sfx, engineSound, musicTick, toggleMute, isMuted } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
let W = 1280, H = 720;

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 1.6);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

const params = new URLSearchParams(location.search);
const shotMode = params.get('shot');
const rand = seededRandom(Number(params.get('seed') || 7));

let screen = 'title'; // title | grid | race | results
let selectedTrack = 0;
let race = null;
let banner = null; // { text, sub, until, color }
let particles = [];
let skidCanvas = null, skidCtx = null;
let menuKarts = [];
let lastTime = performance.now();
let elapsed = 0;

function announce(text) { statusEl.textContent = text; }
function showBanner(text, sub, seconds, color) {
  banner = { text, sub, until: elapsed + seconds, color };
}

function newRace(trackIndex) {
  const track = buildTrack(TRACKS[trackIndex]);
  const karts = RACERS.map((racer, i) =>
    makeKart(racer, i === 0, i === 0 ? 1 : 0.9 + rand() * 0.085));
  // Starting grid: two columns behind the line, player in P5 with room to fight.
  const gridOrder = [1, 2, 3, 4, 0, 5, 6, 7];
  gridOrder.forEach((kartIdx, slot) => {
    const kart = karts[kartIdx];
    const row = Math.floor(slot / 2), col = slot % 2;
    const p = pointAt(track, 1 - 0.008 - row * 0.0135, (col === 0 ? -1 : 1) * track.width * 0.24);
    kart.x = p.x; kart.y = p.y; kart.angle = p.angle;
    kart.idx = p.idx; kart.aiOffset = (rand() * 2 - 1) * track.width * 0.14;
    kart.position = slot + 1;
    kart.progress = -0.008 - row * 0.0135;
  });
  race = {
    track, karts, player: karts[0], time: 0, countdown: 3.6, lastCount: 4,
    boxes: placeItemBoxes(track, pointAt), pads: placeBoostPads(track, pointAt),
    slicks: [], rockets: [], finishedCount: 0, camX: karts[0].x, camY: karts[0].y,
    painted: paintTrack(track), warnedWrongWay: false,
  };
  skidCanvas = document.createElement('canvas');
  skidCanvas.width = WORLD.w; skidCanvas.height = WORLD.h;
  skidCtx = skidCanvas.getContext('2d');
  skidCtx.translate(-WORLD.minX, -WORLD.minY);
  particles = [];
  screen = 'grid';
  announce(`${track.def.name}. ${track.def.laps} laps against seven rivals.`);
}

function useItem(kart) {
  if (!kart.item || kart.roulette > 0 || kart.spinTime > 0 || kart.finished) return;
  const item = kart.item;
  kart.item = null;
  kart.itemCooldown = 2.5 + rand() * 4;
  if (item === 'boost') { kart.boostTime = Math.max(kart.boostTime, 1.7); if (kart.isPlayer) sfx('boost'); }
  else if (item === 'triple') { kart.boostTime = Math.max(kart.boostTime, 1.1); kart.boostQueue = 2; if (kart.isPlayer) sfx('boost'); }
  else if (item === 'shield') { kart.shield = 14; }
  else if (item === 'oil') {
    race.slicks.push({
      x: kart.x - Math.cos(kart.angle) * 34, y: kart.y - Math.sin(kart.angle) * 34,
      angle: kart.angle, owner: kart, age: 0,
    });
    if (race.slicks.length > 26) race.slicks.shift();
  } else if (item === 'rocket' || item === 'magnet') {
    // Target the kart directly ahead in the standings.
    let target = null;
    for (const other of race.karts) {
      if (other.position === kart.position - 1 && !other.finished) target = other;
    }
    if (item === 'rocket') {
      race.rockets.push({
        x: kart.x + Math.cos(kart.angle) * 30, y: kart.y + Math.sin(kart.angle) * 30,
        angle: kart.angle, target, owner: kart, life: 5.5,
      });
      if (kart.isPlayer || (target && target.isPlayer)) sfx('rocket');
      if (target && target.isPlayer) showBanner('⚠ ROCKET INCOMING!', 'Drift, shield, or pray', 1.4, '#ff5d5d');
    } else if (target) {
      kart.magnetTarget = target; kart.magnetTime = 1.6;
      if (kart.isPlayer) sfx('boost');
    } else {
      kart.boostTime = Math.max(kart.boostTime, 1.2);
    }
  }
}

function spawnParticles(x, y, color, count, speed, life, size, gravity = 0) {
  for (let i = 0; i < count; i++) {
    const a = rand() * 6.29, v = speed * (0.3 + rand() * 0.9);
    particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - gravity,
      life: life * (0.6 + rand() * 0.8), maxLife: life, color, size: size * (0.6 + rand()),
    });
  }
  if (particles.length > 700) particles.splice(0, particles.length - 700);
}

function handleEvents(events) {
  for (const e of events) {
    const k = e.kart;
    if (e.type === 'flame') {
      particles.push({
        x: k.x - Math.cos(k.angle) * 24, y: k.y - Math.sin(k.angle) * 24,
        vx: -k.vx * 0.25 + (rand() - 0.5) * 40, vy: -k.vy * 0.25 + (rand() - 0.5) * 40,
        life: 0.32, maxLife: 0.32, color: rand() > 0.45 ? '#00f5d4' : '#ffb703', size: 7 + rand() * 7,
      });
    } else if (e.type === 'driftSmoke') {
      spawnParticles(k.x - Math.cos(k.angle) * 14, k.y - Math.sin(k.angle) * 14,
        k.drift > 1.05 ? 'rgba(247,37,133,0.8)' : 'rgba(240,240,255,0.75)', 2, 46, 0.55, 8);
    } else if (e.type === 'dust') {
      spawnParticles(k.x, k.y, 'rgba(210,190,150,0.7)', 1, 60, 0.6, 9);
    } else if (e.type === 'driftBoost') {
      if (k.isPlayer) { sfx('driftBoost'); showBanner(e.big ? 'COMET DRIFT!' : 'Drift boost!', '', 0.7, '#4cc9f0'); }
      spawnParticles(k.x, k.y, '#4cc9f0', 16, 190, 0.5, 6);
    } else if (e.type === 'boost') {
      if (k.isPlayer) sfx('boost');
    } else if (e.type === 'hit') {
      spawnParticles(k.x, k.y, '#ffd166', 26, 260, 0.7, 7);
      spawnParticles(k.x, k.y, k.racer.color, 14, 180, 0.8, 8);
      if (k.isPlayer) { sfx('hit'); showBanner('SPUN OUT!', 'Shake it off — items love a comeback', 1.3, '#ff5d5d'); }
      else if (e.source && e.source.isPlayer) showBanner(`💥 ${k.racer.name} spun out!`, '', 1.1, '#ffd166');
    } else if (e.type === 'shieldPop') {
      spawnParticles(k.x, k.y, '#4cc9f0', 30, 240, 0.6, 6);
      if (k.isPlayer) { sfx('shieldPop'); showBanner('SHIELD SAVED YOU!', '', 1.1, '#4cc9f0'); }
    }
  }
}

function updateRace(dt) {
  const events = [];
  if (screen === 'grid') {
    race.countdown -= dt;
    const count = Math.ceil(race.countdown - 0.6);
    if (count !== race.lastCount && count >= 1 && count <= 3) { race.lastCount = count; sfx('count'); }
    if (race.countdown <= 0.6 && race.lastCount !== 0) {
      race.lastCount = 0; sfx('go');
      showBanner('GO!', `${race.track.def.name} — ${race.track.def.laps} laps`, 1.2, '#06d6a0');
      screen = 'race';
    }
    // Revving on the grid: small shake, no movement yet.
    for (const kart of race.karts) kart.steerVis = Math.sin(elapsed * 30 + kart.x) * 0.04;
    updateCamera(dt);
    return;
  }
  race.time += dt;

  for (const kart of race.karts) {
    let controls;
    if (kart.finished) {
      controls = aiControls(kart, race.track, race, dt);
      controls.throttle = Math.min(controls.throttle, 0.45);
    } else if (kart.isPlayer) {
      controls = {
        throttle: (keys.up ? 1 : 0) - (keys.down ? 1 : 0),
        steer: (keys.right ? 1 : 0) - (keys.left ? 1 : 0),
        drift: keys.drift,
      };
      if (consumeItemPress() || consumeClick()) useItem(kart);
    } else {
      controls = aiControls(kart, race.track, race, dt);
      if (aiWantsItem(kart, race, dt)) useItem(kart);
    }
    if (kart.shield > 0) kart.shield -= dt;
    if (kart.roulette > 0) {
      kart.roulette -= dt;
      if (kart.roulette <= 0 && kart.isPlayer) {
        sfx('item');
        showBanner(`${ITEMS[kart.item].icon} ${ITEMS[kart.item].name}!`, ITEMS[kart.item].blurb, 1.15, ITEMS[kart.item].color);
      }
    }
    if (kart.magnetTime > 0 && kart.magnetTarget) {
      kart.magnetTime -= dt;
      const t = kart.magnetTarget;
      const dx = t.x - kart.x, dy = t.y - kart.y, d = Math.hypot(dx, dy) || 1;
      if (d > 70) { kart.vx += (dx / d) * 620 * dt; kart.vy += (dy / d) * 620 * dt; }
      if (rand() < 0.6) spawnParticles(kart.x, kart.y, '#9b5de5', 1, 30, 0.4, 6);
    }

    const prevFrac = kart.idx / race.track.samples.length;
    stepKart(kart, controls, race.track, dt, events);
    const frac = kart.idx / race.track.samples.length;
    // Unwrap lap progress across the start line.
    let delta = frac - prevFrac;
    if (delta < -0.5) delta += 1;
    else if (delta > 0.5) delta -= 1;
    if (Math.abs(delta) < 0.05) kart.progress += delta;

    const lapNow = Math.floor(kart.progress) + 1;
    if (!kart.finished && lapNow > kart.lap) {
      const lapTime = race.time - kart.lapStart;
      if (kart.lap >= 1 && lapTime > 8 && (!kart.bestLap || lapTime < kart.bestLap)) kart.bestLap = lapTime;
      kart.lap = lapNow;
      kart.lapStart = race.time;
      if (kart.isPlayer && lapNow <= race.track.def.laps) {
        sfx('lap');
        if (lapNow === race.track.def.laps) showBanner('🏁 FINAL LAP!', 'Everything you have, now', 1.6, '#ffd166');
        else showBanner(`LAP ${lapNow}`, `last lap ${formatTime(lapTime)}`, 1.3, '#8be9fd');
      }
    }
    if (!kart.finished && kart.progress >= race.track.def.laps) {
      kart.finished = true;
      kart.finishTime = race.time;
      race.finishedCount++;
      spawnParticles(kart.x, kart.y, '#ffd166', 40, 320, 1.1, 7, 60);
      if (kart.isPlayer) {
        sfx('finish');
        showBanner('🏁 FINISH!', `You crossed ${['1st', '2nd', '3rd'][kart.position - 1] || kart.position + 'th'}`, 2.4, '#06d6a0');
        setTimeout(() => { if (screen === 'race') screen = 'results'; }, 2600);
      }
    }

    // Skid marks while drifting or sliding hard.
    const sliding = kart.drift > 0 || (kart.spinTime > 0 && kart.speed > 130);
    if (sliding && skidCtx) {
      skidCtx.strokeStyle = 'rgba(18,16,24,0.5)';
      skidCtx.lineWidth = 6; skidCtx.lineCap = 'round';
      for (const side of [-13, 13]) {
        const wx = kart.x + Math.cos(kart.angle + Math.PI / 2) * side - Math.cos(kart.angle) * 13;
        const wy = kart.y + Math.sin(kart.angle + Math.PI / 2) * side - Math.sin(kart.angle) * 13;
        const key = side < 0 ? 'skidL' : 'skidR';
        if (kart[key]) {
          skidCtx.beginPath(); skidCtx.moveTo(kart[key].x, kart[key].y); skidCtx.lineTo(wx, wy); skidCtx.stroke();
        }
        kart[key] = { x: wx, y: wy };
      }
    } else { kart.skidL = null; kart.skidR = null; }
  }
  collideKarts(race.karts);

  // Standings by total progress (finished karts keep their finish order).
  const ordered = [...race.karts].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  ordered.forEach((kart, i) => { kart.position = i + 1; });

  // Item boxes: pickup starts the roulette.
  for (const box of race.boxes) {
    if (!box.active) {
      box.timer -= dt;
      if (box.timer <= 0) box.active = true;
      continue;
    }
    for (const kart of race.karts) {
      if (kart.finished || kart.item || kart.roulette > 0) continue;
      if (Math.hypot(kart.x - box.x, kart.y - box.y) < 40) {
        box.active = false; box.timer = 5;
        kart.item = drawItem(kart.position, race.karts.length, rand);
        kart.roulette = 0.85;
        spawnParticles(box.x, box.y, '#ffb703', 18, 200, 0.55, 6);
        break;
      }
    }
  }
  // Boost pads.
  for (const pad of race.pads) {
    for (const kart of race.karts) {
      if (Math.hypot(kart.x - pad.x, kart.y - pad.y) < 52 && kart.boostTime < 0.85) {
        kart.boostTime = 0.95;
        if (kart.isPlayer) sfx('boost');
      }
    }
  }
  // Oil slicks.
  for (const slick of race.slicks) {
    slick.age += dt;
    for (const kart of race.karts) {
      if (kart === slick.owner && slick.age < 1.2) continue;
      if (Math.hypot(kart.x - slick.x, kart.y - slick.y) < 30 && kart.speed > 90) {
        if (hitKart(kart, events, slick.owner)) slick.age = 999;
      }
    }
  }
  race.slicks = race.slicks.filter((s) => s.age < 26);
  // Rockets home gently, then spin exactly one kart.
  for (const rocket of race.rockets) {
    rocket.life -= dt;
    if (rocket.target && !rocket.target.finished) {
      const desired = Math.atan2(rocket.target.y - rocket.y, rocket.target.x - rocket.x);
      let diff = desired - rocket.angle;
      while (diff > Math.PI) diff -= 2 * Math.PI;
      while (diff < -Math.PI) diff += 2 * Math.PI;
      rocket.angle += Math.max(-2.5 * dt, Math.min(2.5 * dt, diff));
    }
    rocket.x += Math.cos(rocket.angle) * 560 * dt;
    rocket.y += Math.sin(rocket.angle) * 560 * dt;
    if (rand() < 0.85) spawnParticles(rocket.x, rocket.y, 'rgba(255,180,90,0.8)', 1, 24, 0.4, 6);
    for (const kart of race.karts) {
      if (kart === rocket.owner) continue;
      if (Math.hypot(kart.x - rocket.x, kart.y - rocket.y) < 32) {
        hitKart(kart, events, rocket.owner);
        rocket.life = 0;
        break;
      }
    }
  }
  race.rockets = race.rockets.filter((r) => r.life > 0);

  // Wrong-way nudge for the player.
  const player = race.player;
  if (!player.finished && player.forwardSpeed < -60 && !race.warnedWrongWay) {
    race.warnedWrongWay = true;
    showBanner('WRONG WAY!', 'Turn around, champion', 1.2, '#ff5d5d');
    setTimeout(() => { race.warnedWrongWay = false; }, 4000);
  }

  handleEvents(events);
  updateCamera(dt);
  engineSound(Math.min(Math.abs(player.forwardSpeed || 0) / 460, 1.25), player.drift > 0, true);
  musicTick(dt, true);
}

function updateCamera(dt) {
  const player = race.player;
  const lookX = player.x + player.vx * 0.34, lookY = player.y + player.vy * 0.34;
  const blend = Math.min(dt * 4.2, 1);
  race.camX += (lookX - race.camX) * blend;
  race.camY += (lookY - race.camY) * blend;
}

function drawRace() {
  const theme = race.track.def.theme;
  const zoom = Math.max(0.66, Math.min(1.16, Math.min(W, H * 1.5) / 1040));
  ctx.fillStyle = theme.groundDark;
  ctx.fillRect(0, 0, W, H);
  const viewW = W / zoom, viewH = H / zoom;
  const camX = Math.max(WORLD.minX + viewW / 2 - 60, Math.min(WORLD.minX + WORLD.w - viewW / 2 + 60, race.camX));
  const camY = Math.max(WORLD.minY + viewH / 2 - 60, Math.min(WORLD.minY + WORLD.h - viewH / 2 + 60, race.camY));
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.scale(zoom, zoom);
  ctx.translate(-camX, -camY);
  ctx.drawImage(race.painted, WORLD.minX, WORLD.minY);
  if (skidCanvas) ctx.drawImage(skidCanvas, WORLD.minX, WORLD.minY);

  // Start gantry banner over the line
  const s0 = race.track.samples[0];
  ctx.save();
  ctx.translate(s0.x, s0.y); ctx.rotate(Math.atan2(s0.ty, s0.tx));
  const half = race.track.width / 2;
  ctx.fillStyle = '#23232f';
  ctx.fillRect(-7, -half - 34, 14, 30); ctx.fillRect(-7, half + 4, 14, 30);
  ctx.fillStyle = theme.accent;
  ctx.beginPath(); ctx.roundRect(-16, -half - 6, 32, race.track.width + 12, 8); ctx.fill();
  ctx.save(); ctx.rotate(Math.PI / 2);
  ctx.fillStyle = '#23232f'; ctx.font = '900 18px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('★ COMET KART ★', 0, 6);
  ctx.restore(); ctx.restore();

  for (const pad of race.pads) drawBoostPad(ctx, pad, elapsed);
  for (const slick of race.slicks) drawSlick(ctx, slick);
  for (const box of race.boxes) drawItemBox(ctx, box, elapsed);
  for (const rocket of race.rockets) drawRocket(ctx, rocket, elapsed);
  const byY = [...race.karts].sort((a, b) => a.y - b.y);
  for (const kart of byY) drawKart(ctx, kart, elapsed);

  for (const p of particles) {
    ctx.globalAlpha = Math.max(p.life / p.maxLife, 0) * 0.9;
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, 6.29); ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.restore();

  // Sunset / night vignette + boost speed streaks
  const vig = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.42, W / 2, H / 2, Math.max(W, H) * 0.75);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, theme.night ? 'rgba(8,4,30,0.5)' : 'rgba(80,30,60,0.28)');
  ctx.fillStyle = vig; ctx.fillRect(0, 0, W, H);
  if (race.player.boostTime > 0 && screen === 'race') {
    ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    for (let i = 0; i < 14; i++) {
      const a = rand() * 6.29, r0 = Math.min(W, H) * (0.36 + rand() * 0.2);
      ctx.beginPath();
      ctx.moveTo(W / 2 + Math.cos(a) * r0, H / 2 + Math.sin(a) * r0);
      ctx.lineTo(W / 2 + Math.cos(a) * (r0 + 70), H / 2 + Math.sin(a) * (r0 + 70));
      ctx.stroke();
    }
  }

  drawHud(ctx, W, H, race, elapsed);

  if (screen === 'grid') {
    const count = Math.ceil(race.countdown - 0.6);
    // Start lights
    const lx = W / 2, ly = H * 0.165;
    ctx.fillStyle = 'rgba(16,12,34,0.8)';
    ctx.beginPath(); ctx.roundRect(lx - 118, ly - 40, 236, 80, 18); ctx.fill();
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = count <= 3 - i && count >= 1 ? '#e63946' : 'rgba(255,255,255,0.18)';
      ctx.beginPath(); ctx.arc(lx - 66 + i * 66, ly, 25, 0, 6.29); ctx.fill();
    }
    if (count >= 1 && count <= 3) drawBanner(ctx, W, H, String(count), 'Hold ↑ to launch — drift with SHIFT', '#ffd166', 0.8, 0.345);
  }
  if (banner && elapsed < banner.until) drawBanner(ctx, W, H, banner.text, banner.sub, banner.color);
}

// ---- Title / track select -------------------------------------------------
function drawTitle() {
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#2b1055'); grad.addColorStop(0.55, '#7597de'); grad.addColorStop(1, '#ff9e7d');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
  // Paper moon + stars + string lights
  ctx.fillStyle = '#fff3d6';
  ctx.beginPath(); ctx.arc(W * 0.86, H * 0.16, 46, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#2b1055';
  ctx.beginPath(); ctx.arc(W * 0.86 + 26, H * 0.16 - 12, 40, 0, 6.29); ctx.fill();
  for (let i = 0; i < 90; i++) {
    ctx.fillStyle = `rgba(255,255,255,${0.35 + ((i * 37) % 10) / 16})`;
    ctx.fillRect((i * 173) % W, (i * 97) % (H * 0.5), 2.4, 2.4);
  }
  for (let row = 0; row < 2; row++) {
    ctx.strokeStyle = 'rgba(20,12,40,0.6)'; ctx.lineWidth = 2.5;
    ctx.beginPath();
    for (let x = 0; x <= W; x += 24) {
      const y = 26 + row * 52 + Math.sin(x / W * Math.PI * 3 + row) * 16 + 18;
      if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
    const colors = ['#ffd166', '#ef476f', '#06d6a0', '#4cc9f0', '#f72585'];
    for (let x = 30; x < W; x += 64) {
      const y = 26 + row * 52 + Math.sin(x / W * Math.PI * 3 + row) * 16 + 24;
      ctx.fillStyle = colors[Math.floor(x / 64 + row * 2) % colors.length];
      ctx.beginPath(); ctx.arc(x, y, 6.5, 0, 6.29); ctx.fill();
    }
  }

  ctx.textAlign = 'center';
  ctx.font = '900 30px system-ui, sans-serif'; ctx.fillStyle = '#ffd166';
  ctx.fillText('★ ★ ★', W / 2, H * 0.125);
  ctx.font = '900 86px system-ui, sans-serif';
  ctx.lineWidth = 14; ctx.strokeStyle = 'rgba(27,16,53,0.9)'; ctx.lineJoin = 'round';
  ctx.strokeText('COMET KART', W / 2, H * 0.125 + 82);
  ctx.fillStyle = '#ffffff'; ctx.fillText('COMET KART', W / 2, H * 0.125 + 82);
  ctx.font = '900 86px system-ui, sans-serif';
  ctx.strokeText('CARNIVAL', W / 2, H * 0.125 + 168);
  const titleGrad = ctx.createLinearGradient(W / 2 - 320, 0, W / 2 + 320, 0);
  titleGrad.addColorStop(0, '#ffd166'); titleGrad.addColorStop(0.5, '#ef476f'); titleGrad.addColorStop(1, '#4cc9f0');
  ctx.fillStyle = titleGrad; ctx.fillText('CARNIVAL', W / 2, H * 0.125 + 168);
  ctx.font = '700 24px system-ui, sans-serif'; ctx.fillStyle = '#fff3d6';
  ctx.fillText('Eight karts · three laps · drift, boost, and steal the finish', W / 2, H * 0.125 + 212);

  // Track cards with real minimap outlines
  const cardW = Math.min(340, W * 0.29), cardH = 190, gap = 26;
  const totalW = cardW * 3 + gap * 2;
  TRACKS.forEach((def, i) => {
    const x = W / 2 - totalW / 2 + i * (cardW + gap), y = H * 0.125 + 246;
    const selected = i === selectedTrack;
    ctx.fillStyle = selected ? 'rgba(255,243,214,0.97)' : 'rgba(27,16,53,0.72)';
    ctx.beginPath(); ctx.roundRect(x, y, cardW, cardH, 20); ctx.fill();
    ctx.strokeStyle = selected ? '#ffd166' : 'rgba(255,255,255,0.35)';
    ctx.lineWidth = selected ? 5 : 2.5;
    ctx.beginPath(); ctx.roundRect(x, y, cardW, cardH, 20); ctx.stroke();
    const track = buildTrack(def);
    const s = track.samples;
    ctx.beginPath();
    for (let j = 0; j <= s.length; j += 5) {
      const a = s[j % s.length];
      const px = x + cardW / 2 + (a.x / WORLD.w) * (cardW - 56);
      const py = y + 66 + (a.y / WORLD.h) * 108;
      if (j === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.strokeStyle = selected ? def.theme.road : '#cfc7ff';
    ctx.lineWidth = 11; ctx.lineJoin = 'round'; ctx.stroke();
    ctx.strokeStyle = def.theme.kerbA; ctx.lineWidth = 3.5; ctx.stroke();
    ctx.fillStyle = selected ? '#2b1055' : '#ffffff';
    ctx.font = '900 18px system-ui, sans-serif';
    ctx.fillText(def.name, x + cardW / 2, y + 140);
    ctx.font = '600 15.5px system-ui, sans-serif';
    ctx.fillStyle = selected ? '#5b4a7a' : '#cfc7ff';
    wrapText(def.tagline, x + cardW / 2, y + 163, cardW - 36, 18, 2);
    if (pointer.clicked && pointer.x > x && pointer.x < x + cardW && pointer.y > y && pointer.y < y + cardH) {
      if (selectedTrack === i) startSelected();
      else { selectedTrack = i; sfx('click'); }
    }
  });

  const by = H * 0.125 + 246 + cardH + 34;
  ctx.fillStyle = '#06d6a0';
  ctx.beginPath(); ctx.roundRect(W / 2 - 190, by, 380, 66, 18); ctx.fill();
  ctx.fillStyle = '#07332a'; ctx.font = '900 31px system-ui, sans-serif';
  ctx.fillText('🏁  START RACE', W / 2, by + 44);
  if (pointer.clicked && Math.abs(pointer.x - W / 2) < 190 && pointer.y > by && pointer.y < by + 66) startSelected();

  ctx.font = '600 19px system-ui, sans-serif'; ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.fillText('← → steer · ↑ accelerate · ↓ brake · SHIFT drift for boost · SPACE item · P pause · M mute', W / 2, by + 104);
  ctx.font = '600 16px system-ui, sans-serif'; ctx.fillStyle = 'rgba(255,243,214,0.8)';
  ctx.fillText('Grab ? boxes — trailing racers draw rockets and triple boosts. Find each track’s shortcut!', W / 2, by + 132);
}

function wrapText(text, x, y, maxWidth, lineHeight, maxLines) {
  const words = text.split(' ');
  let line = '', lines = 0;
  for (const word of words) {
    if (ctx.measureText(line + word).width > maxWidth && line) {
      ctx.fillText(line.trim(), x, y + lines * lineHeight);
      line = ''; lines++;
      if (lines >= maxLines) return;
    }
    line += word + ' ';
  }
  if (line && lines < maxLines) ctx.fillText(line.trim(), x, y + lines * lineHeight);
}

function startSelected() {
  initAudio(); sfx('click');
  newRace(selectedTrack);
}

// ---- Results / podium ------------------------------------------------------
function drawResults() {
  drawRace();
  ctx.fillStyle = 'rgba(16,10,36,0.72)';
  ctx.fillRect(0, 0, W, H);
  const ordered = [...race.karts].sort((a, b) => a.position - b.position);
  ctx.textAlign = 'center';
  ctx.font = '900 64px system-ui, sans-serif';
  ctx.lineWidth = 11; ctx.strokeStyle = 'rgba(16,12,34,0.9)'; ctx.lineJoin = 'round';
  const headline = ordered[0].isPlayer ? '🏆 YOU WIN THE CARNIVAL!' : `${ordered[0].racer.name} takes the crown`;
  ctx.strokeText(headline, W / 2, H * 0.16);
  ctx.fillStyle = '#ffd166'; ctx.fillText(headline, W / 2, H * 0.16);
  ctx.font = '700 23px system-ui, sans-serif'; ctx.fillStyle = '#ffffff';
  ctx.fillText(`${race.track.def.name} · your best lap ${formatTime(race.player.bestLap)}`, W / 2, H * 0.16 + 42);

  // Podium blocks for the top three, karts parked on top
  const baseY = H * 0.62, heights = [150, 104, 76], order = [1, 0, 2];
  order.forEach((place, col) => {
    const kart = ordered[place];
    if (!kart) return;
    const x = W / 2 + (col - 1) * 230, h = heights[place];
    ctx.fillStyle = ['#ffd166', '#d9dee6', '#e0a370'][place];
    ctx.beginPath(); ctx.roundRect(x - 92, baseY - h, 184, h, 12); ctx.fill();
    ctx.fillStyle = 'rgba(27,16,53,0.85)';
    ctx.font = '900 54px system-ui, sans-serif';
    ctx.fillText(String(place + 1), x, baseY - h + 62);
    ctx.save();
    ctx.translate(x, baseY - h - 34);
    ctx.scale(1.35, 1.35);
    const ghost = { ...kart, x: 0, y: 0, angle: 0, isPlayer: false, shield: 0, hideTag: true };
    drawKart(ctx, ghost, elapsed);
    ctx.restore();
    ctx.font = '900 26px system-ui, sans-serif'; ctx.fillStyle = '#ffffff';
    ctx.fillText(kart.racer.name + (kart.isPlayer ? ' (you)' : ''), x, baseY + 36);
    ctx.font = '600 18px system-ui, sans-serif'; ctx.fillStyle = '#cfc7ff';
    ctx.fillText(kart.finished ? formatTime(kart.finishTime) : 'still racing…', x, baseY + 62);
  });

  // Full classification under the podium
  ctx.font = '700 19px system-ui, sans-serif';
  ordered.slice(3).forEach((kart, i) => {
    ctx.fillStyle = kart.isPlayer ? '#ffd166' : '#e8e3ff';
    ctx.fillText(`${i + 4}. ${kart.racer.name}${kart.isPlayer ? ' (you)' : ''}`, W / 2 + (i - 2) * 150, baseY + 112);
  });

  const by = baseY + 140;
  ctx.fillStyle = '#06d6a0';
  ctx.beginPath(); ctx.roundRect(W / 2 - 330, by, 310, 60, 16); ctx.fill();
  ctx.fillStyle = '#07332a'; ctx.font = '900 26px system-ui, sans-serif';
  ctx.fillText('↻ RACE AGAIN', W / 2 - 175, by + 40);
  ctx.fillStyle = '#ffd166';
  ctx.beginPath(); ctx.roundRect(W / 2 + 20, by, 310, 60, 16); ctx.fill();
  ctx.fillStyle = '#4a2c00';
  ctx.fillText('CHANGE TRACK', W / 2 + 175, by + 40);
  if (pointer.clicked && pointer.y > by && pointer.y < by + 60) {
    if (pointer.x > W / 2 - 330 && pointer.x < W / 2 - 20) startSelected();
    else if (pointer.x > W / 2 + 20 && pointer.x < W / 2 + 330) { screen = 'title'; sfx('click'); }
  }
}

// ---- Screenshot staging (?shot=grid|race|night|finish) ---------------------
// Deterministic scenes rendered by the game's own code for screenshots/.
function stageShot(name) {
  if (name === 'title') { screen = 'title'; return; }
  const trackIdx = name === 'night' ? 2 : 0;
  selectedTrack = trackIdx;
  newRace(trackIdx);
  const track = race.track;
  if (name === 'grid') {
    race.countdown = 2.2; race.lastCount = 2;
    race.camX = race.player.x; race.camY = race.player.y - 60;
    return;
  }
  screen = 'race';
  // Mid-race pack: player P3 on lap 2, rivals around, items in flight.
  const spots = [
    { f: 0.312, lat: -20 }, { f: 0.33, lat: 28 }, { f: 0.3, lat: 36 },
    { f: 0.291, lat: -42 }, { f: 0.342, lat: -30 }, { f: 0.281, lat: 10 },
    { f: 0.271, lat: -28 }, { f: 0.26, lat: 32 },
  ];
  race.karts.forEach((kart, i) => {
    const p = pointAt(track, spots[i].f, spots[i].lat);
    kart.x = p.x; kart.y = p.y; kart.angle = p.angle; kart.idx = p.idx;
    kart.progress = 1 + spots[i].f;
    kart.lap = 2; kart.lapStart = 21;
    kart.vx = Math.cos(p.angle) * 360; kart.vy = Math.sin(p.angle) * 360;
    kart.forwardSpeed = 360; kart.speed = 360;
  });
  race.time = 38.6;
  race.player.bestLap = 16.4;
  race.player.item = name === 'night' ? 'rocket' : 'boost';
  race.player.boostTime = 0.9;
  race.karts[1].shield = 9;
  race.karts[3].drift = 0.8; race.karts[3].angle += 0.42;
  const ahead = pointAt(track, 0.345, -16);
  race.slicks.push({ x: ahead.x, y: ahead.y, angle: ahead.angle, owner: race.karts[5], age: 3 });
  const rp = pointAt(track, 0.33, 10);
  race.rockets.push({ x: rp.x, y: rp.y, angle: rp.angle, target: race.karts[5], owner: race.player, life: 4 });
  for (let i = 0; i < 46; i++) {
    const k = race.karts[i % race.karts.length];
    spawnParticles(k.x - Math.cos(k.angle) * 24, k.y - Math.sin(k.angle) * 24,
      i % 3 ? '#ffb703' : '#00f5d4', 1, 60, 0.5, 8);
  }
  const ordered = [...race.karts].sort((a, b) => b.progress - a.progress);
  ordered.forEach((kart, i) => { kart.position = i + 1; });
  race.camX = race.player.x + Math.cos(race.player.angle) * 55;
  race.camY = race.player.y + Math.sin(race.player.angle) * 55;
  showBanner(name === 'night' ? '🌙 NEON HARBOR' : 'LAP 2', name === 'night' ? 'Rockets under the string lights' : 'Boost lit — P3 and hunting', 99, '#ffd166');
  if (name === 'finish') {
    screen = 'results';
    race.karts.forEach((kart, i) => {
      kart.finished = i < 6;
      kart.finishTime = 49.2 + i * 1.6;
      kart.progress = 3 + (8 - i) * 0.01;
    });
    const order2 = [race.player, race.karts[1], race.karts[3], race.karts[2], race.karts[5], race.karts[4], race.karts[6], race.karts[7]];
    order2.forEach((kart, i) => { kart.position = i + 1; });
    race.player.bestLap = 15.8;
    banner = null;
  }
}

// ---- Main loop --------------------------------------------------------------
let paused = false;
initInput(canvas, (code) => {
  initAudio();
  if (code === 'KeyM') { toggleMute(); showBanner(isMuted() ? '🔇 MUTED' : '🔊 SOUND ON', '', 0.8, '#ffffff'); }
  if (code === 'KeyP' && (screen === 'race' || screen === 'grid')) paused = !paused;
  if (screen === 'title') {
    if (code === 'ArrowLeft' || code === 'KeyA') selectedTrack = (selectedTrack + TRACKS.length - 1) % TRACKS.length;
    if (code === 'ArrowRight' || code === 'KeyD') selectedTrack = (selectedTrack + 1) % TRACKS.length;
    if (code === 'Enter' || code === 'Space') startSelected();
  } else if (screen === 'results' && code === 'Enter') startSelected();
  else if (code === 'Escape' && screen !== 'title') { screen = 'title'; paused = false; }
});
canvas.addEventListener('pointerdown', () => initAudio());

if (shotMode) stageShot(shotMode);
else announce('Comet Kart Carnival. Pick a track and press Enter to race.');

function frame(now) {
  const dt = Math.min((now - lastTime) / 1000, 0.05);
  lastTime = now;
  elapsed += dt;

  if (!paused) {
    if (screen === 'grid' || screen === 'race') {
      if (!shotMode) updateRace(dt);
      else if (screen === 'grid') { /* frozen grid scene */ }
    }
    for (const p of particles) {
      p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt;
      p.vx *= Math.pow(0.4, dt); p.vy *= Math.pow(0.4, dt);
    }
    particles = particles.filter((p) => p.life > 0);
  }

  if (screen === 'title') drawTitle();
  else if (screen === 'results') drawResults();
  else if (race) drawRace();
  if (paused) drawBanner(ctx, W, H, '⏸ PAUSED', 'Press P to keep racing', '#ffffff');
  pointer.clicked = false;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
