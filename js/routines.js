// Routinen/Gewohnheiten (Schicht 2) + datenbasierte Empfehlungen (Schicht 3).
import { getState, todayKey } from './db.js';
import { computeTotals } from './nutrition.js';
import { targetsFor } from './reference.js';

// Gewohnheiten – teils automatisch aus deinen Daten gezählt, teils manuell abgehakt.
export const DEFAULT_HABITS = [
  { id: 'vielfalt',    title: 'Vielfalt: 30 verschiedene Lebensmittel / Woche', target: 30, auto: 'distinctFoods', wissen: 'mikrobiom' },
  { id: 'fiber',       title: 'Ballaststoff-Ziel erreichen (Tage)',             target: 7,  auto: 'fiberDays',     daily: true, wissen: 'mikrobiom' },
  { id: 'protein',     title: 'Protein-Ziel erreichen (Tage)',                  target: 7,  auto: 'proteinDays',   daily: true, wissen: 'muskel' },
  { id: 'sport',       title: '3× Sport / Woche',                               target: 3,  auto: 'sportDays',     wissen: null },
  { id: 'fermentiert', title: 'Täglich etwas Fermentiertes',                    target: 7,  manual: true,          daily: true, wissen: 'mikrobiom' },
  { id: 'fisch',       title: 'Fetter Fisch 2× / Woche',                        target: 2,  manual: true,          wissen: 'langlebigkeit' }
];

export function weekKeys() {
  const keys = []; const now = new Date();
  for (let i = 6; i >= 0; i--) keys.push(todayKey(new Date(now.getTime() - i * 86400000)));
  return keys;
}

export function enabledHabitIds() {
  const en = getState().habitsEnabled;
  return en && Array.isArray(en) ? en : DEFAULT_HABITS.map((h) => h.id);
}
export function enabledHabits() {
  const ids = enabledHabitIds();
  return DEFAULT_HABITS.filter((h) => ids.includes(h.id));
}

export function isHabitDoneToday(id) {
  return (getState().habitLog?.[id] || []).includes(todayKey());
}

export function habitProgress(habit) {
  const s = getState();
  const keys = weekKeys();
  if (habit.manual) {
    const log = s.habitLog?.[habit.id] || [];
    return { count: keys.filter((k) => log.includes(k)).length, target: habit.target };
  }
  if (habit.auto === 'distinctFoods') {
    const set = new Set();
    keys.forEach((k) => (s.days[k]?.meals || []).forEach((m) => set.add(m.foodId || ('r' + m.recipeId))));
    return { count: set.size, target: habit.target };
  }
  const tg = targetsFor(s.profile);
  const countDays = (test) => keys.filter((k) => test(computeTotals(s.days[k]?.meals || []), s.days[k] || {})).length;
  if (habit.auto === 'fiberDays')   return { count: countDays((t) => t.fiber >= tg.fiber * 0.9), target: habit.target };
  if (habit.auto === 'proteinDays') return { count: countDays((t) => t.protein >= tg.protein * 0.9), target: habit.target };
  if (habit.auto === 'sportDays')   return { count: countDays((t, d) => (d.exercise || []).length > 0), target: habit.target };
  return { count: 0, target: habit.target };
}

// Aktuelle Serie (aufeinanderfolgende Tage) für tägliche Routinen
export function habitStreak(habit) {
  if (!habit.daily) return null;
  const s = getState();
  const tg = targetsFor(s.profile);
  const done = (k) => {
    if (habit.manual) return (s.habitLog?.[habit.id] || []).includes(k);
    const t = computeTotals(s.days[k]?.meals || []);
    if (habit.auto === 'fiberDays') return t.fiber >= tg.fiber * 0.9;
    if (habit.auto === 'proteinDays') return t.protein >= tg.protein * 0.9;
    return false;
  };
  let streak = 0;
  for (let i = 0; i < 180; i++) {
    const k = todayKey(new Date(Date.now() - i * 86400000));
    if (done(k)) streak++;
    else if (i === 0) continue; // heute noch nicht erledigt = kein Abbruch
    else break;
  }
  return streak;
}

// Schicht 3: Empfehlungen aus den echten Werten der letzten 7 Tage
export function analyzeHints() {
  const s = getState();
  const keys = weekKeys();
  const tg = targetsFor(s.profile);
  const logged = keys.map((k) => computeTotals(s.days[k]?.meals || [])).filter((t) => t.kcal > 0);
  const hints = [];
  if (logged.length >= 2) {
    const avg = (sel) => logged.reduce((a, t) => a + sel(t), 0) / logged.length;
    if (avg((t) => t.fiber) < tg.fiber * 0.7)
      hints.push({ text: 'Deine Ballaststoffe liegen oft unter dem Ziel — gut fürs Mikrobiom wäre mehr.', topic: 'mikrobiom' });
    if (avg((t) => t.protein) < tg.protein * 0.8)
      hints.push({ text: 'Dein Protein liegt unter deinem Ziel — relevant für dein Fitnessziel.', topic: 'muskel' });
    if (avg((t) => t.omega3) < tg.omega3 * 0.6)
      hints.push({ text: 'Wenig Omega-3 — fetter Fisch 2×/Woche oder Leinsamen helfen.', topic: 'langlebigkeit' });
  }
  const set = new Set();
  keys.forEach((k) => (s.days[k]?.meals || []).forEach((m) => set.add(m.foodId || ('r' + m.recipeId))));
  if (set.size > 0 && set.size < 15)
    hints.push({ text: `Erst ${set.size} verschiedene Lebensmittel diese Woche — mehr Vielfalt stärkt die Darmflora.`, topic: 'mikrobiom' });
  return hints.slice(0, 3);
}
