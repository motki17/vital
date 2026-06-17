// Nährwert-Berechnung: Einzeleinträge, Rezepte und Tagessummen.
import { getFood, getRecipe } from './db.js';
import { MACRO_KEYS, AA } from './nutrients.js';

const AA_KEYS = AA.map((a) => a.key);

export function emptyTotals() {
  const t = { aa: {}, micro: {} };
  MACRO_KEYS.forEach((k) => (t[k] = 0));
  AA_KEYS.forEach((k) => (t.aa[k] = 0));
  return t;
}

function addPer100(target, per100, factor) {
  MACRO_KEYS.forEach((k) => { if (per100[k]) target[k] += per100[k] * factor; });
  if (per100.aa) AA_KEYS.forEach((k) => { if (per100.aa[k]) target.aa[k] += per100.aa[k] * factor; });
  if (per100.micro) for (const k in per100.micro) target.micro[k] = (target.micro[k] || 0) + per100.micro[k] * factor;
}

// Summe der Zutaten eines Rezepts (gesamt) + Gesamtgewicht
export function recipeTotals(recipe) {
  const t = emptyTotals();
  let grams = 0;
  for (const ing of recipe.ingredients || []) {
    const food = getFood(ing.foodId);
    if (!food) continue;
    addPer100(t, food.per100 || {}, ing.grams / 100);
    grams += ing.grams;
  }
  return { totals: t, grams };
}

// entry: { foodId, grams } ODER { recipeId, servings }
export function entryNutrients(entry) {
  const t = emptyTotals();
  if (entry.recipeId) {
    const recipe = getRecipe(entry.recipeId);
    if (!recipe) return t;
    const { totals } = recipeTotals(recipe);
    const servings = recipe.servings || 1;
    const f = (entry.servings || 1) / servings;
    MACRO_KEYS.forEach((k) => (t[k] = totals[k] * f));
    AA_KEYS.forEach((k) => (t.aa[k] = totals.aa[k] * f));
    for (const k in totals.micro) t.micro[k] = totals.micro[k] * f;
    return t;
  }
  const food = getFood(entry.foodId);
  if (!food) return t;
  addPer100(t, food.per100 || {}, entry.grams / 100);
  return t;
}

export function entryLabel(entry) {
  if (entry.recipeId) {
    const r = getRecipe(entry.recipeId);
    return { name: r ? r.name : 'Rezept (gelöscht)', amount: `${entry.servings || 1} Portion(en)`, isRecipe: true };
  }
  const f = getFood(entry.foodId);
  let amount = `${round(entry.grams)} g`;
  if (entry.portionLabel) amount = `${entry.count} × ${entry.portionLabel} (${round(entry.grams)} g)`;
  return { name: f ? f.name : 'Lebensmittel (gelöscht)', amount, isRecipe: false };
}

export function computeTotals(meals) {
  const total = emptyTotals();
  for (const m of meals) {
    const n = entryNutrients(m);
    MACRO_KEYS.forEach((k) => (total[k] += n[k]));
    AA_KEYS.forEach((k) => (total.aa[k] += n.aa[k]));
    for (const k in n.micro) total.micro[k] = (total.micro[k] || 0) + n.micro[k];
  }
  return total;
}

export function round(n, d = 0) {
  const f = Math.pow(10, d);
  return Math.round((n || 0) * f) / f;
}

export function pct(value, target) {
  if (!target) return 0;
  return Math.round((value / target) * 100);
}
