/**
 * STRATOS // 60 — Progressive 3-Phase Arena Target Spawner
 * Ensures non-overlapping, fair, high-rhythm target placement across screen sizes.
 */

let nextTargetId = 1;

export function getSpawnProfile(elapsedSec) {
  if (elapsedSec < 20) {
    // Phase 1: Flick Calibration
    return {
      maxTargets: 3,
      spawnIntervalMs: 620,
      weights: { flick: 0.82, reaction: 0.18, strafe: 0, decoy: 0, overdrive: 0 },
    };
  }
  if (elapsedSec < 42) {
    // Phase 2: Tactical Mix (Flick + Strafe + Reaction + Decoys)
    return {
      maxTargets: 4,
      spawnIntervalMs: 520,
      weights: { flick: 0.42, strafe: 0.25, reaction: 0.17, decoy: 0.16, overdrive: 0 },
    };
  }
  // Phase 3: Skyline Overdrive (Fast Clutch Finale)
  return {
    maxTargets: 5,
    spawnIntervalMs: 410,
    weights: { flick: 0.32, strafe: 0.24, reaction: 0.16, decoy: 0.13, overdrive: 0.15 },
  };
}

function pickType(weights, rand = Math.random) {
  const r = rand();
  let acc = 0;
  for (const [type, w] of Object.entries(weights)) {
    acc += w;
    if (r <= acc) return type;
  }
  return 'flick';
}

export function createTarget({ width, height, elapsedSec, existingTargets = [], nowMs = 0, rand = Math.random }) {
  const profile = getSpawnProfile(elapsedSec);
  let type = pickType(profile.weights, rand);

  // Never allow more than 1 decoy at a time so players always have valid targets
  const decoyCount = existingTargets.filter((t) => t.type === 'decoy').length;
  if (type === 'decoy' && decoyCount >= 1) {
    type = 'flick';
  }

  const baseRadius =
    type === 'overdrive' ? 30 :
    type === 'reaction' ? 28 :
    type === 'strafe' ? 33 :
    type === 'decoy' ? 31 : 35;

  const scale = Math.max(0.75, Math.min(1.15, Math.min(width, height) / 700));
  const radius = Math.round(baseRadius * scale);

  const lifetimeMs =
    type === 'reaction' ? 1450 :
    type === 'overdrive' ? 1650 :
    type === 'decoy' ? 2100 :
    type === 'strafe' ? 2600 : 2250;

  const padX = radius + 44;
  const padTop = radius + 92; // Clear HUD bar
  const padBottom = radius + 54;
  const usableW = Math.max(120, width - padX * 2);
  const usableH = Math.max(120, height - padTop - padBottom);

  let x = padX + rand() * usableW;
  let y = padTop + rand() * usableH;

  // Retry up to 18 times to avoid overlapping existing targets
  for (let attempt = 0; attempt < 18; attempt++) {
    const cx = padX + rand() * usableW;
    const cy = padTop + rand() * usableH;
    const overlaps = existingTargets.some((other) => {
      const dx = other.x - cx;
      const dy = other.y - cy;
      return Math.hypot(dx, dy) < other.radius + radius + 26;
    });
    if (!overlaps) {
      x = cx;
      y = cy;
      break;
    }
  }

  const angle = rand() * Math.PI * 2;
  const speed = type === 'strafe' ? (115 + rand() * 75) : (type === 'overdrive' ? 85 : 0);

  return {
    id: nextTargetId++,
    type,
    x,
    y,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    radius,
    bornMs: nowMs,
    lifetimeMs,
    pulsePhase: rand() * Math.PI * 2,
  };
}
