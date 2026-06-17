// Aktuell gewähltes Datum (für Tag-basierte Ansichten: Essen, Schlaf, Zyklus).
// Ermöglicht Vorausplanung (zukünftige Tage) und nachträgliches Anpassen.
import { todayKey } from './db.js';

let selected = null;

export function getSelectedDate() {
  if (!selected) selected = todayKey();
  return selected;
}

export function setSelectedDate(key) { selected = key; }

export function shiftDate(days) {
  const d = new Date(getSelectedDate() + 'T12:00:00');
  d.setDate(d.getDate() + days);
  selected = todayKey(d);
  return selected;
}

export function resetToToday() { selected = todayKey(); return selected; }

export function isToday() { return getSelectedDate() === todayKey(); }
export function isFuture() { return getSelectedDate() > todayKey(); }

export function relativeLabel() {
  const sel = getSelectedDate();
  const t = todayKey();
  if (sel === t) return 'Heute';
  const yesterday = todayKey(new Date(Date.now() - 86400000));
  const tomorrow = todayKey(new Date(Date.now() + 86400000));
  if (sel === yesterday) return 'Gestern';
  if (sel === tomorrow) return 'Morgen';
  return null;
}

export function prettyDate(key = getSelectedDate()) {
  return new Date(key + 'T12:00:00').toLocaleDateString('de-CH', {
    weekday: 'short', day: 'numeric', month: 'short'
  });
}
