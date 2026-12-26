'use strict';

// Pure weight-trend calculation, sanitization, sample data, and backup helpers.
const WEIGHT_TREND_SCHEMA = 1;
const KG_PER_LB = 0.45359237;
const MIN_WEIGHT_KG = 15;
const MAX_WEIGHT_KG = 450;
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

function pad2(n) {
  return String(n).padStart(2, '0');
}

function roundTo(val, digits = 2) {
  const f = Math.pow(10, digits);
  return Math.round((val + Number.EPSILON) * f) / f;
}

function todayISO(now = new Date()) {
  return now.getFullYear() + '-' + pad2(now.getMonth() + 1) + '-' + pad2(now.getDate());
}

function parseISODate(iso) {
  if (typeof iso !== 'string') return null;
  const m = DATE_RE.exec(iso.trim());
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (y < 1970 || y > 2200 || mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  const dt = new Date(y, mo - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return null;
  return dt;
}

function dayIndex(iso) {
  const dt = parseISODate(iso);
  if (!dt) return NaN;
  return Math.round(Date.UTC(dt.getFullYear(), dt.getMonth(), dt.getDate()) / 86400000);
}

function addDaysISO(iso, days) {
  const dt = parseISODate(iso);
  if (!dt || !Number.isFinite(days)) return null;
  dt.setDate(dt.getDate() + Math.round(days));
  return todayISO(dt);
}

function diffDaysISO(a, b) {
  const ia = dayIndex(a);
  const ib = dayIndex(b);
  if (!Number.isFinite(ia) || !Number.isFinite(ib)) return NaN;
  return ib - ia;
}

function kgToUnit(kg, unit) {
  return unit === 'lb' ? kg / KG_PER_LB : kg;
}

function unitToKg(val, unit) {
  return unit === 'lb' ? val * KG_PER_LB : val;
}

function formatWeight(kg, unit, digits = 1) {
  if (!Number.isFinite(kg)) return '—';
  return kgToUnit(kg, unit).toFixed(digits);
}

function formatDelta(deltaKg, unit, digits = 1) {
  if (!Number.isFinite(deltaKg)) return '—';
  const v = roundTo(kgToUnit(deltaKg, unit), digits);
  if (Math.abs(v) < Math.pow(10, -digits) / 2) return (0).toFixed(digits);
  return (v > 0 ? '+' : '−') + Math.abs(v).toFixed(digits);
}

function sanitizeNote(note) {
  if (typeof note !== 'string') return '';
  return note.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '').trim().slice(0, 120);
}

function sanitizeEntry(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const date = typeof raw.date === 'string' ? raw.date.trim() : '';
  if (!parseISODate(date)) return null;
  const weightKg = Number(raw.weightKg);
  if (!Number.isFinite(weightKg) || weightKg < MIN_WEIGHT_KG || weightKg > MAX_WEIGHT_KG) return null;
  return {
    date,
    weightKg: roundTo(weightKg, 3),
    note: sanitizeNote(raw.note)
  };
}

function sortAndDedupeEntries(list) {
  const map = new Map();
  for (const raw of Array.isArray(list) ? list : []) {
    const clean = sanitizeEntry(raw);
    if (clean) map.set(clean.date, clean);
  }
  return [...map.values()].sort((a, b) => a.date.localeCompare(b.date));
}

function createSampleData(today = todayISO()) {
  // 35 days of realistic daily fluctuations (+water retention spikes) with steady -0.45 kg/week trend.
  const offsets = [
    0.2, 0.7, 0.1, -0.3, 0.5, 0.8, 0.0,
    -0.2, 0.4, 0.6, -0.1, -0.4, 0.9, 0.3,
    -0.2, 0.1, 0.5, -0.3, -0.5, 0.2, 0.7,
    -0.1, -0.4, 0.3, 0.1, -0.6, 0.4, 0.5,
    -0.2, -0.3, 0.2, 0.6, -0.4, -0.1, -0.2
  ];
  const noteMap = {
    1: 'Hot pot dinner',
    5: 'Weekend brunch',
    12: 'Salty takeout',
    19: 'Long run',
    24: 'Poor sleep',
    31: 'Dinner party'
  };
  const baseStart = 73.4;
  const dailySlope = -0.064;
  const entries = [];
  for (let i = 0; i < offsets.length; i++) {
    const d = addDaysISO(today, i - (offsets.length - 1));
    const w = roundTo(baseStart + dailySlope * i + offsets[i], 1);
    entries.push({ date: d, weightKg: w, note: noteMap[i] || '' });
  }
  return {
    schemaVersion: WEIGHT_TREND_SCHEMA,
    unit: 'kg',
    smoothing: 'ema',
    rangeDays: 30,
    goalKg: 68.0,
    startKg: null,
    showRawLine: true,
    showMa7: true,
    showMa14: true,
    isSample: true,
    entries
  };
}

function defaultEmptyState() {
  return {
    schemaVersion: WEIGHT_TREND_SCHEMA,
    unit: 'kg',
    smoothing: 'ema',
    rangeDays: 30,
    goalKg: null,
    startKg: null,
    showRawLine: true,
    showMa7: true,
    showMa14: true,
    isSample: false,
    entries: []
  };
}

function sanitizeState(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const entries = sortAndDedupeEntries(raw.entries);
  const unit = raw.unit === 'lb' ? 'lb' : 'kg';
  const smoothing = raw.smoothing === 'sma' ? 'sma' : 'ema';
  const allowedRanges = [14, 30, 90, 0];
  const rangeDays = allowedRanges.includes(Number(raw.rangeDays)) ? Number(raw.rangeDays) : 30;
  const goalNum = raw.goalKg === null || raw.goalKg === undefined || raw.goalKg === '' ? null : Number(raw.goalKg);
  const goalKg = goalNum !== null && Number.isFinite(goalNum) && goalNum >= MIN_WEIGHT_KG && goalNum <= MAX_WEIGHT_KG
    ? roundTo(goalNum, 3) : null;
  const startNum = raw.startKg === null || raw.startKg === undefined || raw.startKg === '' ? null : Number(raw.startKg);
  const startKg = startNum !== null && Number.isFinite(startNum) && startNum >= MIN_WEIGHT_KG && startNum <= MAX_WEIGHT_KG
    ? roundTo(startNum, 3) : null;
  return {
    schemaVersion: WEIGHT_TREND_SCHEMA,
    unit,
    smoothing,
    rangeDays,
    goalKg,
    startKg,
    showRawLine: raw.showRawLine !== false,
    showMa7: raw.showMa7 !== false,
    showMa14: raw.showMa14 !== false,
    isSample: Boolean(raw.isSample) && entries.length > 0,
    entries
  };
}

function computeSeries(entries, smoothing = 'ema') {
  const sorted = sortAndDedupeEntries(entries);
  const result = [];
  const a7 = 2 / (7 + 1);
  const a14 = 2 / (14 + 1);
  let ema7 = null;
  let ema14 = null;
  let prevDay = null;

  for (let i = 0; i < sorted.length; i++) {
    const e = sorted[i];
    const di = dayIndex(e.date);
    let ma7, ma14;
    if (smoothing === 'sma') {
      let s7 = 0, c7 = 0, s14 = 0, c14 = 0;
      for (let j = i; j >= 0; j--) {
        const gap = di - dayIndex(sorted[j].date);
        if (gap < 7) { s7 += sorted[j].weightKg; c7++; }
        if (gap < 14) { s14 += sorted[j].weightKg; c14++; }
        else break;
      }
      ma7 = s7 / c7;
      ma14 = s14 / c14;
    } else {
      if (ema7 === null) {
        ema7 = e.weightKg;
        ema14 = e.weightKg;
      } else {
        const dt = Math.max(1, di - prevDay);
        // Gap-aware exponential decay keeps missed days mathematically smooth.
        const w7 = 1 - Math.pow(1 - a7, dt);
        const w14 = 1 - Math.pow(1 - a14, dt);
        ema7 = ema7 + w7 * (e.weightKg - ema7);
        ema14 = ema14 + w14 * (e.weightKg - ema14);
      }
      prevDay = di;
      ma7 = ema7;
      ma14 = ema14;
    }
    result.push({
      date: e.date,
      dayIndex: di,
      weightKg: e.weightKg,
      note: e.note,
      ma7: roundTo(ma7, 4),
      ma14: roundTo(ma14, 4),
      diffFromMa7: roundTo(e.weightKg - ma7, 4)
    });
  }
  return result;
}

function linearSlopePerDay(points) {
  if (points.length < 2) return null;
  const x0 = points[0].dayIndex;
  let sx = 0, sy = 0, sxx = 0, sxy = 0;
  const n = points.length;
  for (const p of points) {
    const x = p.dayIndex - x0;
    const y = p.ma7;
    sx += x; sy += y; sxx += x * x; sxy += x * y;
  }
  const denom = n * sxx - sx * sx;
  if (denom <= 0) return null;
  return (n * sxy - sx * sy) / denom;
}

function computeSummary(series, state) {
  if (!series.length) {
    return {
      count: 0,
      latest: null,
      trendKg: null,
      rawDeltaFromTrend: null,
      weeklyRateKg: null,
      startKg: state.startKg,
      goalKg: state.goalKg,
      remainingKg: null,
      progressPct: null,
      direction: 'none',
      etaDays: null,
      etaDate: null,
      etaState: 'no-data',
      nextMilestoneKg: null,
      toNextMilestoneKg: null
    };
  }
  const latest = series[series.length - 1];
  const trendKg = latest.ma7;
  const rawDeltaFromTrend = latest.weightKg - trendKg;

  // Weekly rate from smoothed trend over the most recent 28-day window (at least 2 points).
  const cutoff = latest.dayIndex - 27;
  let recent = series.filter(p => p.dayIndex >= cutoff);
  if (recent.length < 2) recent = series.slice(-Math.min(series.length, 7));
  const spanDays = recent.length >= 2 ? recent[recent.length - 1].dayIndex - recent[0].dayIndex : 0;
  const slope = spanDays >= 1 ? linearSlopePerDay(recent) : null;
  const weeklyRateKg = slope !== null && Number.isFinite(slope) ? roundTo(slope * 7, 3) : null;

  const startKg = state.startKg !== null ? state.startKg : series[0].ma7;
  const goalKg = state.goalKg;
  let remainingKg = null;
  let progressPct = null;
  let direction = 'none';
  let etaDays = null;
  let etaDate = null;
  let etaState = 'no-goal';
  let nextMilestoneKg = null;
  let toNextMilestoneKg = null;

  if (goalKg !== null) {
    remainingKg = roundTo(trendKg - goalKg, 3);
    const totalSpan = startKg - goalKg;
    if (Math.abs(totalSpan) < 0.05) {
      direction = 'maintain';
      progressPct = 100;
      etaState = 'reached';
    } else if (totalSpan > 0) {
      direction = 'lose';
      const done = startKg - trendKg;
      progressPct = Math.max(0, Math.min(100, (done / totalSpan) * 100));
      if (trendKg <= goalKg + 0.05) {
        etaState = 'reached';
        remainingKg = 0;
        progressPct = 100;
      } else {
        // Gentle sub-milestones in user units (1 kg or 2 lb steps, or 1/5 span when shorter).
        const stepKg = state.unit === 'lb' ? 2 * KG_PER_LB : 1;
        const effectiveStep = Math.min(stepKg, Math.max(0.2, totalSpan / 5));
        const milestonesPassed = Math.floor(Math.max(0, done) / effectiveStep);
        nextMilestoneKg = Math.max(goalKg, roundTo(startKg - (milestonesPassed + 1) * effectiveStep, 2));
        toNextMilestoneKg = roundTo(trendKg - nextMilestoneKg, 2);

        if (weeklyRateKg === null || spanDays < 3) {
          etaState = 'need-more';
        } else if (weeklyRateKg >= -0.02) {
          etaState = 'paused';
        } else {
          const days = Math.ceil((trendKg - goalKg) / (-weeklyRateKg / 7));
          if (days > 0 && days <= 1825) {
            etaDays = days;
            etaDate = addDaysISO(latest.date, days);
            etaState = 'ok';
          } else {
            etaState = 'far';
          }
        }
      }
    } else {
      direction = 'gain';
      const totalGain = goalKg - startKg;
      const done = trendKg - startKg;
      progressPct = Math.max(0, Math.min(100, (done / totalGain) * 100));
      if (trendKg >= goalKg - 0.05) {
        etaState = 'reached';
        remainingKg = 0;
        progressPct = 100;
      } else {
        const stepKg = state.unit === 'lb' ? 2 * KG_PER_LB : 1;
        const effectiveStep = Math.min(stepKg, Math.max(0.2, totalGain / 5));
        const milestonesPassed = Math.floor(Math.max(0, done) / effectiveStep);
        nextMilestoneKg = Math.min(goalKg, roundTo(startKg + (milestonesPassed + 1) * effectiveStep, 2));
        toNextMilestoneKg = roundTo(nextMilestoneKg - trendKg, 2);

        if (weeklyRateKg === null || spanDays < 3) {
          etaState = 'need-more';
        } else if (weeklyRateKg <= 0.02) {
          etaState = 'paused';
        } else {
          const days = Math.ceil((goalKg - trendKg) / (weeklyRateKg / 7));
          if (days > 0 && days <= 1825) {
            etaDays = days;
            etaDate = addDaysISO(latest.date, days);
            etaState = 'ok';
          } else {
            etaState = 'far';
          }
        }
      }
    }
  }

  return {
    count: series.length,
    latest,
    trendKg: roundTo(trendKg, 3),
    rawDeltaFromTrend: roundTo(rawDeltaFromTrend, 3),
    weeklyRateKg,
    startKg: roundTo(startKg, 3),
    goalKg,
    remainingKg,
    progressPct: progressPct !== null ? roundTo(progressPct, 1) : null,
    direction,
    etaDays,
    etaDate,
    etaState,
    nextMilestoneKg,
    toNextMilestoneKg
  };
}

function filterSeriesByRange(series, rangeDays) {
  if (!series.length || !rangeDays || rangeDays <= 0) return series;
  const endDay = series[series.length - 1].dayIndex;
  const cutoff = endDay - (rangeDays - 1);
  return series.filter(p => p.dayIndex >= cutoff);
}

function exportBackupJSON(state, now = new Date()) {
  const clean = sanitizeState(state) || defaultEmptyState();
  const payload = {
    app: 'weight-trend',
    schemaVersion: WEIGHT_TREND_SCHEMA,
    exportedAt: now.toISOString(),
    unit: clean.unit,
    smoothing: clean.smoothing,
    rangeDays: clean.rangeDays,
    goalKg: clean.goalKg,
    startKg: clean.startKg,
    showRawLine: clean.showRawLine,
    showMa7: clean.showMa7,
    showMa14: clean.showMa14,
    entries: clean.entries
  };
  return JSON.stringify(payload, null, 2) + '\n';
}

function parseBackupJSON(text) {
  if (typeof text !== 'string' || text.length > 5 * 1024 * 1024) {
    throw Error('invalid-size');
  }
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw Error('invalid-json');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw Error('invalid-format');
  }
  const rawEntries = Array.isArray(parsed.entries) ? parsed.entries : null;
  if (!rawEntries) throw Error('missing-entries');
  const entries = sortAndDedupeEntries(rawEntries);
  const dropped = rawEntries.length - entries.length;
  const goalNum = parsed.goalKg === null || parsed.goalKg === undefined || parsed.goalKg === '' ? null : Number(parsed.goalKg);
  const goalKg = goalNum !== null && Number.isFinite(goalNum) && goalNum >= MIN_WEIGHT_KG && goalNum <= MAX_WEIGHT_KG
    ? roundTo(goalNum, 3) : null;
  const startNum = parsed.startKg === null || parsed.startKg === undefined || parsed.startKg === '' ? null : Number(parsed.startKg);
  const startKg = startNum !== null && Number.isFinite(startNum) && startNum >= MIN_WEIGHT_KG && startNum <= MAX_WEIGHT_KG
    ? roundTo(startNum, 3) : null;
  return {
    unit: parsed.unit === 'lb' ? 'lb' : parsed.unit === 'kg' ? 'kg' : null,
    smoothing: parsed.smoothing === 'sma' ? 'sma' : parsed.smoothing === 'ema' ? 'ema' : null,
    goalKg,
    startKg,
    entries,
    dropped
  };
}

function csvSafeCell(value) {
  const s = String(value ?? '');
  const guarded = /^[=+\-@\t\r]/.test(s) ? "'" + s : s;
  return /[",\r\n]/.test(guarded) ? '"' + guarded.replaceAll('"', '""') + '"' : guarded;
}

function exportCSV(series, unit) {
  const header = ['date', `weight_${unit}`, `ma7_${unit}`, `ma14_${unit}`, `fluctuation_${unit}`, 'note'].join(',');
  const rows = series.map(p => [
    p.date,
    formatWeight(p.weightKg, unit, 2),
    formatWeight(p.ma7, unit, 2),
    formatWeight(p.ma14, unit, 2),
    roundTo(kgToUnit(p.diffFromMa7, unit), 2).toFixed(2),
    csvSafeCell(p.note)
  ].join(','));
  return '\uFEFF' + [header, ...rows].join('\n') + '\n';
}

if (typeof module !== 'undefined') {
  module.exports = {
    WEIGHT_TREND_SCHEMA, KG_PER_LB, MIN_WEIGHT_KG, MAX_WEIGHT_KG,
    roundTo, todayISO, parseISODate, dayIndex, addDaysISO, diffDaysISO,
    kgToUnit, unitToKg, formatWeight, formatDelta,
    sanitizeNote, sanitizeEntry, sortAndDedupeEntries,
    createSampleData, defaultEmptyState, sanitizeState,
    computeSeries, computeSummary, filterSeriesByRange,
    exportBackupJSON, parseBackupJSON, csvSafeCell, exportCSV
  };
}
