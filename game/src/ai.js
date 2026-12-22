// Rival drivers: follow the spline with a personal racing line, brake for
// curvature, drift the hairpins, dodge oil when they spot it, and use items.
// Mild rubber-banding keeps the pack honest without feeling scripted.

import { pointAt } from './tracks.js';

function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return d;
}

export function aiControls(kart, track, race, dt) {
  kart.aiWander += dt * 0.35;
  const lookAhead = 0.012 + Math.min(kart.speed || 0, 500) * 0.000045;
  const frac = kart.idx / track.samples.length;
  const lineOffset = Math.sin(kart.aiWander) * track.width * 0.22 + kart.aiOffset;
  const target = pointAt(track, frac + lookAhead, Math.max(-track.width * 0.36, Math.min(track.width * 0.36, lineOffset)));

  // Steer away from oil slicks just ahead on the line.
  let avoidX = 0, avoidY = 0;
  for (const slick of race.slicks) {
    const dx = slick.x - kart.x, dy = slick.y - kart.y;
    const ahead = dx * Math.cos(kart.angle) + dy * Math.sin(kart.angle);
    if (ahead > 10 && ahead < 130 && Math.abs(-dx * Math.sin(kart.angle) + dy * Math.cos(kart.angle)) < 46) {
      avoidX = -Math.sin(kart.angle) * 90 * Math.sign(kart.lat || 1);
      avoidY = Math.cos(kart.angle) * 90 * Math.sign(kart.lat || 1);
    }
  }

  const desired = Math.atan2(target.y + avoidY - kart.y, target.x + avoidX - kart.x);
  const diff = angleDiff(desired, kart.angle);
  const steer = Math.max(-1, Math.min(1, diff * 2.4));

  // Target speed from upcoming curvature, personal skill and rubber-banding.
  const aheadCurve = pointAt(track, frac + 0.02).curve;
  let targetSpeed = 415 * kart.skill * (1 - Math.min(aheadCurve * 1.15, 0.52));
  const gap = race.player.progress - kart.progress; // laps behind/ahead of player
  if (gap > 0.06) targetSpeed *= 1.045;
  else if (gap < -0.06) targetSpeed *= 0.965;
  if (kart.offTrack) targetSpeed = Math.min(targetSpeed, 230);

  const throttle = (kart.forwardSpeed || 0) < targetSpeed ? 1 : -0.35;
  const drift = Math.abs(diff) > 0.52 && (kart.forwardSpeed || 0) > 250 && !kart.offTrack;
  return { throttle, steer, drift };
}

// Decide whether an AI kart fires its item this tick.
export function aiWantsItem(kart, race, dt) {
  if (!kart.item || kart.roulette > 0 || kart.spinTime > 0) return false;
  kart.itemCooldown -= dt;
  if (kart.itemCooldown > 0) return false;
  const item = kart.item;
  if (item === 'shield' || item === 'boost' || item === 'triple') return Math.random() < dt * 0.5;
  if (item === 'oil') return kart.position <= 5 && Math.random() < dt * 0.45;
  if (item === 'rocket' || item === 'magnet') {
    // Only with a kart visibly ahead within range.
    for (const other of race.karts) {
      if (other === kart || other.finished) continue;
      const d = Math.hypot(other.x - kart.x, other.y - kart.y);
      const ahead = (other.x - kart.x) * Math.cos(kart.angle) + (other.y - kart.y) * Math.sin(kart.angle);
      if (d < 620 && ahead > 60) return Math.random() < dt * 0.8;
    }
    return false;
  }
  return false;
}
