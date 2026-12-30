/**
 * STRATOS // 60 — Offline Local Leaderboard & Dual-Monitor Sync Engine
 * Works 100% offline (zero Wi-Fi required) via localStorage + BroadcastChannel.
 */

export const STORAGE_KEY = 'stratos60_booth_leaderboard_v1';
export const STATS_KEY = 'stratos60_booth_session_stats_v1';
export const CHANNEL_NAME = 'stratos60_booth_sync_v1';

const DEFAULT_SEED_ENTRIES = [
  { id: 'seed-1', tag: 'SKY', score: 38450, accuracyPct: 91, medReactionMs: 248, peakStreak: 21, rankTier: 'S', ts: 1798500000000 },
  { id: 'seed-2', tag: 'KAI', score: 31200, accuracyPct: 86, medReactionMs: 274, peakStreak: 17, rankTier: 'S', ts: 1798500100000 },
  { id: 'seed-3', tag: 'VEX', score: 24800, accuracyPct: 82, medReactionMs: 305, peakStreak: 14, rankTier: 'A+', ts: 1798500200000 },
  { id: 'seed-4', tag: 'NOVA', score: 18650, accuracyPct: 78, medReactionMs: 332, peakStreak: 11, rankTier: 'A', ts: 1798500300000 },
  { id: 'seed-5', tag: 'JET', score: 13400, accuracyPct: 74, medReactionMs: 368, peakStreak: 9, rankTier: 'A', ts: 1798500400000 },
];

export function sanitizeTag(rawTag) {
  const cleaned = String(rawTag || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 4);
  return cleaned || 'PLYR';
}

export function sortLeaderboard(entries) {
  return [...entries].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.accuracyPct !== a.accuracyPct) return b.accuracyPct - a.accuracyPct;
    return (a.medReactionMs || 9999) - (b.medReactionMs || 9999);
  });
}

export function loadLeaderboard(storage = globalThis.localStorage) {
  try {
    if (!storage) return sortLeaderboard(DEFAULT_SEED_ENTRIES);
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) {
      storage.setItem(STORAGE_KEY, JSON.stringify(DEFAULT_SEED_ENTRIES));
      return sortLeaderboard(DEFAULT_SEED_ENTRIES);
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? sortLeaderboard(parsed) : sortLeaderboard(DEFAULT_SEED_ENTRIES);
  } catch {
    return sortLeaderboard(DEFAULT_SEED_ENTRIES);
  }
}

export function saveScoreEntry(entry, storage = globalThis.localStorage) {
  const board = loadLeaderboard(storage);
  const record = {
    id: 'run-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
    tag: sanitizeTag(entry.tag),
    score: Math.max(0, Math.round(entry.score || 0)),
    accuracyPct: Math.max(0, Math.min(100, Math.round(entry.accuracyPct || 0))),
    medReactionMs: Math.max(0, Math.round(entry.medReactionMs || 0)),
    peakStreak: Math.max(0, Math.round(entry.peakStreak || 0)),
    rankTier: entry.rankTier || 'C',
    ts: Date.now(),
  };
  const updated = sortLeaderboard([...board, record]).slice(0, 50);
  const placement = updated.findIndex((r) => r.id === record.id) + 1;

  try {
    if (storage) {
      storage.setItem(STORAGE_KEY, JSON.stringify(updated));
      const stats = loadBoothStats(storage);
      stats.totalRuns += 1;
      if (record.medReactionMs > 0 && (stats.fastestReactionMs === 0 || record.medReactionMs < stats.fastestReactionMs)) {
        stats.fastestReactionMs = record.medReactionMs;
      }
      if (record.accuracyPct > stats.bestAccuracyPct) {
        stats.bestAccuracyPct = record.accuracyPct;
      }
      storage.setItem(STATS_KEY, JSON.stringify(stats));
    }
  } catch {
    // Graceful fallback if private browsing blocks storage
  }

  return { record, placement, board: updated, isNewRecord: placement === 1 };
}

export function loadBoothStats(storage = globalThis.localStorage) {
  const fallback = { totalRuns: 5, fastestReactionMs: 248, bestAccuracyPct: 91 };
  try {
    if (!storage) return fallback;
    const raw = storage.getItem(STATS_KEY);
    return raw ? { ...fallback, ...JSON.parse(raw) } : fallback;
  } catch {
    return fallback;
  }
}

export function clearLeaderboard(includeSeed = false, storage = globalThis.localStorage) {
  const next = includeSeed ? sortLeaderboard(DEFAULT_SEED_ENTRIES) : [];
  try {
    if (storage) {
      storage.setItem(STORAGE_KEY, JSON.stringify(next));
      storage.setItem(STATS_KEY, JSON.stringify(
        includeSeed
          ? { totalRuns: 5, fastestReactionMs: 248, bestAccuracyPct: 91 }
          : { totalRuns: 0, fastestReactionMs: 0, bestAccuracyPct: 0 }
      ));
    }
  } catch {
    // ignore
  }
  return next;
}

export function leaderboardToCsv(entries) {
  const header = 'Rank,Tag,Score,AccuracyPct,MedianReactionMs,PeakStreak,RankTier,Timestamp';
  const rows = sortLeaderboard(entries).map((e, i) => [
    i + 1,
    sanitizeTag(e.tag),
    e.score,
    e.accuracyPct,
    e.medReactionMs,
    e.peakStreak,
    e.rankTier,
    new Date(e.ts || Date.now()).toISOString(),
  ].join(','));
  return [header, ...rows].join('\n');
}

/**
 * Dual-monitor BroadcastChannel wrapper (falls back cleanly if unavailable).
 */
export function createBoothSyncChannel(onMessage) {
  let channel = null;
  if (typeof BroadcastChannel !== 'undefined') {
    channel = new BroadcastChannel(CHANNEL_NAME);
    if (onMessage) {
      channel.onmessage = (ev) => onMessage(ev.data);
    }
  }
  return {
    send(type, payload) {
      if (channel) {
        try {
          channel.postMessage({ type, payload, ts: Date.now() });
        } catch {
          // ignore
        }
      }
    },
    close() {
      if (channel) channel.close();
    },
  };
}
