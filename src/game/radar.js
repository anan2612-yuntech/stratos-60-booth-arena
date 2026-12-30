/**
 * STRATOS // 60 — 5-Axis Esports Skill Radar Chart Renderer
 */

const AXES = [
  { key: 'precision', label: 'PRECISION' },
  { key: 'speed', label: 'SPEED' },
  { key: 'consistency', label: 'STREAK' },
  { key: 'discipline', label: 'DISCIPLINE' },
  { key: 'clutch', label: 'CLUTCH' },
];

export function renderSkillRadar(canvas, radar, accentColor = '#38BDF8') {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.clientWidth || 260;
  const h = canvas.clientHeight || 220;
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, w, h);

  const cx = w / 2;
  const cy = h / 2 + 6;
  const maxR = Math.min(w, h) * 0.34;
  const step = (Math.PI * 2) / AXES.length;

  // Concentric pentagon grid rings
  [0.25, 0.5, 0.75, 1].forEach((frac) => {
    ctx.beginPath();
    AXES.forEach((_, idx) => {
      const a = -Math.PI / 2 + idx * step;
      const px = cx + Math.cos(a) * maxR * frac;
      const py = cy + Math.sin(a) * maxR * frac;
      if (idx === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.closePath();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
    ctx.lineWidth = 1;
    ctx.stroke();
  });

  // Spokes & labels
  ctx.font = '700 10px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  AXES.forEach((axis, idx) => {
    const a = -Math.PI / 2 + idx * step;
    const ex = cx + Math.cos(a) * maxR;
    const ey = cy + Math.sin(a) * maxR;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(ex, ey);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.18)';
    ctx.stroke();

    const lx = cx + Math.cos(a) * (maxR + 24);
    const ly = cy + Math.sin(a) * (maxR + 18);
    ctx.fillStyle = '#CBD5E1';
    ctx.fillText(axis.label, lx, ly);
  });

  // Player data polygon
  ctx.beginPath();
  AXES.forEach((axis, idx) => {
    const val = Math.max(8, Math.min(100, radar?.[axis.key] || 0)) / 100;
    const a = -Math.PI / 2 + idx * step;
    const px = cx + Math.cos(a) * maxR * val;
    const py = cy + Math.sin(a) * maxR * val;
    if (idx === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.closePath();
  ctx.fillStyle = 'rgba(56, 189, 248, 0.24)';
  ctx.fill();
  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 2.4;
  ctx.stroke();

  // Vertex dots
  AXES.forEach((axis, idx) => {
    const val = Math.max(8, Math.min(100, radar?.[axis.key] || 0)) / 100;
    const a = -Math.PI / 2 + idx * step;
    const px = cx + Math.cos(a) * maxR * val;
    const py = cy + Math.sin(a) * maxR * val;
    ctx.beginPath();
    ctx.arc(px, py, 3.6, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
  });
}
