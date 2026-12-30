import test from 'node:test';
import assert from 'node:assert/strict';

import {
  getPhaseForElapsed,
  evaluateHitPrecision,
  getComboMultiplier,
  calculateHitScore,
  median,
  computeMatchSummary,
  getEsportsRank,
} from '../src/engine/scoring.js';
import {
  sanitizeTag,
  sortLeaderboard,
  saveScoreEntry,
  loadLeaderboard,
  clearLeaderboard,
  leaderboardToCsv,
} from '../src/engine/leaderboard.js';
import { getSpawnProfile, createTarget } from '../src/engine/spawner.js';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

test('Phase progression maps 60s into 3 escalating phases', () => {
  assert.equal(getPhaseForElapsed(0).id, 1);
  assert.equal(getPhaseForElapsed(19.9).id, 1);
  assert.equal(getPhaseForElapsed(20).id, 2);
  assert.equal(getPhaseForElapsed(41.9).id, 2);
  assert.equal(getPhaseForElapsed(42).id, 3);
  assert.equal(getPhaseForElapsed(59.9).multiplier, 2);
});

test('Hit precision awards CRIT, INNER, OUTER, and MISS accurately', () => {
  assert.equal(evaluateHitPrecision(5, 35, 'flick').tier, 'CRIT');
  assert.equal(evaluateHitPrecision(20, 35, 'flick').tier, 'INNER');
  assert.equal(evaluateHitPrecision(32, 35, 'flick').tier, 'OUTER');
  assert.equal(evaluateHitPrecision(40, 35, 'flick').hit, false);
  assert.ok(evaluateHitPrecision(4, 30, 'overdrive').basePoints > evaluateHitPrecision(4, 30, 'flick').basePoints);
});

test('Combo multiplier scales smoothly and caps at 5.0x', () => {
  assert.equal(getComboMultiplier(1), 1.0);
  assert.equal(getComboMultiplier(3), 1.5);
  assert.equal(getComboMultiplier(6), 2.0);
  assert.equal(getComboMultiplier(99), 5.0);
});

test('Score calculation combines base points, speed bonus, combo, and phase multiplier', () => {
  const res = calculateHitScore({ basePoints: 350, streak: 6, phaseMultiplier: 2, reactionMs: 220 });
  assert.equal(res.comboMult, 2.0);
  assert.equal(res.speedBonus, 90);
  assert.equal(res.total, (350 + 90) * 2 * 2);
});

test('Median calculation handles odd, even, and empty arrays', () => {
  assert.equal(median([]), 0);
  assert.equal(median([300, 180, 240]), 240);
  assert.equal(median([200, 300, 400, 500]), 350);
});

test('Match summary computes scouting telemetry, radar axes, and rank tier', () => {
  const summary = computeMatchSummary({
    score: 44500,
    shotsFired: 50,
    hits: 44,
    crits: 22,
    decoyHits: 0,
    decoysAvoided: 5,
    clutchHits: 16,
    peakStreak: 20,
    reactionTimesMs: [210, 230, 250, 220],
  });
  assert.equal(summary.accuracyPct, 88);
  assert.equal(summary.critPct, 50);
  assert.equal(summary.medReactionMs, 225);
  assert.equal(summary.rank.tier, 'S+');
  assert.ok(summary.radar.precision >= 70 && summary.radar.precision <= 100);
  assert.equal(summary.radar.discipline, 100);
  assert.equal(getEsportsRank(15000, 70).tier, 'A');
});

test('Offline leaderboard sanitizes tags, sorts tie-breakers, persists, and exports CSV', () => {
  assert.equal(sanitizeTag(' c9!x#9 '), 'C9X9');
  assert.equal(sanitizeTag(''), 'PLYR');

  const storage = createMemoryStorage();
  clearLeaderboard(false, storage);
  assert.equal(loadLeaderboard(storage).length, 0);

  const first = saveScoreEntry({ tag: 'ace', score: 25000, accuracyPct: 85, medReactionMs: 260, peakStreak: 14, rankTier: 'A+' }, storage);
  assert.equal(first.placement, 1);
  assert.equal(first.isNewRecord, true);

  const second = saveScoreEntry({ tag: 'pro', score: 32000, accuracyPct: 90, medReactionMs: 230, peakStreak: 18, rankTier: 'S' }, storage);
  assert.equal(second.placement, 1);
  assert.equal(second.board[0].tag, 'PRO');

  const tied = sortLeaderboard([
    { tag: 'A', score: 10000, accuracyPct: 80, medReactionMs: 300 },
    { tag: 'B', score: 10000, accuracyPct: 90, medReactionMs: 310 },
  ]);
  assert.equal(tied[0].tag, 'B');

  const csv = leaderboardToCsv(second.board);
  assert.ok(csv.startsWith('Rank,Tag,Score,AccuracyPct'));
  assert.ok(csv.includes('1,PRO,32000,90,230'));
});

test('Spawner respects phase limits, screen bounds, and max 1 active decoy', () => {
  assert.equal(getSpawnProfile(10).weights.decoy, 0);
  assert.ok(getSpawnProfile(30).weights.decoy > 0);
  assert.ok(getSpawnProfile(50).weights.overdrive > 0);

  const existing = [{ x: 300, y: 300, radius: 31, type: 'decoy' }];
  // Force random toward decoy bucket — spawner must prevent >1 simultaneous decoy
  const t = createTarget({ width: 1280, height: 720, elapsedSec: 30, existingTargets: existing, nowMs: 1000, rand: () => 0.99 });
  assert.notEqual(t.type, 'decoy');
  assert.ok(t.x >= t.radius && t.x <= 1280 - t.radius);
  assert.ok(t.y >= 80 && t.y <= 720 - t.radius);
});
