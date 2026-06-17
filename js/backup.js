// Backup: Export/Import der kompletten Daten als JSON-Datei.
// Cloud-Backup = exportierte Datei in iCloud Drive / Dateien speichern.
import { getState, replaceState } from './db.js';

export function exportData() {
  const data = JSON.stringify(getState(), null, 2);
  const blob = new Blob([data], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const stamp = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `vital-backup-${stamp}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function importData(file, onDone) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(reader.result);
      if (!parsed || typeof parsed !== 'object') throw new Error('Ungültiges Format');
      replaceState(parsed);
      onDone(true);
    } catch (e) {
      onDone(false, e.message);
    }
  };
  reader.readAsText(file);
}
