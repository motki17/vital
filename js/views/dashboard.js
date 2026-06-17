// Ansicht "Trends": Routinen, datenbasierte Empfehlungen, 7-Tage-Verlauf.
import { getState, todayKey, toggleHabitToday, setHabitsEnabled } from '../db.js';
import { computeTotals, round } from '../nutrition.js';
import { targetsFor } from '../reference.js';
import { DEFAULT_HABITS, enabledHabits, enabledHabitIds, habitProgress, isHabitDoneToday, analyzeHints, habitStreak, weekKeys } from '../routines.js';
import { setWissenFilter } from './wissen.js';

function lastDays(n) {
  const keys = [], now = new Date();
  for (let i = n - 1; i >= 0; i--) keys.push(todayKey(new Date(now.getTime() - i * 86400000)));
  return keys;
}

function chart(values, target, unit) {
  const max = Math.max(...values, target || 0, 1);
  return `<div class="minichart">${values.map((v) => {
    const h = Math.round((v / max) * 70) + 2;
    const col = target && v > target * 1.15 ? 'var(--warn)' : target && v < target * 0.6 && v > 0 ? 'var(--primary-soft)' : 'var(--primary)';
    return `<div title="${round(v)} ${unit}" style="height:${h}px;background:${col};opacity:${v ? 1 : 0.3}"></div>`;
  }).join('')}</div>`;
}

function renderRoutines() {
  const habits = enabledHabits();
  if (!habits.length) return '<div class="card"><h2>Routinen</h2><p class="muted">Keine Routinen aktiv – unten anpassen.</p>' + configBlock() + '</div>';
  const rows = habits.map((h) => {
    const { count, target } = habitProgress(h);
    const done = count >= target;
    const pct = Math.min(100, Math.round((count / target) * 100));
    const streak = habitStreak(h);
    const streakBadge = streak >= 2 ? `<span class="streak">Serie ${streak}</span>` : '';
    return `<div class="routine">
      <div class="rtop"><span>${h.title}${streakBadge}</span><span class="rcount ${done ? 'done' : ''}">${count}/${target}</span></div>
      <div class="bar"><span class="${done ? 'ok' : ''}" style="width:${pct}%"></span></div>
      ${h.manual ? `<button class="btn small ${isHabitDoneToday(h.id) ? 'secondary' : ''}" data-habit="${h.id}">${isHabitDoneToday(h.id) ? '✓ Heute erledigt' : 'Heute erledigt'}</button>` : ''}
    </div>`;
  }).join('');
  return `<div class="card"><h2>Routinen diese Woche</h2>${rows}${configBlock()}</div>`;
}

function configBlock() {
  const ids = enabledHabitIds();
  return `<details style="margin-top:12px;"><summary class="btn secondary small">Routinen anpassen</summary>
    <div id="habit-config" style="margin-top:10px;">
      ${DEFAULT_HABITS.map((h) => `<label style="display:flex;align-items:center;gap:8px;margin:8px 0;">
        <input type="checkbox" data-h="${h.id}" ${ids.includes(h.id) ? 'checked' : ''} style="width:auto" /> ${h.title}
      </label>`).join('')}
    </div></details>`;
}

function renderHints() {
  const hints = analyzeHints();
  if (!hints.length) return '';
  return `<div class="card"><h2>Empfehlungen für dich</h2>${hints.map((h) =>
    `<div class="hint" data-topic="${h.topic}"><span>${h.text}</span><span class="hint-go">Wissen ›</span></div>`).join('')}</div>`;
}

function renderReport() {
  const s = getState();
  const keys = weekKeys();
  const tg = targetsFor(s.profile);
  const totals = keys.map((k) => computeTotals(s.days[k]?.meals || []));
  const logged = totals.filter((t) => t.kcal > 0);
  if (!logged.length) return '';
  const avgKcal = Math.round(logged.reduce((a, t) => a + t.kcal, 0) / logged.length);
  const proteinDays = totals.filter((t) => t.protein >= tg.protein * 0.9).length;
  const set = new Set();
  keys.forEach((k) => (s.days[k]?.meals || []).forEach((m) => set.add(m.foodId || ('r' + m.recipeId))));
  const sportMin = keys.reduce((a, k) => a + (s.days[k]?.exercise || []).reduce((b, e) => b + (e.min || 0), 0), 0);
  const sleepVals = keys.map((k) => s.days[k]?.sleep?.durationMin).filter(Boolean);
  const avgSleep = sleepVals.length ? (sleepVals.reduce((a, b) => a + b, 0) / sleepVals.length / 60).toFixed(1) : null;
  return `<div class="card"><h2>Wochenbericht</h2>
    <div class="kv"><span class="name">Ø Energie (erfasste Tage)</span><span>${avgKcal} kcal</span></div>
    <div class="kv"><span class="name">Protein-Ziel erreicht</span><span>${proteinDays}/7 Tage</span></div>
    <div class="kv"><span class="name">Verschiedene Lebensmittel</span><span>${set.size}</span></div>
    <div class="kv"><span class="name">Sport gesamt</span><span>${sportMin} min</span></div>
    ${avgSleep ? `<div class="kv"><span class="name">Ø Schlaf</span><span>${avgSleep} h</span></div>` : ''}
  </div>`;
}

export function renderDashboard(root, ctx) {
  const state = getState();
  const keys = lastDays(7);
  const tg = targetsFor(state.profile);
  const kcal = [], protein = [], fiber = [], sleepH = [], sport = [];
  for (const k of keys) {
    const day = state.days[k] || { meals: [], sleep: {}, exercise: [] };
    const t = computeTotals(day.meals);
    kcal.push(t.kcal); protein.push(t.protein); fiber.push(t.fiber);
    sleepH.push(day.sleep?.durationMin ? day.sleep.durationMin / 60 : 0);
    sport.push((day.exercise || []).reduce((a, e) => a + (e.min || 0), 0));
  }
  const labels = keys.map((k) => new Date(k + 'T12:00:00').toLocaleDateString('de-CH', { weekday: 'narrow' }));
  const avg = (a) => { const v = a.filter((x) => x > 0); return v.length ? round(v.reduce((x, y) => x + y, 0) / v.length, 1) : 0; };
  const block = (title, arr, unit, target) => `<div class="card">
    <h2>${title} <span class="muted" style="font-weight:400">Ø ${avg(arr)} ${unit}</span></h2>
    ${chart(arr, target, unit)}
  </div>`;

  root.innerHTML = `
    ${renderReport()}
    ${renderRoutines()}
    ${renderHints()}
    <p class="muted center">Letzte 7 Tage · ${labels.join('  ')}</p>
    ${block('Energie', kcal, 'kcal', tg.kcal)}
    ${block('Protein', protein, 'g', tg.protein)}
    ${block('Ballaststoffe', fiber, 'g', tg.fiber)}
    ${block('Schlaf', sleepH, 'h', 8)}
    ${block('Sport', sport, 'min', 30)}
  `;

  root.querySelectorAll('[data-habit]').forEach((b) => b.addEventListener('click', () => { toggleHabitToday(b.dataset.habit); ctx.rerender(); }));
  root.querySelectorAll('.hint').forEach((h) => h.addEventListener('click', () => { setWissenFilter(h.dataset.topic); ctx.navigate('wissen'); }));
  const cfg = root.querySelector('#habit-config');
  cfg?.querySelectorAll('[data-h]').forEach((c) => c.addEventListener('change', () => {
    const ids = [...cfg.querySelectorAll('[data-h]:checked')].map((x) => x.dataset.h);
    setHabitsEnabled(ids); ctx.rerender();
  }));
}
