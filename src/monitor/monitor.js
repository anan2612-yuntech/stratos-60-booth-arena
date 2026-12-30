/**
 * STRATOS // 60 — 2nd-Monitor Offline Live Broadcast Leaderboard
 * Syncs live player telemetry & scores from index.html with ZERO Wi-Fi via BroadcastChannel + localStorage.
 */

import {
  loadLeaderboard,
  loadBoothStats,
  createBoothSyncChannel,
  STORAGE_KEY,
} from '../engine/leaderboard.js';

const elStatusPill = document.getElementById('monStatusPill');
const elLiveScore = document.getElementById('monLiveScore');
const elLivePhase = document.getElementById('monLivePhase');
const elLiveTimer = document.getElementById('monLiveTimer');
const elLiveCombo = document.getElementById('monLiveCombo');
const elLiveAcc = document.getElementById('monLiveAcc');
const elLiveReact = document.getElementById('monLiveReact');
const elBannerFlash = document.getElementById('monRecordBanner');
const elTableBody = document.getElementById('monTableBody');
const elStatRuns = document.getElementById('statTotalRuns');
const elStatFastest = document.getElementById('statFastestMs');
const elStatBestAcc = document.getElementById('statBestAcc');

let highlightId = null;

function renderBoard() {
  const board = loadLeaderboard().slice(0, 10);
  const stats = loadBoothStats();

  elStatRuns.textContent = stats.totalRuns;
  elStatFastest.textContent = stats.fastestReactionMs ? `${stats.fastestReactionMs}ms` : '--';
  elStatBestAcc.textContent = stats.bestAccuracyPct ? `${stats.bestAccuracyPct}%` : '--';

  if (board.length === 0) {
    elTableBody.innerHTML = '<tr><td colspan="6" style="text-align:center; color:#94A3B8; padding:28px;">Waiting for first challenger at the booth...</td></tr>';
    return;
  }

  elTableBody.innerHTML = board
    .map((row, i) => {
      const medal = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `#${i + 1}`;
      const cls = row.id === highlightId ? 'hl' : '';
      return `
        <tr class="${cls}">
          <td style="color:${i === 0 ? '#FBBF24' : '#94A3B8'}">${medal}</td>
          <td style="letter-spacing:1.5px;">${row.tag}</td>
          <td><span style="color:#38BDF8;">${row.rankTier}</span></td>
          <td style="color:#38BDF8;">${row.score.toLocaleString()}</td>
          <td>${row.accuracyPct}%</td>
          <td>${row.medReactionMs ? row.medReactionMs + 'ms' : '--'}</td>
        </tr>`;
    })
    .join('');
}

const channel = createBoothSyncChannel((msg) => {
  if (!msg) return;

  if (msg.type === 'LIVE_TELEMETRY') {
    const d = msg.payload;
    if (d.state === 'PLAYING') {
      elStatusPill.textContent = '● LIVE RUN IN PROGRESS';
      elStatusPill.style.color = '#34D399';
      elLiveScore.textContent = (d.score || 0).toLocaleString();
      elLivePhase.textContent = `PHASE ${d.phaseId} · ${d.phaseName}`;
      elLiveTimer.textContent = `${d.remainingSec.toFixed(1)}s LEFT`;
      elLiveCombo.textContent = `${(d.multiplier || 1).toFixed(1)}x (${d.streak || 0})`;
      elLiveAcc.textContent = `${d.accuracyPct ?? 100}%`;
      elLiveReact.textContent = d.latestReactMs ? `${d.latestReactMs}ms` : '--';
    } else if (d.state === 'COUNTDOWN') {
      elStatusPill.textContent = `● PLAYER READY — STARTING IN ${d.countdown || ''}`;
      elStatusPill.style.color = '#FBBF24';
      elLiveScore.textContent = '0';
      elLivePhase.textContent = 'CALIBRATING CROSSHAIR...';
      elLiveTimer.textContent = 'GET READY';
    } else if (d.state === 'SUMMARY') {
      elStatusPill.textContent = '● RUN COMPLETE — ENTERING TAG';
      elStatusPill.style.color = '#38BDF8';
      elLiveTimer.textContent = 'FINISHED';
    } else {
      elStatusPill.textContent = '● BOOTH READY — STEP UP TO PLAY';
      elStatusPill.style.color = '#94A3B8';
      elLivePhase.textContent = 'WAITING FOR NEXT CHALLENGER';
      elLiveTimer.textContent = '60.0s';
    }
  }

  if (msg.type === 'LEADERBOARD_UPDATED') {
    if (msg.payload?.record?.id) {
      highlightId = msg.payload.record.id;
    }
    if (msg.payload?.isNewRecord) {
      elBannerFlash.textContent = `🏆 NEW BOOTH RECORD! ${msg.payload.record.tag} SCORED ${msg.payload.record.score.toLocaleString()}!`;
      elBannerFlash.style.display = 'block';
      setTimeout(() => { elBannerFlash.style.display = 'none'; }, 7000);
    }
    renderBoard();
  }
});

window.addEventListener('storage', (e) => {
  if (e.key === STORAGE_KEY) renderBoard();
});

renderBoard();
channel.send('PING_MONITOR', {});
