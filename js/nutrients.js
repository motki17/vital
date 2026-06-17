// Zentrale Definition aller Nährstoffe: Schlüssel, Labels, Einheiten.
// Wird von Anzeige, Zielwerten, USDA-Import und Eingabeformularen gemeinsam genutzt.

export const MACROS = [
  { key: 'kcal',    label: 'Energie',          unit: 'kcal' },
  { key: 'protein', label: 'Protein',          unit: 'g' },
  { key: 'carbs',   label: 'Kohlenhydrate',    unit: 'g' },
  { key: 'sugar',   label: 'davon Zucker',     unit: 'g' },
  { key: 'fiber',   label: 'Ballaststoffe',    unit: 'g' },
  { key: 'fat',     label: 'Fett gesamt',      unit: 'g' },
  { key: 'satFat',  label: 'gesättigt',        unit: 'g' },
  { key: 'unsatFat',label: 'ungesättigt',      unit: 'g' },
  { key: 'transFat',label: 'Transfette',       unit: 'g' },
  { key: 'omega3',  label: 'Omega-3 (EPA+DHA)',unit: 'mg' }
];

export const FAT_PARTS = [
  { key: 'satFat',  label: 'Gesättigt (weniger gut)', tone: 'warn' },
  { key: 'unsatFat',label: 'Ungesättigt (gut)',       tone: 'ok' },
  { key: 'transFat',label: 'Transfette (meiden)',     tone: 'bad' }
];

export const AA = [
  { key: 'his', label: 'Histidin' },
  { key: 'ile', label: 'Isoleucin' },
  { key: 'leu', label: 'Leucin' },
  { key: 'lys', label: 'Lysin' },
  { key: 'met', label: 'Methionin' },
  { key: 'phe', label: 'Phenylalanin' },
  { key: 'thr', label: 'Threonin' },
  { key: 'trp', label: 'Tryptophan' },
  { key: 'val', label: 'Valin' }
];

export const MICRO = [
  { key: 'eisen',    label: 'Eisen',       unit: 'mg' },
  { key: 'kalzium',  label: 'Kalzium',     unit: 'mg' },
  { key: 'magnesium',label: 'Magnesium',   unit: 'mg' },
  { key: 'zink',     label: 'Zink',        unit: 'mg' },
  { key: 'kalium',   label: 'Kalium',      unit: 'mg' },
  { key: 'natrium',  label: 'Natrium',     unit: 'mg' },
  { key: 'selen',    label: 'Selen',       unit: 'µg' },
  { key: 'jod',      label: 'Jod',         unit: 'µg' },
  { key: 'kupfer',   label: 'Kupfer',      unit: 'mg' },
  { key: 'mangan',   label: 'Mangan',      unit: 'mg' },
  { key: 'phosphor', label: 'Phosphor',    unit: 'mg' },
  { key: 'vitA',     label: 'Vitamin A',   unit: 'µg' },
  { key: 'vitB1',    label: 'Vitamin B1',  unit: 'mg' },
  { key: 'vitB2',    label: 'Vitamin B2',  unit: 'mg' },
  { key: 'vitB3',    label: 'Vitamin B3',  unit: 'mg' },
  { key: 'vitB6',    label: 'Vitamin B6',  unit: 'mg' },
  { key: 'folat',    label: 'Folat (B9)',  unit: 'µg' },
  { key: 'vitB12',   label: 'Vitamin B12', unit: 'µg' },
  { key: 'vitC',     label: 'Vitamin C',   unit: 'mg' },
  { key: 'vitD',     label: 'Vitamin D',   unit: 'µg' },
  { key: 'vitE',     label: 'Vitamin E',   unit: 'mg' },
  { key: 'vitK',     label: 'Vitamin K',   unit: 'µg' }
];

// Schnelle Label-/Einheiten-Nachschlagewerke
export const AA_LABELS = Object.fromEntries(AA.map((a) => [a.key, a.label]));
export const MICRO_LABELS = Object.fromEntries(MICRO.map((m) => [m.key, [m.label, m.unit]]));
export const MACRO_KEYS = MACROS.map((m) => m.key);
