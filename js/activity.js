// Schätzung des Kalorienverbrauchs durch Bewegung (MET-Methode).
// kcal/min = MET × 3.5 × kg / 200
import { getState } from './db.js';

// Grund-MET je Sportart (bei mittlerer Intensität)
const MET = {
  'Spazieren': 3.0, 'Joggen': 8.0, 'Radfahren': 7.0, 'Krafttraining': 5.0, 'Yoga': 3.0,
  'Schwimmen': 7.0, 'HIIT': 9.0, 'Tanzen': 5.0, 'Wandern': 5.5, 'Sonstiges': 4.0
};
const INTENSITY = { leicht: 0.75, mittel: 1.0, intensiv: 1.3 };

// MET-Schätzung für unbekannte/eigene Aktivitäten anhand der Intensität
const UNKNOWN_MET = { leicht: 3, mittel: 5, intensiv: 8 };

export function exerciseKcal(ex, weightKg) {
  const base = MET[ex.type];
  const met = base != null
    ? base * (INTENSITY[ex.intensity] || 1)
    : (UNKNOWN_MET[ex.intensity] || 5); // eigene Aktivität → reine Intensitäts-Schätzung
  const kg = weightKg || 65;
  return Math.round((met * 3.5 * kg / 200) * (ex.min || 0));
}

export function dayBurn(day) {
  const w = getState().profile.weightKg;
  return (day.exercise || []).reduce((a, e) => a + exerciseKcal(e, w), 0);
}
