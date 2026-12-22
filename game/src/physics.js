// Kart physics: arcade grip model. Velocity splits into forward/lateral
// parts; grip kills the lateral part, drifting keeps it and charges a boost.
// Grass and sand drag hard, boost pads and items shove you past top speed.

import { locate } from './tracks.js';

export const RACERS = [
  { name: 'You', color: '#e63946', trim: '#ffd166', helmet: '#fff3d6' },
  { name: 'Pippa', color: '#118ab2', trim: '#8be9fd', helmet: '#e0fbfc' },
  { name: 'Mango', color: '#f4a261', trim: '#264653', helmet: '#ffe8d6' },
  { name: 'Juno', color: '#9b5de5', trim: '#f15bb5', helmet: '#feeafa' },
  { name: 'Basil', color: '#2a9d8f', trim: '#e9c46a', helmet: '#f1faee' },
  { name: 'Cleo', color: '#ef476f', trim: '#ffd166', helmet: '#fff0f3' },
  { name: 'Otter', color: '#4361ee', trim: '#4cc9f0', helmet: '#eaf6ff' },
  { name: 'Wren', color: '#606c38', trim: '#dda15e', helmet: '#fefae0' },
];

export function makeKart(racer, isPlayer, skill) {
  return {
    racer, isPlayer, skill,
    x: 0, y: 0, vx: 0, vy: 0, angle: 0, steerVis: 0,
    idx: 0, lat: 0, progress: 0, lap: 1, position: 8,
    drift: 0, driftDir: 0, boostTime: 0, boostQueue: 0,
    spinTime: 0, shield: 0, item: null, roulette: 0,
    offTrack: false, finished: false, finishTime: 0, bestLap: 0, lapStart: 0,
    aiOffset: 0, aiWander: Math.random() * 6.28, itemCooldown: 2 + Math.random() * 4,
    skidL: null, skidR: null, wheelSpin: 0,
  };
}

// controls: { throttle -1..1, steer -1..1, drift bool }
export function stepKart(kart, controls, track, dt, events) {
  const fx = Math.cos(kart.angle), fy = Math.sin(kart.angle);
  let fSpeed = kart.vx * fx + kart.vy * fy;
  const latSpeed = -kart.vx * fy + kart.vy * fx;

  const loc = locate(track, kart.x, kart.y, kart.idx);
  kart.idx = loc.idx; kart.lat = loc.lat;
  const half = track.width / 2;
  const sc = track.def.shortcut;
  const inShortcut = sc && Math.hypot(kart.x - sc.x, kart.y - sc.y) < sc.r;
  kart.offTrack = Math.abs(loc.lat) > half && !inShortcut;

  if (kart.spinTime > 0) {
    kart.spinTime -= dt;
    kart.angle += dt * 11 * (kart.spinTime > 0.25 ? 1 : kart.spinTime * 4);
    kart.vx *= Math.pow(0.12, dt); kart.vy *= Math.pow(0.12, dt);
    kart.drift = 0;
  } else {
    const boosting = kart.boostTime > 0;
    if (boosting) kart.boostTime -= dt;
    else if (kart.boostQueue > 0) { kart.boostQueue--; kart.boostTime = 1.1; events.push({ type: 'boost', kart }); }

    const topSpeed = boosting ? 560 : kart.offTrack ? 215 : 415;
    const accel = boosting ? 520 : 330;
    if (controls.throttle > 0) fSpeed += accel * controls.throttle * dt * (fSpeed < topSpeed ? 1 : 0.12);
    else if (controls.throttle < 0) fSpeed += (fSpeed > 12 ? -560 : -190) * dt;
    // drag toward top speed / rolling resistance
    const drag = kart.offTrack ? 1.5 : 0.32;
    fSpeed -= fSpeed * drag * dt * (Math.abs(fSpeed) > topSpeed ? 2.4 : 0.55);
    if (controls.throttle === 0) fSpeed -= fSpeed * 0.7 * dt;

    const speedRatio = Math.min(Math.abs(fSpeed) / 415, 1.3);
    const wantDrift = controls.drift && Math.abs(controls.steer) > 0.15 && fSpeed > 190 && !kart.offTrack;
    if (wantDrift && kart.drift === 0) kart.driftDir = Math.sign(controls.steer);
    if (wantDrift) {
      kart.drift = Math.min(kart.drift + dt, 1.6);
      kart.angle += kart.driftDir * (1.55 + 0.55 * Math.abs(controls.steer)) * dt * (0.55 + speedRatio * 0.6);
      if (kart.isPlayer && Math.random() < 0.75) events.push({ type: 'driftSmoke', kart });
    } else {
      if (kart.drift > 0.45 && fSpeed > 120) {
        kart.boostTime = Math.max(kart.boostTime, kart.drift > 1.05 ? 1.15 : 0.6);
        events.push({ type: 'driftBoost', kart, big: kart.drift > 1.05 });
      }
      kart.drift = 0;
      const turn = 2.35 * Math.min(speedRatio * 1.6, 1) * (fSpeed < 0 ? -1 : 1);
      kart.angle += controls.steer * turn * dt;
    }
    kart.steerVis += ((controls.steer * 0.5) - kart.steerVis) * Math.min(dt * 10, 1);

    const nfx = Math.cos(kart.angle), nfy = Math.sin(kart.angle);
    const grip = kart.drift > 0 ? 2.1 : kart.offTrack ? 5.5 : 9.5;
    const keepLat = Math.exp(-grip * dt);
    kart.vx = nfx * fSpeed - nfy * latSpeed * keepLat;
    kart.vy = nfy * fSpeed + nfx * latSpeed * keepLat;
    if (boosting && Math.random() < 0.9) events.push({ type: 'flame', kart });
    if (kart.offTrack && Math.abs(fSpeed) > 90 && Math.random() < 0.6) events.push({ type: 'dust', kart });
  }

  kart.x += kart.vx * dt;
  kart.y += kart.vy * dt;
  kart.wheelSpin += Math.hypot(kart.vx, kart.vy) * dt * 0.09;
  kart.speed = Math.hypot(kart.vx, kart.vy);
  kart.forwardSpeed = kart.vx * Math.cos(kart.angle) + kart.vy * Math.sin(kart.angle);
}

// Gentle kart-to-kart bumps: push apart, trade a little speed, never tunnel.
export function collideKarts(karts) {
  for (let i = 0; i < karts.length; i++) {
    for (let j = i + 1; j < karts.length; j++) {
      const a = karts[i], b = karts[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d2 = dx * dx + dy * dy;
      if (d2 > 0.01 && d2 < 34 * 34) {
        const d = Math.sqrt(d2), push = (34 - d) / 2, ux = dx / d, uy = dy / d;
        a.x -= ux * push; a.y -= uy * push;
        b.x += ux * push; b.y += uy * push;
        const rel = (b.vx - a.vx) * ux + (b.vy - a.vy) * uy;
        if (rel < 0) {
          a.vx += ux * rel * 0.55; a.vy += uy * rel * 0.55;
          b.vx -= ux * rel * 0.55; b.vy -= uy * rel * 0.55;
        }
      }
    }
  }
}

// A hit spins the kart exactly once — unless a bubble shield pops instead.
export function hitKart(kart, events, source) {
  if (kart.finished || kart.spinTime > 0) return false;
  if (kart.shield > 0) {
    kart.shield = 0;
    events.push({ type: 'shieldPop', kart, source });
    return false;
  }
  kart.spinTime = 0.95;
  kart.boostTime = 0; kart.boostQueue = 0;
  events.push({ type: 'hit', kart, source });
  return true;
}
