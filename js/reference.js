// Referenz-/Zielwerte – personalisiert aus dem Profil, mit eigenen Überschreibungen.
// Quellen: DGE (D-A-CH), EFSA, WHO/FAO (2007).
import { AA, MICRO } from './nutrients.js';

export const AA_PER_KG = {
  his: 10, ile: 20, leu: 39, lys: 30, met: 15, phe: 25, thr: 15, trp: 4, val: 26
};

const MICRO_TARGETS = {
  w: { vitA:700, vitB1:1.0, vitB2:1.1, vitB3:14, vitB6:1.4, folat:300, vitB12:4, vitC:95, vitD:20, vitE:12, vitK:60,
       eisen:15, kalzium:1000, magnesium:300, zink:7, kalium:4000, natrium:1500, selen:60, jod:200, kupfer:1.2, mangan:3, phosphor:700 },
  m: { vitA:850, vitB1:1.2, vitB2:1.4, vitB3:16, vitB6:1.6, folat:300, vitB12:4, vitC:110, vitD:20, vitE:14, vitK:70,
       eisen:10, kalzium:1000, magnesium:350, zink:10, kalium:4000, natrium:1500, selen:70, jod:200, kupfer:1.5, mangan:3, phosphor:700 }
};

// Fitnessziele steuern Protein (g/kg) und Kalorien (Über-/Unterschuss)
export const GOALS = {
  halten:       { label: 'Gewicht halten',          proteinPerKg: 1.4, kcalFactor: 1.0 },
  muskelaufbau: { label: 'Muskelaufbau',            proteinPerKg: 2.0, kcalFactor: 1.10 },
  abnehmen:     { label: 'Abnehmen / Definition',   proteinPerKg: 1.8, kcalFactor: 0.82 },
  ausdauer:     { label: 'Ausdauer / Performance',  proteinPerKg: 1.6, kcalFactor: 1.0 }
};
export function goalInfo(profile) { return GOALS[profile.goal] || GOALS.halten; }

// Basis-Werte sind IMMER dabei; dazu kommen ziel-spezifische Extras.
const BASICS = ['kcal', 'protein', 'fat', 'carbs'];
const GOAL_EXTRA = {
  muskelaufbau: ['aa.leu'],
  abnehmen:     ['fiber', 'sugar'],
  ausdauer:     ['micro.eisen', 'micro.magnesium'],
  halten:       ['fiber', 'omega3']
};
export function focusNutrients(profile) {
  const extra = GOAL_EXTRA[profile.goal] || GOAL_EXTRA.halten;
  return [...BASICS, ...extra.filter((k) => !BASICS.includes(k))];
}

// Mifflin-St Jeor -> Grundbedarf (TDEE, vor Ziel-Anpassung)
export function estimateCalories(profile) {
  const { weightKg, age, sex, activity } = profile;
  if (!weightKg || !age || !sex) return null;
  const heightCm = profile.heightCm || 168;
  const bmr = sex === 'm'
    ? 10 * weightKg + 6.25 * heightCm - 5 * age + 5
    : 10 * weightKg + 6.25 * heightCm - 5 * age - 161;
  const factor = { niedrig: 1.3, mittel: 1.55, hoch: 1.75 }[activity] || 1.5;
  return Math.round(bmr * factor);
}

// Ziel-angepasster Kalorienbedarf (Grundbedarf × Faktor je Fitnessziel)
export function calorieTarget(profile) {
  const base = estimateCalories(profile);
  return base ? Math.round(base * goalInfo(profile).kcalFactor) : null;
}

// Automatisch berechnete Standardziele (vor eigenen Anpassungen)
export function defaultTargets(profile) {
  const sexKey = profile.sex === 'm' ? 'm' : 'w';
  const w = profile.weightKg || 65;
  const kcal = calorieTarget(profile) || 2000;
  const g = goalInfo(profile);
  const aa = {};
  AA.forEach((a) => (aa[a.key] = Math.round(AA_PER_KG[a.key] * w)));
  const micro = { ...MICRO_TARGETS[sexKey] };
  return {
    kcal,
    protein: Math.round(w * g.proteinPerKg),
    carbs: Math.round((kcal * 0.45) / 4),
    sugar: Math.round((kcal * 0.05) / 4),   // < 5 % der Energie (WHO-Ideal)
    fiber: 30,
    fat: Math.round((kcal * 0.30) / 9),
    satFat: Math.round((kcal * 0.10) / 9),  // Obergrenze
    unsatFat: Math.round((kcal * 0.18) / 9),
    transFat: 2,                            // Obergrenze
    omega3: 300,
    aa,
    micro
  };
}

// Effektive Ziele = Standard, überschrieben durch profile.targets (eigene Werte)
export function targetsFor(profile) {
  const base = defaultTargets(profile);
  const ov = profile.targets || {};
  const out = { ...base, aa: { ...base.aa }, micro: { ...base.micro } };
  for (const k in ov) {
    if (k === 'aa' || k === 'micro') {
      for (const sk in ov[k]) if (ov[k][sk] != null && ov[k][sk] !== '') out[k][sk] = +ov[k][sk];
    } else if (ov[k] != null && ov[k] !== '') {
      out[k] = +ov[k];
    }
  }
  return out;
}

// Ziele, bei denen WENIGER besser ist (Obergrenzen statt Sollwert)
export const LIMIT_KEYS = ['sugar', 'satFat', 'transFat', 'natrium'];
