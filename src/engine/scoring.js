/**
 * STRATOS // 60 — Core Scoring, Telemetry & Esports Rank Engine
 * Pure deterministic module (zero DOM dependencies) for easy unit testing.
 */

export const GAME_DURATION_SEC = 60;

export const PHASES = [
  { id: 1, name: 'FLICK CALIBRATION', startSec: 0, endSec: 20, multiplier: 1, accent: '#38BDF8' },
  { id: 2, name: 'TACTICAL MIX', startSec: 20, endSec: 42, multiplier: 1.5, accent: '#34D399' },
  { id: 3, name: 'SKYLINE OVERDRIVE', startSec: 42, endSec: 60, multiplier: 2, accent: '#FBBF24' },
];

export function getPhaseForElapsed(elapsedSec) {
  if (elapsedSec < 20) return PHASES[0];
  if (elapsedSec < 42) return PHASES[1];
  return PHASES[2];
}

/**
 * Evaluate click precision against a target's radius.
 * Returns tier ('CRIT' | 'INNER' | 'OUTER' | 'MISS') and base points.
 */
export function evaluateHitPrecision(distPx, radiusPx, targetType = 'flick') {
  if (distPx > radiusPx) {
    return { hit: false, tier: 'MISS', basePoints: 0 };
  }
  const ratio = distPx / Math.max(radiusPx, 1);
  const typeBonus =
    targetType === 'overdrive' ? 1.8 :
    targetType === 'reaction' ? 1.5 :
    targetType === 'strafe' ? 1.3 : 1.0;

  if (ratio <= 0.36) {
    return { hit: true, tier: 'CRIT', basePoints: Math.round(350 * typeBonus) };
  }
  if (ratio <= 0.72) {
    return { hit: true, tier: 'INNER', basePoints: Math.round(200 * typeBonus) };
  }
  return { hit: true, tier: 'OUTER', basePoints: Math.round(120 * typeBonus) };
}

/**
 * Compute combo multiplier from current hit streak (1.0x up to 5.0x).
 */
export function getComboMultiplier(streak) {
  if (streak <= 1) return 1.0;
  return Math.min(5.0, +(1 + Math.floor(streak / 3) * 0.5).toFixed(1));
}

/**
 * Compute full score delta for a successful target hit.
 */
export function calculateHitScore({ basePoints, streak, phaseMultiplier, reactionMs }) {
  const comboMult = getComboMultiplier(streak);
  const speedBonus = reactionMs > 0 && reactionMs < 420
    ? Math.round((420 - reactionMs) * 0.45)
    : 0;
  const total = Math.round((basePoints + speedBonus) * comboMult * phaseMultiplier);
  return { total, comboMult, speedBonus };
}

export function median(values) {
  if (!values || values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? Math.round((sorted[mid - 1] + sorted[mid]) / 2)
    : Math.round(sorted[mid]);
}

/**
 * Compute comprehensive end-of-round esports scouting telemetry & 5-axis radar metrics (0-100).
 */
export function computeMatchSummary(stats) {
  const shots = Math.max(0, stats.shotsFired || 0);
  const hits = Math.max(0, stats.hits || 0);
  const crits = Math.max(0, stats.crits || 0);
  const decoyHits = Math.max(0, stats.decoyHits || 0);
  const decoysAvoided = Math.max(0, stats.decoysAvoided || 0);
  const clutchHits = Math.max(0, stats.clutchHits || 0);
  const peakStreak = Math.max(0, stats.peakStreak || 0);
  const score = Math.max(0, Math.round(stats.score || 0));
  const medReactionMs = median(stats.reactionTimesMs || []);

  const accuracyPct = shots > 0 ? Math.min(100, Math.round((hits / shots) * 100)) : 0;
  const critPct = hits > 0 ? Math.min(100, Math.round((crits / hits) * 100)) : 0;
  const targetsPerSec = +(hits / GAME_DURATION_SEC).toFixed(2);

  // 5-axis Radar Metrics (each 0..100)
  const precision = Math.min(100, Math.round(accuracyPct * 0.65 + critPct * 0.35));
  const speed = medReactionMs > 0
    ? Math.max(10, Math.min(100, Math.round(135 - (medReactionMs - 160) * 0.16)))
    : 15;
  const consistency = Math.min(100, Math.round(Math.min(1, peakStreak / 22) * 100));
  const totalDecoys = decoyHits + decoysAvoided;
  const discipline = totalDecoys > 0
    ? Math.max(0, Math.min(100, Math.round((decoysAvoided / totalDecoys) * 100 - decoyHits * 10)))
    : (decoyHits === 0 ? 85 : Math.max(10, 85 - decoyHits * 25));
  const clutch = Math.min(100, Math.round(Math.min(1, clutchHits / 18) * 100));

  const rank = getEsportsRank(score, accuracyPct);

  return {
    score,
    hits,
    shots,
    crits,
    decoyHits,
    accuracyPct,
    critPct,
    medReactionMs,
    peakStreak,
    targetsPerSec,
    rank,
    radar: { precision, speed, consistency, discipline, clutch },
  };
}

export function getEsportsRank(score, accuracyPct) {
  if (score >= 42000 && accuracyPct >= 82) {
    return { tier: 'S+', label: 'SKYLINE ACE', color: '#FBBF24' };
  }
  if (score >= 30000) {
    return { tier: 'S', label: 'PRO VANGUARD', color: '#38BDF8' };
  }
  if (score >= 20000) {
    return { tier: 'A+', label: 'CHALLENGER', color: '#34D399' };
  }
  if (score >= 12000) {
    return { tier: 'A', label: 'SHARPSHOOTER', color: '#60A5FA' };
  }
  if (score >= 6000) {
    return { tier: 'B', label: 'CONTENDER', color: '#A78BFA' };
  }
  return { tier: 'C', label: 'ROOKIE', color: '#94A3B8' };
}
