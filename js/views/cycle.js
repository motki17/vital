// Ansicht "Zyklus": Kalender, Vorhersage, Eisprung/fruchtbare Tage, Befindens-Hinweise.
import { getCycle, getState, setCycleLog, startPeriod, endPeriod, removePeriod, todayKey } from '../db.js';
import { computeTotals } from '../nutrition.js';

const SYMPTOMS = ['Krämpfe','Kopfschmerz','Heißhunger','Müdigkeit','Reizbarkeit','Blähungen','Brustspannen','Akne','Rückenschmerz','Stimmungstief'];
const FLOWS = [['leicht','Leicht'],['mittel','Mittel'],['stark','Stark']];
const DOW = ['Mo','Di','Mi','Do','Fr','Sa','So'];

let calMonth = null;       // 'YYYY-MM'
let selectedLog = null;    // 'YYYY-MM-DD'

const dkey = (d) => todayKey(d);
const fromKey = (k) => new Date(k + 'T12:00:00');
const addDays = (k, n) => { const d = fromKey(k); d.setDate(d.getDate() + n); return dkey(d); };
const diffDays = (a, b) => Math.round((fromKey(b) - fromKey(a)) / 86400000);

function stats(cycle) {
  const starts = cycle.periods.map((p) => p.start).sort();
  let avgCycle = 28, avgPeriod = 5;
  if (starts.length >= 2) {
    const diffs = [];
    for (let i = 1; i < starts.length; i++) diffs.push(diffDays(starts[i-1], starts[i]));
    avgCycle = Math.min(40, Math.max(21, Math.round(diffs.reduce((a,b)=>a+b,0)/diffs.length)));
  }
  const lens = cycle.periods.filter((p) => p.end).map((p) => diffDays(p.start, p.end) + 1);
  if (lens.length) avgPeriod = Math.max(2, Math.round(lens.reduce((a,b)=>a+b,0)/lens.length));
  return { starts, avgCycle, avgPeriod, lastStart: starts[starts.length-1] || null, count: starts.length };
}

// Alle Zyklus-Startpunkte inkl. Projektion in die Zukunft
function allStarts(cycle, st) {
  if (!st.lastStart) return [];
  const arr = st.starts.map((s) => ({ date: s, real: true }));
  for (let i = 1; i <= 14; i++) arr.push({ date: addDays(st.lastStart, st.avgCycle * i), real: false });
  return arr;
}

function infoFor(date, starts, st) {
  let idx = -1;
  for (let i = 0; i < starts.length; i++) { if (starts[i].date <= date) idx = i; else break; }
  if (idx < 0) return null;
  const start = starts[idx];
  const next = starts[idx+1] ? starts[idx+1].date : addDays(start.date, st.avgCycle);
  const cycleDay = diffDays(start.date, date) + 1;
  const ovulation = addDays(next, -14);
  return { start, next, cycleDay, ovulation, fertileStart: addDays(ovulation,-5), fertileEnd: addDays(ovulation,1) };
}

function loggedPeriodDays(cycle, st) {
  const set = new Set();
  const today = todayKey();
  for (const p of cycle.periods) {
    const end = p.end || addDays(p.start, st.avgPeriod - 1);
    let d = p.start;
    while (d <= end && d <= (p.end || today)) { set.add(d); d = addDays(d, 1); }
  }
  return set;
}

function phaseOf(date, info, st, isLoggedPeriod) {
  if (!info) return null;
  if (date === info.ovulation) return 'ovulation';
  if (date >= info.fertileStart && date <= info.fertileEnd) return 'fertile';
  if (isLoggedPeriod || info.cycleDay <= st.avgPeriod) return 'period';
  return null;
}

// Phase eines Datums (für Ernährungs-Auswertung): period|follikel|fertile|ovulation|luteal|null
export function phaseForDate(dateKey) {
  const cycle = getCycle();
  const st = stats(cycle);
  if (!st.lastStart) return null;
  const starts = allStarts(cycle, st);
  const info = infoFor(dateKey, starts, st);
  if (!info) return null;
  const isLogged = loggedPeriodDays(cycle, st).has(dateKey);
  let p = phaseOf(dateKey, info, st, isLogged);
  if (!p) p = dateKey > info.ovulation ? 'luteal' : 'follikel';
  return p;
}

const PHASE_NAMES = { period: 'Menstruation', follikel: 'Follikelphase', fertile: 'Fruchtbar', ovulation: 'Eisprung', luteal: 'Lutealphase' };

function renderPattern() {
  const s = getState();
  const agg = {};
  for (let i = 0; i < 90; i++) {
    const k = todayKey(new Date(Date.now() - i * 86400000));
    const ph = phaseForDate(k);
    if (!ph) continue;
    const meals = s.days[k]?.meals || [];
    const log = s.cycle.logs[k] || {};
    if (!meals.length && !(log.symptoms || []).length) continue;
    agg[ph] = agg[ph] || { kcalSum: 0, sugarSum: 0, n: 0, cravings: 0 };
    if (meals.length) { const t = computeTotals(meals); agg[ph].kcalSum += t.kcal; agg[ph].sugarSum += t.sugar; agg[ph].n++; }
    if ((log.symptoms || []).includes('Heißhunger')) agg[ph].cravings++;
  }
  const rows = Object.keys(PHASE_NAMES).filter((p) => agg[p] && agg[p].n > 0).map((p) => {
    const a = agg[p];
    return `<div class="kv"><span class="name">${PHASE_NAMES[p]}</span><span>Ø ${Math.round(a.kcalSum / a.n)} kcal · Zucker ${Math.round(a.sugarSum / a.n)} g${a.cravings ? ` · Heißhunger ${a.cravings}×` : ''}</span></div>`;
  });
  if (rows.length < 2) {
    return `<div class="card"><h2>Ernährung nach Zyklusphase</h2><p class="muted">Sobald du über mehrere Wochen Essen + Periode einträgst, erscheinen hier Muster (z. B. mehr Kalorien oder Heißhunger in der Lutealphase).</p></div>`;
  }
  return `<div class="card"><h2>Ernährung nach Zyklusphase</h2>${rows.join('')}<p class="muted" style="margin-top:8px;">Durchschnitt der erfassten Tage je Phase (letzte 90 Tage).</p></div>`;
}

export function renderCycle(root, ctx) {
  const cycle = getCycle();
  const st = stats(cycle);
  const starts = allStarts(cycle, st);
  const today = todayKey();
  if (!calMonth) calMonth = today.slice(0, 7);
  if (!selectedLog) selectedLog = today;
  const loggedSet = loggedPeriodDays(cycle, st);

  const todayInfo = infoFor(today, starts, st);
  const nextPeriod = starts.find((s) => s.date > today);
  const phaseInfo = todayInfo ? feelInfo(phaseNameFor(today, todayInfo, st, loggedSet.has(today)), todayInfo, st) : null;

  root.innerHTML = `
    <div class="card center">
      <div class="big-num">${todayInfo ? 'Tag ' + todayInfo.cycleDay : '–'}</div>
      <div class="muted">${phaseInfo ? phaseInfo.name : 'Noch keine Periode erfasst'}</div>
      ${nextPeriod ? `<div class="muted" style="margin-top:6px;">Nächste Periode ca. <strong>${pretty(nextPeriod.date)}</strong>${st.count>=2 ? ` · Ø ${st.avgCycle} Tage` : ' · Schätzung, wird genauer mit mehr Daten'}</div>` : ''}
      ${todayInfo ? `<div class="muted">Eisprung ca. ${pretty(todayInfo.ovulation)} · fruchtbar ${pretty(todayInfo.fertileStart)}–${pretty(todayInfo.fertileEnd)}</div>` : ''}
      ${phaseInfo ? `<div class="note" style="text-align:left;"><strong>Heute:</strong> ${phaseInfo.feel}</div>` : '<div class="note">Trage unten deine Periode ein – nach 2–3 Zyklen werden Vorhersagen genauer.</div>'}
    </div>

    <div class="card">
      <div class="cal-head">
        <button class="btn small secondary" id="m-prev">‹</button>
        <strong>${monthLabel(calMonth)}</strong>
        <button class="btn small secondary" id="m-next">›</button>
      </div>
      <div class="cal-grid">${DOW.map((d) => `<div class="cal-dow">${d}</div>`).join('')}</div>
      <div class="cal-grid" id="cal"></div>
      <div class="legend">
        <span><i style="background:var(--primary)"></i>Periode</span>
        <span><i style="background:repeating-linear-gradient(45deg,var(--primary-tint),var(--primary-tint) 3px,#fff 3px,#fff 6px);border:1px dashed var(--primary-soft)"></i>vorhergesagt</span>
        <span><i style="box-shadow:inset 0 0 0 2px var(--ok)"></i>fruchtbar</span>
        <span><i style="box-shadow:inset 0 0 0 2px var(--ok)"></i>+ Punkt = Eisprung</span>
      </div>
    </div>

    <div class="card" id="logcard"></div>
    ${renderPattern()}
  `;

  renderCalendar(root.querySelector('#cal'), starts, st, loggedSet, today);
  renderLog(root, cycle, st);

  root.querySelector('#m-prev').onclick = () => { calMonth = shiftMonth(calMonth, -1); renderCycle(root, ctx); };
  root.querySelector('#m-next').onclick = () => { calMonth = shiftMonth(calMonth, 1); renderCycle(root, ctx); };
}

function renderCalendar(el, starts, st, loggedSet, today) {
  const [y, m] = calMonth.split('-').map(Number);
  const first = new Date(y, m - 1, 1);
  const startDow = (first.getDay() + 6) % 7; // Montag=0
  const daysInMonth = new Date(y, m, 0).getDate();
  let html = '';
  for (let i = 0; i < startDow; i++) html += '<div class="cal-cell empty"></div>';
  for (let d = 1; d <= daysInMonth; d++) {
    const key = `${calMonth}-${String(d).padStart(2,'0')}`;
    const info = infoFor(key, starts, st);
    const isLogged = loggedSet.has(key);
    const phase = phaseNameFor(key, info, st, isLogged);
    const cls = ['cal-cell'];
    if (isLogged) cls.push('period');
    else if (phase === 'period') cls.push('predicted');
    if (phase === 'fertile' || phase === 'ovulation') cls.push('fertile');
    if (key === today) cls.push('today');
    if (key === selectedLog) cls.push('sel');
    const dot = phase === 'ovulation' ? '<span class="dot"></span>' : '';
    html += `<div class="${cls.join(' ')}" data-d="${key}">${d}${dot}</div>`;
  }
  el.innerHTML = html;
  el.querySelectorAll('[data-d]').forEach((c) => c.addEventListener('click', () => {
    selectedLog = c.dataset.d;
    el.querySelectorAll('.cal-cell').forEach((x) => x.classList.remove('sel'));
    c.classList.add('sel');
    renderLog(el.closest('#view') || document, getCycle(), st);
  }));
}

function phaseNameFor(date, info, st, isLogged) {
  return phaseOf(date, info, st, isLogged);
}

function renderLog(root, cycle, st) {
  const card = root.querySelector('#logcard');
  if (!card) return;
  const key = selectedLog;
  const log = cycle.logs[key] || {};
  const openPeriod = [...cycle.periods].reverse().find((p) => !p.end);
  const isStart = cycle.periods.some((p) => p.start === key);
  card.innerHTML = `
    <h2>Eintrag: ${pretty(key)}</h2>
    <div class="row">
      ${isStart
        ? `<button class="btn secondary small" id="rm-period">Periodenbeginn entfernen</button>`
        : `<button class="btn small" id="start-period">Periode begann an diesem Tag</button>`}
      ${openPeriod && !isStart ? `<button class="btn secondary small" id="end-period">Periode hier beenden</button>` : ''}
    </div>
    <label>Blutung</label>
    <div class="seg" id="flow">${FLOWS.map(([v,l]) => `<span class="pill ${log.flow===v?'on':''}" data-flow="${v}">${l}</span>`).join('')}</div>
    <label>Fruchtbarkeit / Eisprung</label>
    <div id="fert">
      <span class="pill ${log.fertility==='zervixschleim'?'on':''}" data-fert="zervixschleim">Zervixschleim</span>
      <span class="pill ${log.ovulationTest?'on':''}" data-ovtest="1">Ovulationstest +</span>
    </div>
    <label>Symptome</label>
    <div id="symptoms">${SYMPTOMS.map((s) => `<span class="pill ${(log.symptoms||[]).includes(s)?'on':''}" data-sym="${s}">${s}</span>`).join('')}</div>
    <label>Notizen</label>
    <textarea id="cycle-notes" rows="2">${log.notes || ''}</textarea>
    <button class="btn" id="save-cycle">Speichern</button>
  `;

  card.querySelector('#start-period')?.addEventListener('click', () => { startPeriod(key); renderCycle(getViewRoot(), {}); });
  card.querySelector('#end-period')?.addEventListener('click', () => { endPeriod(key); renderCycle(getViewRoot(), {}); });
  card.querySelector('#rm-period')?.addEventListener('click', () => { if (confirm('Periodenbeginn entfernen?')) { removePeriod(key); renderCycle(getViewRoot(), {}); } });

  let flow = log.flow || null;
  toggleSeg(card, '#flow', 'flow', (v) => (flow = flow === v ? null : v), true);
  let fertility = log.fertility || null, ovTest = !!log.ovulationTest;
  card.querySelector('[data-fert]')?.addEventListener('click', (e) => { fertility = fertility ? null : 'zervixschleim'; e.target.classList.toggle('on'); });
  card.querySelector('[data-ovtest]')?.addEventListener('click', (e) => { ovTest = !ovTest; e.target.classList.toggle('on'); });

  const sel = new Set(log.symptoms || []);
  card.querySelectorAll('#symptoms .pill').forEach((p) => p.addEventListener('click', () => {
    const s = p.dataset.sym; if (sel.has(s)) sel.delete(s); else sel.add(s); p.classList.toggle('on', sel.has(s));
  }));

  card.querySelector('#save-cycle').addEventListener('click', (e) => {
    setCycleLog(key, { flow, fertility, ovulationTest: ovTest, symptoms: [...sel], notes: card.querySelector('#cycle-notes').value });
    e.target.textContent = '✓ Gespeichert'; setTimeout(() => (e.target.textContent = 'Speichern'), 1200);
  });
}

function toggleSeg(root, sel, attr, cb, allowOff) {
  root.querySelectorAll(`${sel} .pill`).forEach((p) => p.addEventListener('click', () => {
    const v = p.dataset[attr];
    const wasOn = p.classList.contains('on');
    root.querySelectorAll(`${sel} .pill`).forEach((x) => x.classList.remove('on'));
    if (!(allowOff && wasOn)) p.classList.add('on');
    cb(v);
  }));
}

function feelInfo(phase, info, st) {
  const map = {
    period:    { name: 'Menstruation', feel: 'Energie evtl. niedriger. Eisenreiche Kost (Linsen, Spinat) mit Vitamin C, Wärme, sanfte Bewegung. Auf genug Schlaf achten.' },
    follikel:  { name: 'Follikelphase', feel: 'Energie & Stimmung steigen meist. Guter Zeitpunkt für Neues und intensiveren Sport. Eiweiß & frisches Gemüse.' },
    fertile:   { name: 'Fruchtbare Phase', feel: 'Oft Leistungs- und Stimmungshoch, mehr Libido. Antioxidantien, Protein, viel trinken.' },
    ovulation: { name: 'Eisprung (ca.)', feel: 'Energiehoch – evtl. Mittelschmerz. Magnesium & ausgewogene Kost.' },
    luteal:    { name: 'Lutealphase', feel: 'PMS möglich: Heißhunger, Müdigkeit, Reizbarkeit. Magnesium, komplexe Kohlenhydrate, weniger Salz/Zucker/Koffein, mehr Schlaf und Ruhe.' }
  };
  // genauere Phase ableiten
  let p = phase;
  if (!p) {
    const today = todayKey();
    if (today < info.fertileStart) p = 'follikel';
    else if (today > info.ovulation) p = 'luteal';
  }
  return map[p] || map.luteal;
}

function getViewRoot() { return document.getElementById('view'); }
const pretty = (k) => fromKey(k).toLocaleDateString('de-CH', { day: 'numeric', month: 'short' });
const monthLabel = (ym) => new Date(ym + '-01T12:00:00').toLocaleDateString('de-CH', { month: 'long', year: 'numeric' });
function shiftMonth(ym, n) { const [y,m] = ym.split('-').map(Number); const d = new Date(y, m-1+n, 1); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`; }
