import { escapeHtml, fmtNum } from './utils.js';

export const PERIOD_OPTIONS = [
  { key: '1m', label: '1M', days: 30, title: 'Mensile' },
  { key: '3m', label: '3M', days: 90, title: 'Trimestrale' },
  { key: '6m', label: '6M', days: 180, title: 'Semestrale' },
  { key: '1y', label: '1A', days: 365, title: 'Annuale' },
  { key: 'all', label: 'Tutto', days: null, title: 'Tutto lo storico' },
];

export function parseTrunkFatKg(record) {
  if (!record || !record.segmental_fat_trunk) return null;
  const match = String(record.segmental_fat_trunk).match(/[-+]?\d*\.?\d+/);
  if (!match) return null;
  const n = Number(match[0]);
  return Number.isFinite(n) ? n : null;
}

function parseISODate(iso) {
  const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

function toISODate(dt) {
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getMondayISO(dateISO) {
  const dt = parseISODate(dateISO);
  const day = dt.getDay(); // 0=Sun, 1=Mon, ...
  const diff = day === 0 ? -6 : 1 - day;
  dt.setDate(dt.getDate() + diff);
  return toISODate(dt);
}

function formatWeekLabel(mondayISO) {
  const start = parseISODate(mondayISO);
  const end = new Date(start.getTime());
  end.setDate(end.getDate() + 6);
  const sDay = start.getDate();
  const eDay = end.getDate();
  const eMonth = end.toLocaleDateString('it-IT', { month: 'short' });
  const eYear = end.getFullYear();
  if (start.getMonth() === end.getMonth()) {
    return `${sDay}–${eDay} ${eMonth} ${eYear}`;
  }
  const sMonth = start.toLocaleDateString('it-IT', { month: 'short' });
  return `${sDay} ${sMonth}–${eDay} ${eMonth} ${eYear}`;
}

function formatShortAxisDate(iso) {
  const dt = parseISODate(iso);
  return dt.toLocaleDateString('it-IT', { day: '2-digit', month: 'short', year: '2-digit' });
}

export function filterRecordsByPeriod(records, periodKey) {
  if (!records || !records.length) return [];
  const opt = PERIOD_OPTIONS.find((p) => p.key === periodKey);
  if (!opt || !opt.days) return records.slice();

  const last = records[records.length - 1];
  const lastDt = parseISODate(last.date);
  const cutoff = new Date(lastDt.getTime());
  cutoff.setDate(cutoff.getDate() - opt.days);
  const cutoffISO = toISODate(cutoff);
  return records.filter((r) => r.date >= cutoffISO);
}

const AGG_FIELDS = [
  'weight_kg',
  'skeletal_muscle_kg',
  'skeletal_muscle_pct',
  'fat_mass_kg',
  'body_fat_pct',
  'trunk_fat_kg',
  'subcutaneous_fat_pct',
  'visceral_fat',
];

export function aggregateWeekly(records) {
  const buckets = new Map();
  for (const r of records || []) {
    if (!r.date) continue;
    const weekKey = getMondayISO(r.date);
    if (!buckets.has(weekKey)) {
      const sums = {};
      const counts = {};
      for (const f of AGG_FIELDS) {
        sums[f] = 0;
        counts[f] = 0;
      }
      buckets.set(weekKey, { weekStart: weekKey, totalRecords: 0, sums, counts });
    }
    const b = buckets.get(weekKey);
    b.totalRecords += 1;

    const enriched = {
      ...r,
      trunk_fat_kg: parseTrunkFatKg(r),
    };
    for (const f of AGG_FIELDS) {
      const v = enriched[f];
      if (typeof v === 'number' && Number.isFinite(v)) {
        b.sums[f] += v;
        b.counts[f] += 1;
      }
    }
  }

  const weeks = Array.from(buckets.values()).sort((a, b) => a.weekStart.localeCompare(b.weekStart));
  const baseTime = weeks.length ? parseISODate(weeks[0].weekStart).getTime() : 0;

  return weeks.map((b) => {
    const dayOffset = Math.round((parseISODate(b.weekStart).getTime() - baseTime) / 86400000);
    const row = {
      weekStart: b.weekStart,
      weekLabel: formatWeekLabel(b.weekStart),
      dayOffset,
      count: b.totalRecords,
    };
    for (const f of AGG_FIELDS) {
      row[f] = b.counts[f] > 0 ? b.sums[f] / b.counts[f] : null;
    }
    return row;
  });
}

export function computeLinearRegression(points) {
  if (!points || points.length < 2) return null;
  const n = points.length;
  let sumX = 0;
  let sumY = 0;
  let sumXY = 0;
  let sumXX = 0;
  for (const p of points) {
    sumX += p.x;
    sumY += p.y;
    sumXY += p.x * p.y;
    sumXX += p.x * p.x;
  }
  const denom = n * sumXX - sumX * sumX;
  if (Math.abs(denom) < 1e-9) return null;
  const slope = (n * sumXY - sumX * sumY) / denom;
  const intercept = (sumY - slope * sumX) / n;
  const x0 = points[0].x;
  const x1 = points[n - 1].x;
  const y0 = slope * x0 + intercept;
  const y1 = slope * x1 + intercept;
  return {
    slope,
    intercept,
    x0,
    x1,
    y0,
    y1,
    delta: y1 - y0,
  };
}

function getBounds(values) {
  const min = Math.min(...values);
  const max = Math.max(...values);
  if (Math.abs(max - min) < 1e-6) {
    const pad = Math.max(0.5, Math.abs(min) * 0.05);
    return { min: min - pad, max: max + pad, rawMin: min, rawMax: max };
  }
  const pad = (max - min) * 0.14;
  return { min: min - pad, max: max + pad, rawMin: min, rawMax: max };
}

/**
 * Renders an interactive SVG chart (dual-axis or normalized 0-100%) with weekly points and linear trendlines.
 * config = {
 *   mode: 'dual' | 'normalized',
 *   weeks: [...],
 *   showTrend: boolean,
 *   series: [{ key, label, unit, decimals, color, axis: 'left' | 'right' }]
 * }
 */
export function renderInteractiveChart(hostEl, config) {
  const { mode = 'dual', weeks = [], showTrend = true, series = [] } = config;

  if (!weeks.length) {
    hostEl.innerHTML = `<div class="empty-state" style="padding:18px;">Nessun dato disponibile nel periodo selezionato.</div>`;
    return;
  }

  const W = 600;
  const H = 210;
  const padL = 46;
  const padR = mode === 'dual' ? 46 : 16;
  const padT = 16;
  const padB = 28;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const minX = weeks[0].dayOffset;
  const maxX = weeks[weeks.length - 1].dayOffset;
  const xSpan = Math.max(1, maxX - minX);
  const xToPx = (dayOffset) =>
    weeks.length === 1 ? padL + plotW / 2 : padL + ((dayOffset - minX) / xSpan) * plotW;

  // Compute per-series points, bounds, and regression
  const computed = series.map((s) => {
    const pts = [];
    weeks.forEach((w, idx) => {
      const val = w[s.key];
      if (val !== null && val !== undefined && Number.isFinite(val)) {
        pts.push({ idx, x: w.dayOffset, y: val });
      }
    });
    const vals = pts.map((p) => p.y);
    const bounds = vals.length ? getBounds(vals) : { min: 0, max: 1, rawMin: 0, rawMax: 1 };
    const reg = computeLinearRegression(pts);
    const latest = pts.length ? pts[pts.length - 1].y : null;
    return { ...s, pts, bounds, reg, latest };
  });

  const hasAnyData = computed.some((s) => s.pts.length > 0);
  if (!hasAnyData) {
    hostEl.innerHTML = `<div class="empty-state" style="padding:18px;">Dati insufficienti per queste metriche nel periodo scelto.</div>`;
    return;
  }

  function yToPx(seriesObj, val) {
    if (mode === 'normalized') {
      const span = seriesObj.bounds.rawMax - seriesObj.bounds.rawMin;
      const norm = Math.abs(span) < 1e-6 ? 0.5 : (val - seriesObj.bounds.rawMin) / span;
      const clamped = Math.max(-0.08, Math.min(1.08, norm));
      return padT + (1 - clamped) * plotH;
    }
    const span = seriesObj.bounds.max - seriesObj.bounds.min || 1;
    return padT + (1 - (val - seriesObj.bounds.min) / span) * plotH;
  }

  // Horizontal grid lines (4 steps)
  const gridLines = [0, 0.333, 0.666, 1]
    .map((f) => {
      const y = (padT + f * plotH).toFixed(1);
      return `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="currentColor" opacity="0.1"/>`;
    })
    .join('');

  // Y-axis labels
  let yAxisMarkup = '';
  if (mode === 'normalized') {
    yAxisMarkup = `
      <text x="${padL - 6}" y="${padT + 4}" text-anchor="end" font-size="10" fill="currentColor" opacity="0.6">100%</text>
      <text x="${padL - 6}" y="${(padT + plotH / 2 + 4).toFixed(1)}" text-anchor="end" font-size="10" fill="currentColor" opacity="0.6">50%</text>
      <text x="${padL - 6}" y="${padT + plotH + 3}" text-anchor="end" font-size="10" fill="currentColor" opacity="0.6">0%</text>
    `;
  } else {
    const leftS = computed.find((s) => s.axis !== 'right') || computed[0];
    const rightS = computed.find((s) => s.axis === 'right');
    if (leftS && leftS.pts.length) {
      const mid = (leftS.bounds.min + leftS.bounds.max) / 2;
      yAxisMarkup += `
        <text x="${padL - 6}" y="${padT + 4}" text-anchor="end" font-size="10" fill="${leftS.color}" font-weight="600">${fmtNum(leftS.bounds.max, leftS.decimals)}</text>
        <text x="${padL - 6}" y="${(padT + plotH / 2 + 4).toFixed(1)}" text-anchor="end" font-size="10" fill="${leftS.color}" opacity="0.8">${fmtNum(mid, leftS.decimals)}</text>
        <text x="${padL - 6}" y="${padT + plotH + 3}" text-anchor="end" font-size="10" fill="${leftS.color}" font-weight="600">${fmtNum(leftS.bounds.min, leftS.decimals)}</text>
      `;
    }
    if (rightS && rightS.pts.length) {
      const mid = (rightS.bounds.min + rightS.bounds.max) / 2;
      yAxisMarkup += `
        <text x="${W - padR + 6}" y="${padT + 4}" text-anchor="start" font-size="10" fill="${rightS.color}" font-weight="600">${fmtNum(rightS.bounds.max, rightS.decimals)}</text>
        <text x="${W - padR + 6}" y="${(padT + plotH / 2 + 4).toFixed(1)}" text-anchor="start" font-size="10" fill="${rightS.color}" opacity="0.8">${fmtNum(mid, rightS.decimals)}</text>
        <text x="${W - padR + 6}" y="${padT + plotH + 3}" text-anchor="start" font-size="10" fill="${rightS.color}" font-weight="600">${fmtNum(rightS.bounds.min, rightS.decimals)}</text>
      `;
    }
  }

  // X-axis date ticks (start, middle, end)
  const firstDate = formatShortAxisDate(weeks[0].weekStart);
  const lastDate = formatShortAxisDate(weeks[weeks.length - 1].weekStart);
  const midWeek = weeks.length >= 3 ? weeks[Math.floor(weeks.length / 2)] : null;
  const xAxisMarkup = `
    <text x="${padL}" y="${H - 6}" text-anchor="start" font-size="10" fill="currentColor" opacity="0.65">${escapeHtml(firstDate)}</text>
    ${
      midWeek
        ? `<text x="${xToPx(midWeek.dayOffset).toFixed(1)}" y="${H - 6}" text-anchor="middle" font-size="10" fill="currentColor" opacity="0.65">${escapeHtml(formatShortAxisDate(midWeek.weekStart))}</text>`
        : ''
    }
    ${
      weeks.length > 1
        ? `<text x="${W - padR}" y="${H - 6}" text-anchor="end" font-size="10" fill="currentColor" opacity="0.65">${escapeHtml(lastDate)}</text>`
        : ''
    }
  `;

  // Series lines, trendlines, and points
  const seriesMarkup = computed
    .map((s) => {
      if (!s.pts.length) return '';
      const polyPts = s.pts.map((p) => `${xToPx(p.x).toFixed(1)},${yToPx(s, p.y).toFixed(1)}`).join(' ');
      const trendLine =
        showTrend && s.reg
          ? `<line x1="${xToPx(s.reg.x0).toFixed(1)}" y1="${yToPx(s, s.reg.y0).toFixed(1)}" x2="${xToPx(s.reg.x1).toFixed(1)}" y2="${yToPx(s, s.reg.y1).toFixed(1)}" stroke="${s.color}" stroke-width="1.8" stroke-dasharray="6 4" opacity="0.72"/>`
          : '';
      const showDots = s.pts.length <= 28;
      const dots = showDots
        ? s.pts
            .map(
              (p) =>
                `<circle cx="${xToPx(p.x).toFixed(1)}" cy="${yToPx(s, p.y).toFixed(1)}" r="3.2" fill="${s.color}" stroke="var(--surface)" stroke-width="1.2"/>`
            )
            .join('')
        : '';
      return `
        ${trendLine}
        <polyline fill="none" stroke="${s.color}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round" points="${polyPts}"/>
        ${dots}
      `;
    })
    .join('');

  // Invisible hit zones per week for tap/hover inspection
  const hitZones = weeks
    .map((w, idx) => {
      const cx = xToPx(w.dayOffset);
      const prevX = idx > 0 ? xToPx(weeks[idx - 1].dayOffset) : padL;
      const nextX = idx < weeks.length - 1 ? xToPx(weeks[idx + 1].dayOffset) : W - padR;
      const xStart = idx === 0 ? padL : (prevX + cx) / 2;
      const xEnd = idx === weeks.length - 1 ? W - padR : (cx + nextX) / 2;
      return `<rect class="chart-hit" data-week-idx="${idx}" x="${xStart.toFixed(1)}" y="${padT}" width="${Math.max(4, xEnd - xStart).toFixed(1)}" height="${plotH}" fill="transparent" style="cursor:pointer;"/>`;
    })
    .join('');

  // Legend with latest value, min-max (for normalized), and trend delta badge
  const legendMarkup = computed
    .map((s) => {
      const valText = s.latest !== null ? `${fmtNum(s.latest, s.decimals)}${s.unit}` : '-';
      const trendBadge =
        showTrend && s.reg
          ? `<span class="chart-trend-pill" style="border-color:${s.color}; color:${s.color};">Trend ${s.reg.delta >= 0 ? '+' : ''}${fmtNum(s.reg.delta, s.decimals)}${s.unit}</span>`
          : '';
      const rangeText =
        mode === 'normalized' && s.pts.length
          ? `<span class="muted" style="font-size:0.72rem;">(${fmtNum(s.bounds.rawMin, s.decimals)}–${fmtNum(s.bounds.rawMax, s.decimals)}${s.unit})</span>`
          : '';
      return `
        <div class="chart-legend-item">
          <span class="chart-dot" style="background:${s.color};"></span>
          <span class="chart-legend-label">${escapeHtml(s.label)}</span>
          <strong>${valText}</strong>
          ${rangeText}
          ${trendBadge}
        </div>
      `;
    })
    .join('');

  hostEl.innerHTML = `
    <div class="chart-legend">${legendMarkup}</div>
    <div class="chart-svg-wrap">
      <svg viewBox="0 0 ${W} ${H}" class="chart-svg" role="img">
        ${gridLines}
        ${yAxisMarkup}
        ${xAxisMarkup}
        ${seriesMarkup}
        <line class="chart-cursor hidden" x1="0" y1="${padT}" x2="0" y2="${padT + plotH}" stroke="var(--text-muted)" stroke-width="1.2" stroke-dasharray="3 3"/>
        ${hitZones}
      </svg>
    </div>
    <div class="chart-readout muted">Tocca un punto sul grafico per leggere i valori medi della settimana (${weeks.length} settimane).</div>
  `;

  const cursorEl = hostEl.querySelector('.chart-cursor');
  const readoutEl = hostEl.querySelector('.chart-readout');

  function selectWeek(idx) {
    const w = weeks[idx];
    if (!w) return;
    const cx = xToPx(w.dayOffset).toFixed(1);
    cursorEl.setAttribute('x1', cx);
    cursorEl.setAttribute('x2', cx);
    cursorEl.classList.remove('hidden');

    const parts = computed.map((s) => {
      const v = w[s.key];
      const str = v !== null && v !== undefined ? `${fmtNum(v, s.decimals)}${s.unit}` : '-';
      return `<span style="color:${s.color}; font-weight:700;">${escapeHtml(s.label)}: ${str}</span>`;
    });

    readoutEl.innerHTML = `
      <strong>Sett. ${escapeHtml(w.weekLabel)}</strong> (${w.count} ${w.count === 1 ? 'pesata' : 'pesate'}) — ${parts.join(' · ')}
    `;
  }

  hostEl.querySelectorAll('.chart-hit').forEach((rect) => {
    const idx = Number(rect.dataset.weekIdx);
    rect.addEventListener('click', () => selectWeek(idx));
    rect.addEventListener('mouseenter', () => selectWeek(idx));
  });
}
