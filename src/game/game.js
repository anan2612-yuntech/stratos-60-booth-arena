/**
 * STRATOS // 60 — Main 60FPS Esports Booth Arena Controller
 * State machine: ATTRACT -> COUNTDOWN -> PLAYING -> SUMMARY (clean zero-leak reset)
 */

import {
  GAME_DURATION_SEC,
  getPhaseForElapsed,
  evaluateHitPrecision,
  getComboMultiplier,
  calculateHitScore,
  computeMatchSummary,
} from '../engine/scoring.js';
import {
  loadLeaderboard,
  saveScoreEntry,
  clearLeaderboard,
  leaderboardToCsv,
  createBoothSyncChannel,
  sanitizeTag,
} from '../engine/leaderboard.js';
import { getSpawnProfile, createTarget } from '../engine/spawner.js';
import { SoundEngine } from '../engine/audio.js';
import { renderSkillRadar } from './radar.js';

const canvas = document.getElementById('arenaCanvas');
const ctx = canvas.getContext('2d');

const sound = new SoundEngine();
const sync = createBoothSyncChannel((msg) => {
  if (msg?.type === 'PING_MONITOR') {
    broadcastState();
  }
});

// UI Elements
const elHud = document.getElementById('hud');
const elHudScore = document.getElementById('hudScore');
const elHudCombo = document.getElementById('hudCombo');
const elHudAcc = document.getElementById('hudAcc');
const elHudReact = document.getElementById('hudReact');
const elHudPhase = document.getElementById('hudPhase');
const elHudTimer = document.getElementById('hudTimer');
const elHudTimerBar = document.getElementById('hudTimerBar');

const elAttract = document.getElementById('attractOverlay');
const elCountdown = document.getElementById('countdownOverlay');
const elCountdownNum = document.getElementById('countdownNum');
const elSummary = document.getElementById('summaryOverlay');
const elMiniBoard = document.getElementById('miniBoardList');

const elTagInput = document.getElementById('playerTagInput');
const elSaveBtn = document.getElementById('saveScoreBtn');
const elSaveStatus = document.getElementById('saveStatus');
const elAutoResetNotice = document.getElementById('autoResetNotice');

const elStaffDrawer = document.getElementById('staffDrawer');
const elKioskToggle = document.getElementById('kioskAutoResetToggle');

// App State
let state = 'ATTRACT'; // ATTRACT | COUNTDOWN | PLAYING | SUMMARY
let runDurationSec = GAME_DURATION_SEC;
let kioskAutoReset = true;
let summaryIdleTimer = null;
let summaryCountdownLeft = 25;

let width = window.innerWidth;
let height = window.innerHeight;
let dpr = Math.min(window.devicePixelRatio || 1, 2);

let pointer = { x: width / 2, y: height / 2, down: false, recoil: 0 };
let shake = 0;
let flashAlpha = 0;
let flashColor = '#38BDF8';

// Match Runtime State
let targets = [];
let particles = [];
let rings = [];
let floaters = [];
let bgNodes = [];

let matchStartMs = 0;
let lastFrameMs = 0;
let lastSpawnMs = 0;
let lastSyncMs = 0;
let lastWholeSec = 60;
let currentPhaseId = 1;
let lastSummary = null;
let scoreSavedThisRun = false;

let stats = freshStats();

function freshStats() {
  return {
    score: 0,
    shotsFired: 0,
    hits: 0,
    crits: 0,
    streak: 0,
    peakStreak: 0,
    decoyHits: 0,
    decoysAvoided: 0,
    clutchHits: 0,
    reactionTimesMs: [],
  };
}

function resizeCanvas() {
  width = window.innerWidth;
  height = window.innerHeight;
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.floor(width * dpr);
  canvas.height = Math.floor(height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function initAmbientSkyline() {
  bgNodes = Array.from({ length: 28 }, () => ({
    x: Math.random() * width,
    y: Math.random() * height,
    vx: (Math.random() - 0.5) * 18,
    vy: (Math.random() - 0.5) * 18,
    r: 1.5 + Math.random() * 2.2,
  }));
}

function renderMiniLeaderboard() {
  const board = loadLeaderboard().slice(0, 5);
  if (board.length === 0) {
    elMiniBoard.innerHTML = '<li class="board-row"><span class="pos-num">-</span><span>No runs yet — be #1!</span><span></span><span></span></li>';
    return;
  }
  elMiniBoard.innerHTML = board
    .map(
      (row, idx) => `
      <li class="board-row ${idx === 0 ? 'top1' : ''}">
        <span class="pos-num">#${idx + 1}</span>
        <div>
          <div class="tag-name">${row.tag} <span style="font-size:11px; color:#94A3B8; font-weight:700;">[${row.rankTier}]</span></div>
          <div class="row-meta">${row.accuracyPct}% acc &bull; ${row.medReactionMs || '--'}ms</div>
        </div>
        <span class="row-score">${row.score.toLocaleString()}</span>
      </li>`
    )
    .join('');
}

function broadcastState(extra = {}) {
  const elapsed = state === 'PLAYING' ? Math.max(0, (performance.now() - matchStartMs) / 1000) : 0;
  const remaining = state === 'PLAYING' ? Math.max(0, runDurationSec - elapsed) : 0;
  const acc = stats.shotsFired > 0 ? Math.round((stats.hits / stats.shotsFired) * 100) : 100;
  const latestReact = stats.reactionTimesMs.length > 0 ? stats.reactionTimesMs[stats.reactionTimesMs.length - 1] : 0;
  const phase = getPhaseForElapsed(elapsed * (GAME_DURATION_SEC / runDurationSec));

  sync.send('LIVE_TELEMETRY', {
    state,
    score: stats.score,
    streak: stats.streak,
    multiplier: getComboMultiplier(stats.streak),
    accuracyPct: acc,
    latestReactMs: latestReact,
    remainingSec: +remaining.toFixed(1),
    durationSec: runDurationSec,
    phaseName: phase.name,
    phaseId: phase.id,
    ...extra,
  });
}

function clearIdleResetTimer() {
  if (summaryIdleTimer) {
    clearInterval(summaryIdleTimer);
    summaryIdleTimer = null;
  }
  elAutoResetNotice.textContent = '';
}

function enterAttractMode() {
  clearIdleResetTimer();
  state = 'ATTRACT';
  document.body.classList.remove('playing');
  targets = [];
  particles = [];
  rings = [];
  floaters = [];
  elHud.classList.remove('visible');
  elCountdown.classList.add('hidden');
  elSummary.classList.add('hidden');
  elAttract.classList.remove('hidden');
  renderMiniLeaderboard();
  broadcastState();
}

export function startMatch(durationSec = GAME_DURATION_SEC) {
  clearIdleResetTimer();
  sound.ensureContext();
  runDurationSec = durationSec;
  stats = freshStats();
  targets = [];
  particles = [];
  rings = [];
  floaters = [];
  shake = 0;
  flashAlpha = 0;
  currentPhaseId = 1;
  lastWholeSec = durationSec;
  scoreSavedThisRun = false;
  lastSummary = null;

  elAttract.classList.add('hidden');
  elSummary.classList.add('hidden');
  elHud.classList.add('visible');
  elCountdown.classList.remove('hidden');
  state = 'COUNTDOWN';
  document.body.classList.add('playing');
  updateHud(0);

  let count = 3;
  elCountdownNum.textContent = String(count);
  sound.playCountdownTick(false);
  broadcastState({ countdown: count });

  const cdTimer = setInterval(() => {
    if (state !== 'COUNTDOWN') {
      clearInterval(cdTimer);
      return;
    }
    count -= 1;
    if (count > 0) {
      elCountdownNum.textContent = String(count);
      elCountdownNum.style.animation = 'none';
      void elCountdownNum.offsetWidth;
      elCountdownNum.style.animation = 'popIn 0.35s ease-out';
      sound.playCountdownTick(false);
      broadcastState({ countdown: count });
    } else {
      clearInterval(cdTimer);
      elCountdown.classList.add('hidden');
      sound.playCountdownTick(true);
      state = 'PLAYING';
      matchStartMs = performance.now();
      lastSpawnMs = matchStartMs - 1000;
      spawnInitialTargets(matchStartMs);
      broadcastState();
    }
  }, 700);
}

function spawnInitialTargets(nowMs) {
  for (let i = 0; i < 2; i++) {
    targets.push(createTarget({ width, height, elapsedSec: 0, existingTargets: targets, nowMs }));
  }
}

function finishMatch() {
  state = 'PLAYING_DONE';
  document.body.classList.remove('playing');
  targets = [];
  elHud.classList.remove('visible');

  // Normalize score lightly if user ran 20s Judge Express mode so rank scale feels accurate
  const scaledStats = runDurationSec < GAME_DURATION_SEC
    ? { ...stats, score: Math.round(stats.score * (GAME_DURATION_SEC / runDurationSec)), clutchHits: stats.clutchHits * 2 }
    : stats;

  const summary = computeMatchSummary(scaledStats);
  // Keep actual raw score for fair leaderboard if 60s; tag express runs clearly
  summary.actualScore = stats.score;
  summary.isExpress = runDurationSec < GAME_DURATION_SEC;
  lastSummary = summary;

  // Populate Scouting Card UI
  const rankEl = document.getElementById('sumRankTier');
  rankEl.textContent = summary.rank.tier;
  rankEl.style.color = summary.rank.color;
  rankEl.style.borderColor = summary.rank.color;
  document.getElementById('sumRankLabel').textContent = summary.rank.label + (summary.isExpress ? ' (20s EXPRESS)' : '');
  document.getElementById('sumScore').textContent = stats.score.toLocaleString();
  document.getElementById('sumAcc').textContent = summary.accuracyPct + '%';
  document.getElementById('sumCrit').textContent = `Bullseye Crit: ${summary.critPct}% (${summary.crits})`;
  document.getElementById('sumReact').textContent = summary.medReactionMs ? `${summary.medReactionMs}ms` : '--';
  document.getElementById('sumStreak').textContent = `${summary.peakStreak}x`;
  document.getElementById('sumHits').textContent = `${summary.hits} / ${summary.shots}`;

  elTagInput.value = '';
  elTagInput.disabled = false;
  elSaveBtn.disabled = false;
  elSaveBtn.textContent = 'SAVE TO LEADERBOARD';
  elSaveStatus.textContent = '';

  state = 'SUMMARY';
  elSummary.classList.remove('hidden');
  renderSkillRadar(document.getElementById('radarCanvas'), summary.radar, summary.rank.color);

  const currentTop = loadLeaderboard()[0]?.score || 0;
  sound.playFinishFanfare(stats.score > currentTop);
  broadcastState({ summary });

  if (kioskAutoReset) {
    summaryCountdownLeft = 25;
    elAutoResetNotice.textContent = `Booth auto-reset in ${summaryCountdownLeft}s`;
    summaryIdleTimer = setInterval(() => {
      if (state !== 'SUMMARY') {
        clearIdleResetTimer();
        return;
      }
      if (document.activeElement === elTagInput) return; // Pause reset while typing arcade tag
      summaryCountdownLeft -= 1;
      if (summaryCountdownLeft <= 0) {
        enterAttractMode();
      } else {
        elAutoResetNotice.textContent = `Booth auto-reset in ${summaryCountdownLeft}s`;
      }
    }, 1000);
  }
}

function saveCurrentScore() {
  if (!lastSummary || scoreSavedThisRun) return;
  const tag = sanitizeTag(elTagInput.value || 'ACE');
  elTagInput.value = tag;
  const res = saveScoreEntry({
    tag,
    score: stats.score,
    accuracyPct: lastSummary.accuracyPct,
    medReactionMs: lastSummary.medReactionMs,
    peakStreak: lastSummary.peakStreak,
    rankTier: lastSummary.rank.tier,
  });
  scoreSavedThisRun = true;
  elTagInput.disabled = true;
  elSaveBtn.disabled = true;
  elSaveBtn.textContent = 'SAVED ✓';
  elSaveStatus.textContent = res.isNewRecord
    ? `🏆 NEW BOOTH RECORD! #1 Overall (${tag})`
    : `Saved as #${res.placement} on Booth Leaderboard!`;
  sync.send('LEADERBOARD_UPDATED', { record: res.record, placement: res.placement, isNewRecord: res.isNewRecord });
  renderMiniLeaderboard();
}

function spawnBurst(x, y, color, count = 14) {
  rings.push({ x, y, r: 10, maxR: 72, color, alpha: 0.9 });
  for (let i = 0; i < count; i++) {
    const a = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
    const sp = 110 + Math.random() * 240;
    particles.push({
      x, y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp,
      size: 2.2 + Math.random() * 3,
      color,
      life: 0.32 + Math.random() * 0.24,
      maxLife: 0.55,
    });
  }
}

function spawnFloater(x, y, text, color, big = false) {
  floaters.push({ x, y, text, color, big, life: 0.75, maxLife: 0.75 });
}

function handleArenaClick(clientX, clientY) {
  if (state !== 'PLAYING') return;
  const rect = canvas.getBoundingClientRect();
  const x = clientX - rect.left;
  const y = clientY - rect.top;
  pointer.x = x;
  pointer.y = y;
  pointer.recoil = 1;

  const nowMs = performance.now();
  const elapsedSec = (nowMs - matchStartMs) / 1000;
  const normalizedElapsed = elapsedSec * (GAME_DURATION_SEC / runDurationSec);
  const phase = getPhaseForElapsed(normalizedElapsed);

  stats.shotsFired += 1;

  // Check top-most hit target
  let hitIdx = -1;
  let hitDist = Infinity;
  for (let i = targets.length - 1; i >= 0; i--) {
    const t = targets[i];
    const d = Math.hypot(x - t.x, y - t.y);
    if (d <= t.radius + 4) {
      hitIdx = i;
      hitDist = d;
      break;
    }
  }

  if (hitIdx === -1) {
    stats.streak = 0;
    sound.playMiss();
    rings.push({ x, y, r: 4, maxR: 26, color: '#64748B', alpha: 0.55 });
    spawnFloater(x, y - 10, 'MISS', '#94A3B8', false);
    return;
  }

  const target = targets[hitIdx];
  targets.splice(hitIdx, 1);

  if (target.type === 'decoy') {
    stats.decoyHits += 1;
    stats.streak = 0;
    stats.score = Math.max(0, stats.score - 400);
    shake = 12;
    flashColor = '#FB7185';
    flashAlpha = 0.28;
    sound.playDecoyHazard();
    spawnBurst(target.x, target.y, '#FB7185', 18);
    spawnFloater(target.x, target.y - 12, 'DECOY -400', '#FB7185', true);
    return;
  }

  const reactionMs = Math.max(85, Math.round(nowMs - target.bornMs));
  const evalRes = evaluateHitPrecision(hitDist, target.radius + 4, target.type);

  stats.hits += 1;
  stats.streak += 1;
  if (stats.streak > stats.peakStreak) stats.peakStreak = stats.streak;
  if (evalRes.tier === 'CRIT') stats.crits += 1;
  if (phase.id === 3) stats.clutchHits += 1;
  stats.reactionTimesMs.push(reactionMs);

  const { total } = calculateHitScore({
    basePoints: evalRes.basePoints,
    streak: stats.streak,
    phaseMultiplier: phase.multiplier,
    reactionMs,
  });
  stats.score += total;

  const colorMap = {
    flick: '#38BDF8',
    strafe: '#34D399',
    reaction: '#FBBF24',
    overdrive: '#FDE047',
  };
  const col = evalRes.tier === 'CRIT' ? '#FBBF24' : (colorMap[target.type] || '#38BDF8');

  sound.playHit(evalRes.tier, stats.streak);
  spawnBurst(target.x, target.y, col, evalRes.tier === 'CRIT' ? 20 : 12);
  if (evalRes.tier === 'CRIT') {
    shake = Math.max(shake, 6.5);
    flashColor = col;
    flashAlpha = 0.1;
  }

  const label = target.type === 'reaction'
    ? `+${total} (${reactionMs}ms!)`
    : (evalRes.tier === 'CRIT' ? `+${total} CRIT!` : `+${total}`);
  spawnFloater(target.x, target.y - 14, label, col, evalRes.tier === 'CRIT' || target.type === 'overdrive');
}

function updateHud(elapsedSec) {
  const remaining = Math.max(0, runDurationSec - elapsedSec);
  const normalizedElapsed = elapsedSec * (GAME_DURATION_SEC / runDurationSec);
  const phase = getPhaseForElapsed(normalizedElapsed);
  const acc = stats.shotsFired > 0 ? Math.round((stats.hits / stats.shotsFired) * 100) : 100;
  const lastMs = stats.reactionTimesMs.length > 0 ? stats.reactionTimesMs[stats.reactionTimesMs.length - 1] : 0;

  elHudScore.textContent = stats.score.toLocaleString();
  elHudCombo.textContent = `${getComboMultiplier(stats.streak).toFixed(1)}x`;
  elHudAcc.textContent = `${acc}%`;
  elHudReact.textContent = lastMs ? `${lastMs}ms` : '--';
  elHudTimer.textContent = remaining.toFixed(1) + 's';
  elHudTimerBar.style.width = `${(remaining / runDurationSec) * 100}%`;
  elHudPhase.textContent = `PHASE ${phase.id} · ${phase.name}`;
  elHudPhase.style.color = phase.accent;
  elHudPhase.style.borderColor = phase.accent;

  if (phase.id !== currentPhaseId && state === 'PLAYING') {
    currentPhaseId = phase.id;
    sound.playPhaseShift(phase.id);
    flashColor = phase.accent;
    flashAlpha = 0.18;
    spawnFloater(width / 2, height * 0.24, `PHASE ${phase.id}: ${phase.name} (${phase.multiplier}x)`, phase.accent, true);
  }

  const whole = Math.ceil(remaining);
  if (state === 'PLAYING' && whole <= 5 && whole > 0 && whole < lastWholeSec) {
    sound.playCountdownTick(false);
  }
  lastWholeSec = whole;
}

function drawTarget(t, nowMs) {
  const age = nowMs - t.bornMs;
  const progress = Math.min(1, age / t.lifetimeMs);
  const remainingFrac = 1 - progress;
  const spawnPop = Math.min(1, age / 110);
  const r = t.radius * (0.4 + 0.6 * spawnPop);

  const palette = {
    flick: { main: '#38BDF8', glow: 'rgba(56,189,248,0.35)', core: '#E0F2FE' },
    strafe: { main: '#34D399', glow: 'rgba(52,211,153,0.35)', core: '#ECFDF5' },
    reaction: { main: '#FBBF24', glow: 'rgba(251,191,36,0.42)', core: '#FEF3C7' },
    overdrive: { main: '#FDE047', glow: 'rgba(253,224,71,0.52)', core: '#FFFFFF' },
    decoy: { main: '#FB7185', glow: 'rgba(251,113,133,0.38)', core: '#FFE4E6' },
  }[t.type] || { main: '#38BDF8', glow: 'rgba(56,189,248,0.35)', core: '#fff' };

  ctx.save();
  ctx.translate(t.x, t.y);

  // Outer aura
  ctx.beginPath();
  ctx.arc(0, 0, r + 9, 0, Math.PI * 2);
  ctx.fillStyle = palette.glow;
  ctx.fill();

  // Main disc
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = '#091224';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = palette.main;
  ctx.stroke();

  // Shrinking lifetime arc
  ctx.beginPath();
  ctx.arc(0, 0, r + 5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * remainingFrac);
  ctx.lineWidth = 3;
  ctx.strokeStyle = palette.core;
  ctx.stroke();

  if (t.type === 'decoy') {
    // Clear X hazard icon
    ctx.strokeStyle = '#FB7185';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    const s = r * 0.44;
    ctx.beginPath();
    ctx.moveTo(-s, -s); ctx.lineTo(s, s);
    ctx.moveTo(s, -s); ctx.lineTo(-s, s);
    ctx.stroke();
  } else {
    // Inner precision ring & bullseye core
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, r * 0.3, 0, Math.PI * 2);
    ctx.fillStyle = palette.core;
    ctx.fill();

    if (t.type === 'overdrive') {
      ctx.font = '900 11px "Segoe UI", sans-serif';
      ctx.fillStyle = '#050912';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('2X', 0, 1);
    }
  }
  ctx.restore();
}

function drawCrosshair() {
  if (state !== 'PLAYING' && state !== 'COUNTDOWN') return;
  const spread = 6 + pointer.recoil * 10;
  ctx.save();
  ctx.translate(pointer.x, pointer.y);
  ctx.strokeStyle = currentPhaseId === 3 ? '#FBBF24' : '#38BDF8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-spread - 8, 0); ctx.lineTo(-spread, 0);
  ctx.moveTo(spread, 0); ctx.lineTo(spread + 8, 0);
  ctx.moveTo(0, -spread - 8); ctx.lineTo(0, -spread);
  ctx.moveTo(0, spread); ctx.lineTo(0, spread + 8);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 0, 2.2, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.restore();
}

function frame(nowMs) {
  const dt = Math.min(0.05, (nowMs - (lastFrameMs || nowMs)) / 1000);
  lastFrameMs = nowMs;

  // Decay FX
  shake = Math.max(0, shake - dt * 36);
  flashAlpha = Math.max(0, flashAlpha - dt * 1.4);
  pointer.recoil = Math.max(0, pointer.recoil - dt * 8);

  // Background Render
  ctx.save();
  if (shake > 0.2) {
    ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
  }
  const grad = ctx.createRadialGradient(width * 0.5, height * 0.25, 40, width * 0.5, height * 0.5, Math.max(width, height) * 0.8);
  grad.addColorStop(0, currentPhaseId === 3 && state === 'PLAYING' ? '#1E1A0E' : '#0D1C34');
  grad.addColorStop(1, '#050912');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Tactical Grid
  ctx.strokeStyle = currentPhaseId === 3 && state === 'PLAYING'
    ? 'rgba(251, 191, 36, 0.06)'
    : 'rgba(56, 189, 248, 0.055)';
  ctx.lineWidth = 1;
  const grid = 56;
  ctx.beginPath();
  for (let gx = 0; gx < width; gx += grid) { ctx.moveTo(gx, 0); ctx.lineTo(gx, height); }
  for (let gy = 0; gy < height; gy += grid) { ctx.moveTo(0, gy); ctx.lineTo(width, gy); }
  ctx.stroke();

  // Ambient floating skyline particles
  ctx.fillStyle = 'rgba(56, 189, 248, 0.25)';
  for (const n of bgNodes) {
    n.x = (n.x + n.vx * dt + width) % width;
    n.y = (n.y + n.vy * dt + height) % height;
    ctx.beginPath();
    ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Active Gameplay Update
  if (state === 'PLAYING') {
    const elapsedSec = (nowMs - matchStartMs) / 1000;
    if (elapsedSec >= runDurationSec) {
      finishMatch();
    } else {
      updateHud(elapsedSec);
      const normalizedElapsed = elapsedSec * (GAME_DURATION_SEC / runDurationSec);
      const profile = getSpawnProfile(normalizedElapsed);

      if (targets.length < profile.maxTargets && nowMs - lastSpawnMs >= profile.spawnIntervalMs) {
        targets.push(createTarget({ width, height, elapsedSec: normalizedElapsed, existingTargets: targets, nowMs }));
        lastSpawnMs = nowMs;
      }

      // Move & expire targets
      for (let i = targets.length - 1; i >= 0; i--) {
        const t = targets[i];
        t.x += t.vx * dt;
        t.y += t.vy * dt;
        if (t.x < t.radius + 32 || t.x > width - t.radius - 32) t.vx *= -1;
        if (t.y < t.radius + 88 || t.y > height - t.radius - 38) t.vy *= -1;

        if (nowMs - t.bornMs >= t.lifetimeMs) {
          if (t.type === 'decoy') {
            stats.decoysAvoided += 1;
          } else {
            stats.streak = 0;
          }
          targets.splice(i, 1);
        }
      }

      if (nowMs - lastSyncMs >= 160) {
        broadcastState();
        lastSyncMs = nowMs;
      }
    }
  }

  // Draw Targets
  for (const t of targets) drawTarget(t, nowMs);

  // Draw Expanding Shockwave Rings
  for (let i = rings.length - 1; i >= 0; i--) {
    const rg = rings[i];
    rg.r += dt * 240;
    rg.alpha -= dt * 2.4;
    if (rg.alpha <= 0) { rings.splice(i, 1); continue; }
    ctx.beginPath();
    ctx.arc(rg.x, rg.y, rg.r, 0, Math.PI * 2);
    ctx.strokeStyle = rg.color;
    ctx.globalAlpha = Math.max(0, rg.alpha);
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  // Draw Burst Particles
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.94;
    p.vy *= 0.94;
    p.life -= dt;
    if (p.life <= 0) { particles.splice(i, 1); continue; }
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  // Draw Floating Callouts
  for (let i = floaters.length - 1; i >= 0; i--) {
    const f = floaters[i];
    f.y -= dt * 54;
    f.life -= dt;
    if (f.life <= 0) { floaters.splice(i, 1); continue; }
    ctx.globalAlpha = Math.max(0, f.life / f.maxLife);
    ctx.font = f.big ? '900 22px "Segoe UI", sans-serif' : '800 15px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
    ctx.globalAlpha = 1;
  }

  // Screen Impact Flash
  if (flashAlpha > 0.005) {
    ctx.fillStyle = flashColor;
    ctx.globalAlpha = flashAlpha;
    ctx.fillRect(0, 0, width, height);
    ctx.globalAlpha = 1;
  }

  ctx.restore();
  drawCrosshair();
  requestAnimationFrame(frame);
}

// Event Wiring
window.addEventListener('resize', resizeCanvas);
canvas.addEventListener('pointermove', (e) => {
  const rect = canvas.getBoundingClientRect();
  pointer.x = e.clientX - rect.left;
  pointer.y = e.clientY - rect.top;
});
canvas.addEventListener('pointerdown', (e) => {
  if (e.button !== 0 && e.pointerType === 'mouse') return;
  handleArenaClick(e.clientX, e.clientY);
});

document.getElementById('startMainBtn').addEventListener('click', () => startMatch(60));
document.getElementById('startExpressBtn').addEventListener('click', () => startMatch(20));
document.getElementById('playAgainBtn').addEventListener('click', () => startMatch(runDurationSec));
document.getElementById('backToAttractBtn').addEventListener('click', enterAttractMode);
document.getElementById('abortBtn').addEventListener('click', enterAttractMode);
elSaveBtn.addEventListener('click', saveCurrentScore);
elTagInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') saveCurrentScore();
});

document.getElementById('muteBtn').addEventListener('click', (e) => {
  sound.setMuted(!sound.muted);
  e.target.textContent = sound.muted ? '🔇 Muted' : '🔊 SFX On';
});

function openSecondMonitor() {
  window.open('./leaderboard.html', 'STRATOS60_BOOTH_MONITOR', 'width=1280,height=760');
}
document.getElementById('openMonitorBtn').addEventListener('click', openSecondMonitor);
document.getElementById('drawerMonitorBtn').addEventListener('click', openSecondMonitor);

document.getElementById('staffFab').addEventListener('click', () => elStaffDrawer.classList.toggle('hidden'));
elKioskToggle.addEventListener('change', (e) => { kioskAutoReset = e.target.checked; });

document.getElementById('exportCsvBtn').addEventListener('click', () => {
  const csv = leaderboardToCsv(loadLeaderboard());
  const a = document.createElement('a');
  a.href = 'data:text/csv;charset=utf-8,' + encodeURIComponent(csv);
  a.download = 'stratos60_booth_leaderboard.csv';
  a.click();
});
document.getElementById('seedBoardBtn').addEventListener('click', () => {
  clearLeaderboard(true);
  renderMiniLeaderboard();
  sync.send('LEADERBOARD_UPDATED', { reset: true });
});
document.getElementById('wipeBoardBtn').addEventListener('click', () => {
  clearLeaderboard(false);
  renderMiniLeaderboard();
  sync.send('LEADERBOARD_UPDATED', { reset: true });
});

window.addEventListener('keydown', (e) => {
  if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'b') {
    elStaffDrawer.classList.toggle('hidden');
  } else if (e.key === 'Escape' && (state === 'PLAYING' || state === 'COUNTDOWN')) {
    enterAttractMode();
  } else if (e.key === ' ' && state === 'ATTRACT') {
    e.preventDefault();
    startMatch(60);
  }
});

// Boot
resizeCanvas();
initAmbientSkyline();
enterAttractMode();
requestAnimationFrame(frame);
