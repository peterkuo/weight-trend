'use strict';

const el = id => document.getElementById(id);
const LANG_KEY = 'weight-trend.language';
const DATA_KEY = 'weight-trend.data';
const SVG_NS = 'http://www.w3.org/2000/svg';
const SAMPLE_NOTE_KEYS = {
  'Hot pot dinner': 'sampleNoteHotPot',
  'Weekend brunch': 'sampleNoteBrunch',
  'Salty takeout': 'sampleNoteTakeout',
  'Long run': 'sampleNoteRun',
  'Poor sleep': 'sampleNoteSleep',
  'Dinner party': 'sampleNoteParty'
};

const language = el('language');
const helpDialog = el('helpDialog');
const wipeDialog = el('wipeDialog');
const importDialog = el('importDialog');
const toast = el('toast');
let toastTimer = 0;

function showToast(message, durationMs = 2000) {
  if (!toast) return;
  if (blocked) message = tr('writeConflict');
  clearTimeout(toastTimer);
  toast.textContent = String(message ?? '');
  if (typeof toast.showPopover === 'function') {
    try { if (toast.matches(':popover-open')) toast.hidePopover(); } catch {}
    try { toast.showPopover(); } catch {}
  }
  toast.classList.add('show');
  toastTimer = setTimeout(() => {
    toast.classList.remove('show');
    if (typeof toast.hidePopover === 'function') {
      try { if (toast.matches(':popover-open')) toast.hidePopover(); } catch {}
    }
  }, durationMs);
}

let choice = matchLanguage(new URLSearchParams(location.search).get('lang'));
try { choice ||= matchLanguage(localStorage.getItem(LANG_KEY)); } catch {}

el('version').textContent = RELEASE + ' · Beta';
language.add(new Option('', 'auto'));
for (const [code, text] of Object.entries(messages)) language.add(new Option(text.name, code));

function currentLang() {
  return choice || detectLanguage(navigator.languages, navigator.language);
}

function tr(key) {
  const code = currentLang();
  return (messages[code] && messages[code][key]) || messages.en[key] || key;
}

let baseline = null;
let state = loadState();
let committed = cloneState(state);
let writing = 0;
let blocked = false;
let editingDate = null;
let selectedDate = null;
let showAllEntries = false;
let undoSnapshot = null;
let undoLabelKey = '';
let pendingImport = null;


function hasPendingWork() {
  return blocked || writing > 0 || Boolean(editingDate) || Boolean(el('entryWeight').value.trim()) || Boolean(el('entryNote').value.trim());
}

function loadState() {
  try {
    const raw = localStorage.getItem(DATA_KEY);
    baseline = raw;
    if (raw) {
      const parsed = JSON.parse(raw);
      const clean = sanitizeState(parsed);
      if (clean) return clean;
    }
  } catch {
    // Corrupted or blocked storage gracefully recovers with sample data.
  }
  return createSampleData();
}

// Keep a short-lived revision marker while other tabs receive the storage
// event. An out-of-date tab must never overwrite a more recent revision.
function serialized(key, action) {
  if (!navigator.locks?.request) return Promise.resolve().then(action);
  const marker = key + ':saved:';
  const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
  return navigator.locks.request(key, async () => {
    const { held } = await navigator.locks.query();
    const latest = Math.max(0, ...held.filter(l => l.name.startsWith(marker))
      .map(l => Number(l.name.slice(marker.length))));
    if (latest) {
      for (let i = 0; i < 10; i++) {
        let current;
        try { current = JSON.parse(localStorage.getItem(key)); }
        catch { return null; }
        if (current?.revision >= latest) break;
        if (i === 9) return null;
        await delay(10);
      }
    }
    const result = action();
    if (result) {
      await new Promise(resolve => {
        navigator.locks.request(marker + result.revision, {mode:'shared'}, () => {
          resolve();
          return delay(1000);
        }).catch(resolve);
      });
    }
    return result;
  });
}





function persistState(day = null) {
  const draft = cloneState(state);
  const previous = committed;
  const expected = baseline;
  writing++;
  return serialized(DATA_KEY, () => {
    let raw, record;
    try {
      raw = localStorage.getItem(DATA_KEY);
      record = JSON.parse(raw);
    } catch { return null; }
    if (blocked || (raw && !Array.isArray(record?.entries))) return null;
    let next = draft;
    if (raw !== expected) {
      if (!day || !raw) return null;
      next = sanitizeState(record);
      if (!next || next.entries.length !== record.entries.length || next.unit !== previous.unit) return null;
      const find = s => s.entries.find(e => e.date === day);
      if (JSON.stringify(find(previous)) !== JSON.stringify(find(next))) return null;
      const entries = next.entries.filter(e => e.date !== day);
      if (find(draft)) entries.push(find(draft));
      next.entries = sortAndDedupeEntries(entries);
      next.isSample = false;
      undoSnapshot = null;
    }
    const revision = (Number.isSafeInteger(record?.revision) ? record.revision : 0) + 1;
    const text = JSON.stringify({...next,revision});
    try { localStorage.setItem(DATA_KEY,text); } catch { return null; }
    baseline = text;
    committed = next;
    return {revision};
  }).catch(() => null).then(result => {
    writing--;
    if (!result) {
      blocked = true;
      undoSnapshot = null;
      showToast(tr('writeConflict'),6000);
    }
    if (!writing) {
      state = cloneState(committed);
      renderAll();
    }
    return !!result;
  });
}

function cloneState(s) {
  return {
    schemaVersion: s.schemaVersion,
    unit: s.unit,
    smoothing: s.smoothing,
    rangeDays: s.rangeDays,
    goalKg: s.goalKg,
    startKg: s.startKg,
    showRawLine: s.showRawLine,
    showMa7: s.showMa7,
    showMa14: s.showMa14,
    isSample: s.isSample,
    entries: s.entries.map(e => ({ date: e.date, weightKg: e.weightKg, note: e.note }))
  };
}

function rememberUndo(labelKey) {
  undoSnapshot = cloneState(state);
  undoLabelKey = labelKey;
  renderUndoBar();
}

function renderUndoBar() {
  const bar = el('undoBar');
  if (!undoSnapshot) {
    bar.hidden = true;
    return;
  }
  el('undoLabel').textContent = tr(undoLabelKey);
  bar.hidden = false;
}

function localizedNote(note) {
  if (state.isSample && Object.hasOwn(SAMPLE_NOTE_KEYS, note)) {
    return tr(SAMPLE_NOTE_KEYS[note]);
  }
  return note || '';
}

function svgEl(tag, attrs = {}) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    node.setAttribute(k, String(v));
  }
  return node;
}

function translate() {
  const code = currentLang();
  const t = messages[code];
  document.documentElement.lang = code;
  document.documentElement.dir = code === 'ar' ? 'rtl' : 'ltr';
  document.title = t.appTitle;
  const metaDesc = document.querySelector('meta[name="description"]');
  if (metaDesc) metaDesc.setAttribute('content', t.appDesc);
  language.options[0].textContent = t.auto;
  language.value = choice || 'auto';
  for (const id of ['language', 'help', 'close']) el(id).setAttribute('aria-label', t[id]);
  el('wipeCloseBtn').setAttribute('aria-label', t.close);
  el('importCloseBtn').setAttribute('aria-label', t.close);
  el('stepMinus').setAttribute('aria-label', t.stepMinus);
  el('stepPlus').setAttribute('aria-label', t.stepPlus);
  el('toggleRaw').setAttribute('aria-label', t.toggleRawAria);
  el('toggleMa7').setAttribute('aria-label', t.toggleMa7Aria);
  el('toggleMa14').setAttribute('aria-label', t.toggleMa14Aria);
  el('trendChart').setAttribute('aria-label', t.chartAria);
  el('entryNote').setAttribute('placeholder', t.notePlaceholder);
  el('startInput').setAttribute('placeholder', t.startPlaceholder);
  for (const node of document.querySelectorAll('[data-text]')) {
    node.textContent = t[node.dataset.text] || messages.en[node.dataset.text] || '';
  }
  const fb = el('feedback');
  if (fb) {
    const ver = typeof RELEASE === 'string' ? RELEASE : '';
    const params = new URLSearchParams({ app: 'weight-trend', v: ver, lang: code });
    fb.setAttribute('href', 'https://peterkuo.github.io/webApps/feedback/?' + params.toString());
  }
  renderAll();
}

function syncUnitControls() {
  const u = state.unit;
  el('unitSelect').value = u;
  el('smoothingSelect').value = state.smoothing;
  el('entryUnitTag').textContent = u;
  el('statTrendUnit').textContent = u;
  el('statRawUnit').textContent = u;
  el('statRateUnit').textContent = u + ' ' + tr('statPerWeek');
  el('statGoalUnit').textContent = u;
  el('goalInput').value = state.goalKg !== null ? formatWeight(state.goalKg, u, 1) : '';
  el('startInput').value = state.startKg !== null ? formatWeight(state.startKg, u, 1) : '';
  el('weightFieldLabel').textContent = `${tr('weightLabel')} (${u})`;
  el('goalFieldLabel').textContent = `${tr('goalLabel')} (${u})`;
  el('startFieldLabel').textContent = `${tr('startLabel')} (${u})`;
  const latest = state.entries.length ? state.entries[state.entries.length - 1] : null;
  const placeholderVal = latest ? formatWeight(latest.weightKg, u, 1) : (u === 'lb' ? '154.0' : '70.0');
  el('entryWeight').setAttribute('placeholder', placeholderVal);
  el('goalInput').setAttribute('placeholder', u === 'lb' ? '150.0' : '68.0');
}

function renderSummary(series) {
  const u = state.unit;
  const sum = computeSummary(series, state);
  el('sampleBanner').hidden = !state.isSample;
  renderUndoBar();

  if (!sum.count) {
    el('statTrendValue').textContent = '—';
    el('statTrendHint').textContent = tr('statNoData');
    el('statRawValue').textContent = '—';
    el('statRawDate').textContent = '—';
    el('statRateValue').textContent = '—';
    el('statRateHint').textContent = tr('statNeedMore');
    el('statGoalValue').textContent = '—';
    el('statGoalHint').textContent = state.goalKg !== null ? tr('statNoData') : tr('statSetGoal');
    el('goalProgressFill').style.width = '0%';
    return;
  }

  el('statTrendValue').textContent = formatWeight(sum.trendKg, u, 1);
  const diffDisp = formatDelta(sum.rawDeltaFromTrend, u, 1);
  el('statTrendHint').textContent = Math.abs(sum.rawDeltaFromTrend) < 0.05
    ? tr('statEven')
    : `${diffDisp} ${u} ${tr('statVsTrend')} · ${tr('statNormalWave')}`;

  el('statRawValue').textContent = formatWeight(sum.latest.weightKg, u, 1);
  el('statRawDate').textContent = sum.latest.date;

  if (sum.weeklyRateKg === null) {
    el('statRateValue').textContent = '—';
    el('statRateHint').textContent = tr('statNeedMore');
  } else {
    el('statRateValue').textContent = formatDelta(sum.weeklyRateKg, u, 2);
    el('statRateHint').textContent = state.smoothing === 'ema' ? tr('smoothEma') : tr('smoothSma');
  }

  if (sum.goalKg === null) {
    el('statGoalValue').textContent = '—';
    el('statGoalHint').textContent = tr('statSetGoal');
    el('goalProgressFill').style.width = '0%';
  } else if (sum.etaState === 'reached') {
    el('statGoalValue').textContent = formatWeight(sum.goalKg, u, 1);
    el('statGoalHint').textContent = tr('statReached');
    el('goalProgressFill').style.width = '100%';
  } else {
    const absRem = formatWeight(Math.abs(sum.remainingKg), u, 1);
    el('statGoalValue').textContent = absRem;
    const pct = sum.progressPct !== null ? Math.round(sum.progressPct) : 0;
    el('goalProgressFill').style.width = pct + '%';
    const parts = [];
    parts.push(`${pct}% ${tr('statDone')}`);
    if (sum.etaState === 'ok' && sum.etaDate) {
      parts.push(`${tr('statEstDate')} ${sum.etaDate} (${sum.etaDays} ${tr('statDays')})`);
    } else if (sum.etaState === 'need-more') {
      parts.push(tr('statNeedMore'));
    } else if (sum.etaState === 'paused') {
      parts.push(tr('statPaused'));
    } else if (sum.etaState === 'far') {
      parts.push(tr('statFar'));
    }
    if (sum.toNextMilestoneKg !== null && sum.toNextMilestoneKg > 0.05) {
      parts.push(`${tr('statNextMilestone')}: ${formatWeight(sum.nextMilestoneKg, u, 1)} ${u}`);
    }
    el('statGoalHint').textContent = parts.join(' · ');
  }
}

function renderControls() {
  for (const id of ['range14', 'range30', 'range90', 'rangeAll']) {
    const btn = el(id);
    const active = Number(btn.dataset.range) === state.rangeDays;
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
  }
  el('toggleRaw').setAttribute('aria-pressed', state.showRawLine ? 'true' : 'false');
  el('toggleMa7').setAttribute('aria-pressed', state.showMa7 ? 'true' : 'false');
  el('toggleMa14').setAttribute('aria-pressed', state.showMa14 ? 'true' : 'false');
  el('legendGoalWrap').hidden = state.goalKg === null;
  el('editingBadge').hidden = !editingDate;
  el('cancelEditBtn').hidden = !editingDate;
  el('saveEntryBtn').textContent = editingDate ? tr('updateBtn') : tr('saveBtn');
}

function renderInspector(point) {
  const box = el('inspector');
  box.replaceChildren();
  if (!point) {
    const span = document.createElement('span');
    span.textContent = tr('inspectorPlaceholder');
    box.append(span);
    return;
  }
  const u = state.unit;
  const dateEl = document.createElement('strong');
  dateEl.dir = 'ltr';
  dateEl.textContent = point.date;

  const rawEl = document.createElement('span');
  rawEl.dir = 'ltr';
  rawEl.textContent = `${tr('inspectorRaw')}: ${formatWeight(point.weightKg, u, 1)} ${u}`;

  const ma7El = document.createElement('span');
  ma7El.className = 'insp-ma7';
  ma7El.dir = 'ltr';
  ma7El.textContent = `${tr('inspectorMa7')}: ${formatWeight(point.ma7, u, 1)} ${u}`;

  const ma14El = document.createElement('span');
  ma14El.className = 'insp-ma14';
  ma14El.dir = 'ltr';
  ma14El.textContent = `${tr('inspectorMa14')}: ${formatWeight(point.ma14, u, 1)} ${u}`;

  const diffEl = document.createElement('span');
  diffEl.dir = 'ltr';
  diffEl.textContent = `${tr('inspectorDiff')}: ${formatDelta(point.diffFromMa7, u, 1)} ${u}`;

  box.append(dateEl, rawEl, ma7El, ma14El, diffEl);
  const note = localizedNote(point.note);
  if (note) {
    const noteEl = document.createElement('span');
    noteEl.textContent = `· ${note}`;
    box.append(noteEl);
  }
}

function renderChart(series) {
  const svg = el('trendChart');
  const empty = el('chartEmpty');
  svg.replaceChildren();

  const visible = filterSeriesByRange(series, state.rangeDays);
  if (!visible.length) {
    empty.hidden = false;
    el('chartEmptyTitle').textContent = tr('chartEmptyTitle');
    el('chartEmptyHint').textContent = tr('chartEmptyHint');
    renderInspector(null);
    return;
  }
  empty.hidden = true;

  const W = 640, H = 280;
  const pad = { top: 20, right: 18, bottom: 32, left: 48 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;
  const u = state.unit;

  const vals = [];
  for (const p of visible) {
    vals.push(kgToUnit(p.weightKg, u));
    if (state.showMa7) vals.push(kgToUnit(p.ma7, u));
    if (state.showMa14) vals.push(kgToUnit(p.ma14, u));
  }
  if (state.goalKg !== null) vals.push(kgToUnit(state.goalKg, u));

  let minV = Math.min(...vals);
  let maxV = Math.max(...vals);
  if (!Number.isFinite(minV) || !Number.isFinite(maxV)) {
    minV = 60;
    maxV = 75;
  }
  const rawSpan = Math.max(1.2, maxV - minV);
  minV -= rawSpan * 0.14;
  maxV += rawSpan * 0.14;
  const spanV = maxV - minV;

  const minDay = visible[0].dayIndex;
  const maxDay = visible[visible.length - 1].dayIndex;
  const spanDay = Math.max(1, maxDay - minDay);

  const xOf = di => visible.length === 1
    ? pad.left + plotW / 2
    : pad.left + ((di - minDay) / spanDay) * plotW;
  const yOf = val => pad.top + (1 - (val - minV) / spanV) * plotH;

  // Horizontal grid + Y labels (4 ticks)
  const ticks = 4;
  for (let i = 0; i <= ticks; i++) {
    const t = i / ticks;
    const y = pad.top + t * plotH;
    const v = maxV - t * spanV;
    svg.append(svgEl('line', {
      x1: pad.left, y1: y.toFixed(1),
      x2: W - pad.right, y2: y.toFixed(1),
      stroke: '#e3e1d6', 'stroke-width': 1
    }));
    const label = svgEl('text', {
      x: pad.left - 8, y: (y + 4).toFixed(1),
      'text-anchor': 'end', fill: '#59675d', 'font-size': 11
    });
    label.textContent = v.toFixed(1);
    svg.append(label);
  }

  // X date labels (start, middle, end)
  const labelIndices = visible.length === 1 ? [0] :
    visible.length === 2 ? [0, 1] :
      [0, Math.floor((visible.length - 1) / 2), visible.length - 1];
  for (const idx of labelIndices) {
    const p = visible[idx];
    const x = xOf(p.dayIndex);
    const anchor = idx === 0 && visible.length > 1 ? 'start' :
      idx === visible.length - 1 && visible.length > 1 ? 'end' : 'middle';
    const text = svgEl('text', {
      x: x.toFixed(1), y: H - 10,
      'text-anchor': anchor, fill: '#59675d', 'font-size': 11
    });
    text.textContent = p.date.slice(5);
    svg.append(text);
  }

  // Goal dashed line
  if (state.goalKg !== null) {
    const gy = yOf(kgToUnit(state.goalKg, u));
    svg.append(svgEl('line', {
      x1: pad.left, y1: gy.toFixed(1),
      x2: W - pad.right, y2: gy.toFixed(1),
      stroke: '#b3743b', 'stroke-width': 1.5, 'stroke-dasharray': '5 4'
    }));
    const gl = svgEl('text', {
      x: W - pad.right, y: Math.max(pad.top + 10, gy - 5).toFixed(1),
      'text-anchor': 'end', fill: '#995e29', 'font-size': 10.5, 'font-weight': 600
    });
    gl.textContent = `${tr('legendGoal')} ${formatWeight(state.goalKg, u, 1)}`;
    svg.append(gl);
  }

  const polylinePath = accessor => visible
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${xOf(p.dayIndex).toFixed(1)},${yOf(accessor(p)).toFixed(1)}`)
    .join(' ');

  // Soft translucent area under 7-day moving average
  if (state.showMa7 && visible.length >= 2) {
    const firstX = xOf(visible[0].dayIndex).toFixed(1);
    const lastX = xOf(visible[visible.length - 1].dayIndex).toFixed(1);
    const baseY = (pad.top + plotH).toFixed(1);
    const areaD = `${polylinePath(p => kgToUnit(p.ma7, u))} L${lastX},${baseY} L${firstX},${baseY} Z`;
    svg.append(svgEl('path', { d: areaD, fill: '#345747', opacity: '0.07' }));
  }

  // Optional raw daily connecting polyline (very subtle dashed)
  if (state.showRawLine && visible.length >= 2) {
    svg.append(svgEl('path', {
      d: polylinePath(p => kgToUnit(p.weightKg, u)),
      fill: 'none', stroke: '#9ab0a3', 'stroke-width': 1.25,
      'stroke-dasharray': '2 3', 'stroke-linejoin': 'round'
    }));
  }

  // 14-day moving average curve
  if (state.showMa14 && visible.length >= 2) {
    svg.append(svgEl('path', {
      d: polylinePath(p => kgToUnit(p.ma14, u)),
      fill: 'none', stroke: '#4f6d82', 'stroke-width': 2.2,
      'stroke-linecap': 'round', 'stroke-linejoin': 'round'
    }));
  }

  // 7-day moving average primary curve
  if (state.showMa7 && visible.length >= 2) {
    svg.append(svgEl('path', {
      d: polylinePath(p => kgToUnit(p.ma7, u)),
      fill: 'none', stroke: '#345747', 'stroke-width': 3,
      'stroke-linecap': 'round', 'stroke-linejoin': 'round'
    }));
  }

  // Raw daily dots
  for (const p of visible) {
    const cx = xOf(p.dayIndex);
    const cy = yOf(kgToUnit(p.weightKg, u));
    const isSel = selectedDate === p.date;
    svg.append(svgEl('circle', {
      cx: cx.toFixed(1), cy: cy.toFixed(1),
      r: isSel ? 5 : (visible.length > 60 ? 2.5 : 3.3),
      fill: isSel ? '#b3743b' : '#7b9687',
      stroke: isSel ? '#fffef9' : 'none',
      'stroke-width': isSel ? 1.8 : 0
    }));
  }

  // Active point indicator on 7-day curve
  const activePoint = visible.find(p => p.date === selectedDate) || visible[visible.length - 1];
  if (activePoint) {
    const ax = xOf(activePoint.dayIndex);
    if (selectedDate) {
      svg.append(svgEl('line', {
        x1: ax.toFixed(1), y1: pad.top,
        x2: ax.toFixed(1), y2: pad.top + plotH,
        stroke: '#345747', 'stroke-width': 1, opacity: '0.3', 'stroke-dasharray': '3 3'
      }));
    }
    if (state.showMa7) {
      svg.append(svgEl('circle', {
        cx: ax.toFixed(1), cy: yOf(kgToUnit(activePoint.ma7, u)).toFixed(1),
        r: 4.5, fill: '#345747', stroke: '#fffef9', 'stroke-width': 2
      }));
    }
    renderInspector(selectedDate ? activePoint : null);
  }

  if (visible.length === 1) {
    const note = svgEl('text', {
      x: W / 2, y: pad.top + 14,
      'text-anchor': 'middle', fill: '#59675d', 'font-size': 11.5
    });
    note.textContent = tr('chartOneHint');
    svg.append(note);
  }

  // Interactive hit layer for smooth hover/tap inspection
  const pickPoint = clientX => {
    const rect = svg.getBoundingClientRect();
    if (!rect.width) return;
    const svgX = ((clientX - rect.left) / rect.width) * W;
    let best = visible[0];
    let bestDist = Infinity;
    for (const p of visible) {
      const dist = Math.abs(xOf(p.dayIndex) - svgX);
      if (dist < bestDist) {
        bestDist = dist;
        best = p;
      }
    }
    if (selectedDate !== best.date) {
      selectedDate = best.date;
      renderChart(series);
    } else {
      renderInspector(best);
    }
  };

  svg.onpointerdown = ev => pickPoint(ev.clientX);
  svg.onpointermove = ev => {
    if (ev.pointerType === 'mouse' || ev.buttons > 0) pickPoint(ev.clientX);
  };
}

function makeIconSvg(kind) {
  const s = svgEl('svg', { viewBox: '0 0 20 20', width: 16, height: 16, 'aria-hidden': 'true' });
  const d = kind === 'edit'
    ? 'M4 13.5 13 4.5l2.5 2.5L6.5 16H4v-2.5Z'
    : 'M5 6h10m-8.5 0V4.5h5V6m-4.5 3v6m4-6v6M6 6l.8 10h6.4L14 6';
  s.append(svgEl('path', {
    d, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.7,
    'stroke-linecap': 'round', 'stroke-linejoin': 'round'
  }));
  return s;
}

function renderEntriesTable(series) {
  const tbody = el('entriesBody');
  const empty = el('entriesEmpty');
  const toggleBtn = el('toggleEntriesBtn');
  const badge = el('entryCountBadge');
  badge.textContent = String(series.length);
  tbody.replaceChildren();

  if (!series.length) {
    empty.hidden = false;
    el('entriesTable').hidden = true;
    toggleBtn.hidden = true;
    return;
  }
  empty.hidden = true;
  el('entriesTable').hidden = false;

  const u = state.unit;
  const reversed = [...series].reverse();
  const limit = showAllEntries ? reversed.length : Math.min(10, reversed.length);
  for (let i = 0; i < limit; i++) {
    const p = reversed[i];
    const row = document.createElement('tr');

    const cDate = document.createElement('td');
    cDate.className = 'col-date';
    cDate.dir = 'ltr';
    cDate.textContent = p.date;

    const cWeight = document.createElement('td');
    cWeight.className = 'num';
    cWeight.dir = 'ltr';
    cWeight.textContent = `${formatWeight(p.weightKg, u, 1)} `;
    const uTag = document.createElement('span');
    uTag.className = 'table-unit';
    uTag.textContent = u;
    cWeight.append(uTag);

    const cTrend = document.createElement('td');
    cTrend.className = 'num';
    cTrend.dir = 'ltr';
    cTrend.textContent = `${formatWeight(p.ma7, u, 1)}`;

    const cShift = document.createElement('td');
    cShift.className = 'num';
    const pill = document.createElement('span');
    pill.className = 'shift-pill';
    pill.dir = 'ltr';
    pill.textContent = formatDelta(p.diffFromMa7, u, 1);
    cShift.append(pill);

    const cNote = document.createElement('td');
    cNote.className = 'col-note';
    cNote.textContent = localizedNote(p.note) || '—';

    const cAct = document.createElement('td');
    const actWrap = document.createElement('div');
    actWrap.className = 'row-actions';

    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'row-btn';
    editBtn.setAttribute('aria-label', `${tr('editEntry')} ${p.date}`);
    editBtn.append(makeIconSvg('edit'));
    editBtn.onclick = () => startEditEntry(p);

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'row-btn danger';
    delBtn.setAttribute('aria-label', `${tr('deleteEntry')} ${p.date}`);
    delBtn.append(makeIconSvg('delete'));
    delBtn.onclick = () => deleteEntry(p.date);

    actWrap.append(editBtn, delBtn);
    cAct.append(actWrap);

    row.append(cDate, cWeight, cTrend, cShift, cNote, cAct);
    tbody.append(row);
  }

  if (reversed.length > 10) {
    toggleBtn.hidden = false;
    toggleBtn.textContent = showAllEntries
      ? tr('showRecentEntries')
      : `${tr('showAllEntries')} (${reversed.length})`;
  } else {
    toggleBtn.hidden = true;
  }
}

function renderAll() {
  syncUnitControls();
  renderControls();
  const series = computeSeries(state.entries, state.smoothing);
  renderSummary(series);
  renderChart(series);
  renderEntriesTable(series);
}

function startEditEntry(entry) {
  editingDate = entry.date;
  el('entryDate').value = entry.date;
  el('entryWeight').value = formatWeight(entry.weightKg, state.unit, 1);
  el('entryNote').value = localizedNote(entry.note);
  renderControls();
  el('entryWeight').focus();
  el('logForm').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function cancelEdit() {
  editingDate = null;
  el('entryDate').value = todayISO();
  el('entryWeight').value = '';
  el('entryNote').value = '';
  renderControls();
}

function deleteEntry(date) {
  rememberUndo('toastDeleted');
  state.entries = state.entries.filter(e => e.date !== date);
  if (editingDate === date) cancelEdit();
  if (selectedDate === date) selectedDate = null;
  if (!state.entries.length) state.isSample = false;
  persistState(date);
  renderAll();
  showToast(tr('toastDeleted'));
}

function triggerDownload(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.setAttribute('href', url);
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Event bindings
language.onchange = () => {
  choice = matchLanguage(language.value);
  try {
    if (choice) localStorage.setItem(LANG_KEY, choice);
    else localStorage.removeItem(LANG_KEY);
  } catch {}
  if (location.protocol !== 'file:') {
    const url = new URL(location.href);
    url.searchParams.delete('lang');
    history.replaceState(null, '', url);
  }
  translate();
};

window.addEventListener('languagechange', () => { if (!choice) translate(); });

el('help').onclick = () => helpDialog.showModal();

el('clearSampleBtn').onclick = () => {
  rememberUndo('toastSampleCleared');
  state = { ...defaultEmptyState(), unit: state.unit, smoothing: state.smoothing, rangeDays: state.rangeDays };
  selectedDate = null;
  editingDate = null;
  persistState();
  renderAll();
  showToast(tr('toastSampleCleared'));
};

el('reloadSampleBtn').onclick = () => {
  rememberUndo('toastSampleLoaded');
  const u = state.unit;
  const sm = state.smoothing;
  state = createSampleData();
  state.unit = u;
  state.smoothing = sm;
  selectedDate = null;
  cancelEdit();
  persistState();
  renderAll();
  showToast(tr('toastSampleLoaded'));
};

el('undoBtn').onclick = () => {
  if (!undoSnapshot || writing || blocked) return;
  state = cloneState(undoSnapshot);
  undoSnapshot = null;
  undoLabelKey = '';
  selectedDate = null;
  persistState();
  renderAll();
  showToast(tr('toastUndone'));
};

for (const id of ['range14', 'range30', 'range90', 'rangeAll']) {
  const btn = el(id);
  btn.onclick = () => {
    state.rangeDays = Number(btn.dataset.range);
    persistState();
    renderAll();
  };
}

el('toggleRaw').onclick = () => {
  state.showRawLine = !state.showRawLine;
  persistState();
  renderAll();
};
el('toggleMa7').onclick = () => {
  state.showMa7 = !state.showMa7;
  persistState();
  renderAll();
};
el('toggleMa14').onclick = () => {
  state.showMa14 = !state.showMa14;
  persistState();
  renderAll();
};

function stepWeight(delta) {
  const input = el('entryWeight');
  const fallback = state.entries.length
    ? kgToUnit(state.entries[state.entries.length - 1].weightKg, state.unit)
    : (state.unit === 'lb' ? 154 : 70);
  const current = parseFloat(input.value);
  const base = Number.isFinite(current) ? current : fallback;
  const minDisp = state.unit === 'lb' ? 33 : 15;
  const maxDisp = state.unit === 'lb' ? 992 : 450;
  input.value = Math.max(minDisp, Math.min(maxDisp, roundTo(base + delta, 1))).toFixed(1);
}

el('stepMinus').onclick = () => stepWeight(-0.1);
el('stepPlus').onclick = () => stepWeight(0.1);

el('logForm').onsubmit = async ev => {
  ev.preventDefault();
  if (writing || blocked) return showToast(tr('writeConflict'));
  const dateStr = el('entryDate').value.trim();
  if (!parseISODate(dateStr)) {
    showToast(tr('toastInvalidDate'));
    return;
  }
  const rawVal = parseFloat(el('entryWeight').value);
  const weightKg = Number.isFinite(rawVal) ? unitToKg(rawVal, state.unit) : NaN;
  if (!Number.isFinite(weightKg) || weightKg < MIN_WEIGHT_KG || weightKg > MAX_WEIGHT_KG) {
    showToast(tr('toastInvalidWeight'));
    return;
  }
  const note = sanitizeNote(el('entryNote').value);
  undoSnapshot = null;
  const existsSameDate = state.entries.some(e => e.date === dateStr);
  if (existsSameDate || (editingDate && editingDate !== dateStr)) {
    rememberUndo('toastUpdated');
  }

  let nextEntries = state.entries.filter(e => e.date !== dateStr && (!editingDate || e.date !== editingDate));
  nextEntries.push({ date: dateStr, weightKg: roundTo(weightKg, 3), note });
  state.entries = sortAndDedupeEntries(nextEntries);
  state.isSample = false;
  selectedDate = dateStr;

  const wasEdit = Boolean(editingDate || existsSameDate);
  if (!await persistState(editingDate && editingDate !== dateStr ? null : dateStr)) return;
  cancelEdit();
  renderAll();
  showToast(wasEdit ? tr('toastUpdated') : tr('toastSaved'));
};

el('cancelEditBtn').onclick = cancelEdit;

el('unitSelect').onchange = () => {
  const next = el('unitSelect').value === 'lb' ? 'lb' : 'kg';
  if (next === state.unit) return;
  const typed = parseFloat(el('entryWeight').value);
  if (Number.isFinite(typed)) {
    const kg = unitToKg(typed, state.unit);
    el('entryWeight').value = kgToUnit(kg, next).toFixed(1);
  }
  state.unit = next;
  persistState();
  renderAll();
};

el('smoothingSelect').onchange = () => {
  state.smoothing = el('smoothingSelect').value === 'sma' ? 'sma' : 'ema';
  persistState();
  renderAll();
};

el('goalForm').onsubmit = ev => {
  ev.preventDefault();
  const gRaw = el('goalInput').value.trim();
  const sRaw = el('startInput').value.trim();
  if (gRaw !== '') {
    const gKg = unitToKg(parseFloat(gRaw), state.unit);
    if (!Number.isFinite(gKg) || gKg < MIN_WEIGHT_KG || gKg > MAX_WEIGHT_KG) {
      showToast(tr('toastInvalidWeight'));
      return;
    }
    state.goalKg = roundTo(gKg, 3);
  } else {
    state.goalKg = null;
  }
  if (sRaw !== '') {
    const sKg = unitToKg(parseFloat(sRaw), state.unit);
    if (!Number.isFinite(sKg) || sKg < MIN_WEIGHT_KG || sKg > MAX_WEIGHT_KG) {
      showToast(tr('toastInvalidWeight'));
      return;
    }
    state.startKg = roundTo(sKg, 3);
  } else {
    state.startKg = null;
  }
  persistState();
  renderAll();
  showToast(tr('toastGoalSaved'));
};

el('clearGoalBtn').onclick = () => {
  state.goalKg = null;
  state.startKg = null;
  persistState();
  renderAll();
  showToast(tr('toastGoalCleared'));
};

el('toggleEntriesBtn').onclick = () => {
  showAllEntries = !showAllEntries;
  const series = computeSeries(state.entries, state.smoothing);
  renderEntriesTable(series);
};

el('exportJsonBtn').onclick = () => {
  const filename = `weight-trend-backup-${todayISO()}.json`;
  triggerDownload(filename, exportBackupJSON(state), 'application/json;charset=utf-8');
  showToast(tr('toastExportedJson'));
};

el('exportCsvBtn').onclick = () => {
  const series = computeSeries(state.entries, state.smoothing);
  const filename = `weight-trend-${todayISO()}.csv`;
  triggerDownload(filename, exportCSV(series, state.unit), 'text/csv;charset=utf-8');
  showToast(tr('toastExportedCsv'));
};

el('importJsonBtn').onclick = () => {
  el('importFile').value = '';
  el('importFile').click();
};

el('importFile').onchange = ev => {
  const file = ev.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      pendingImport = parseBackupJSON(String(reader.result || ''));
      const parts = [`${tr('importSummaryPrefix')} ${pendingImport.entries.length}`];
      if (pendingImport.dropped > 0) {
        parts.push(`${tr('importDroppedPrefix')} ${pendingImport.dropped}`);
      }
      el('importSummary').textContent = parts.join(' · ');
      el('importMergeRadio').checked = true;
      importDialog.showModal();
    } catch {
      pendingImport = null;
      showToast(tr('toastImportFailed'), 2600);
    }
  };
  reader.onerror = () => showToast(tr('toastImportFailed'), 2600);
  reader.readAsText(file);
};

el('confirmImportBtn').onclick = () => {
  if (!pendingImport) {
    importDialog.close();
    return;
  }
  const replace = el('importReplaceRadio').checked;
  rememberUndo('toastImported');
  if (replace) {
    state.entries = pendingImport.entries;
  } else {
    state.entries = sortAndDedupeEntries([...state.entries, ...pendingImport.entries]);
  }
  if (pendingImport.unit) state.unit = pendingImport.unit;
  if (pendingImport.smoothing) state.smoothing = pendingImport.smoothing;
  if (pendingImport.goalKg !== null) state.goalKg = pendingImport.goalKg;
  if (pendingImport.startKg !== null) state.startKg = pendingImport.startKg;
  state.isSample = false;
  const count = pendingImport.entries.length;
  pendingImport = null;
  importDialog.close();
  persistState();
  renderAll();
  showToast(`${tr('toastImported')} ${count}`);
};

el('cancelImportBtn').onclick = () => {
  pendingImport = null;
  importDialog.close();
};

el('wipeAllBtn').onclick = () => wipeDialog.showModal();
el('cancelWipeBtn').onclick = () => wipeDialog.close();
el('confirmWipeBtn').onclick = () => {
  rememberUndo('toastWiped');
  state = { ...defaultEmptyState(), unit: state.unit, smoothing: state.smoothing, rangeDays: state.rangeDays };
  selectedDate = null;
  cancelEdit();
  wipeDialog.close();
  persistState();
  renderAll();
  showToast(tr('toastWiped'));
};

el('entryDate').value = todayISO();
translate();
