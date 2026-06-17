// Datenschicht – local-first über localStorage. Alles JSON => Backup trivial.
const KEY = 'vital-data-v1';

const DEFAULT_STATE = {
  version: 2,
  profile: { weightKg: null, heightCm: null, sex: null, age: null, activity: 'mittel', goal: 'halten', targets: {}, usdaKey: '' },
  foods: [],            // eigene Bibliothek (anfangs leer)
  recipes: [],          // [{id,name,servings,ingredients:[{foodId,grams}]}]
  days: {},             // { 'YYYY-MM-DD': { meals:[], sleep:{}, wellbeing:{}, exercise:[] } }
  cycle: { periods: [], logs: {} }, // periods:[{start,end}], logs:{date:{flow,symptoms[],fertility,ovulationTest,notes}}
  habitLog: {},        // { habitId: [dateKeys...] } für manuell abgehakte Routinen
  habitsEnabled: null, // null = alle Standard-Routinen; sonst Array von IDs
  favorites: []        // foodIds für Schnellzugriff
};

let state = null;

export function load() {
  if (state) return state;
  try {
    const raw = localStorage.getItem(KEY);
    state = raw ? mergeDefaults(JSON.parse(raw)) : structuredClone(DEFAULT_STATE);
  } catch (e) {
    console.error('Laden fehlgeschlagen, starte leer', e);
    state = structuredClone(DEFAULT_STATE);
  }
  return state;
}

function mergeDefaults(loaded) {
  const s = { ...structuredClone(DEFAULT_STATE), ...loaded };
  s.profile = { ...DEFAULT_STATE.profile, ...(loaded.profile || {}) };
  s.profile.targets = loaded.profile?.targets || {};
  s.cycle = { periods: [], logs: {}, ...(loaded.cycle || {}) };
  s.recipes = loaded.recipes || [];
  s.favorites = loaded.favorites || [];
  return s;
}

export function save() { localStorage.setItem(KEY, JSON.stringify(state)); }
export function getState() { return load(); }
export function replaceState(newState) { state = mergeDefaults(newState || {}); save(); return state; }

function uid(prefix) { return prefix + Date.now().toString(36) + Math.floor(performance.now()).toString(36); }

// --- Tage ---
export function todayKey(d = new Date()) {
  const off = d.getTimezoneOffset();
  return new Date(d.getTime() - off * 60000).toISOString().slice(0, 10);
}
export function getDay(key) {
  const s = load();
  if (!s.days[key]) s.days[key] = { meals: [], sleep: {}, wellbeing: {}, exercise: [] };
  if (!s.days[key].exercise) s.days[key].exercise = [];
  return s.days[key];
}

// --- Lebensmittel-Bibliothek ---
export function getFoods() { return load().foods; }
export function getFood(id) { return load().foods.find((f) => f.id === id); }
export function findFoodByName(name) { return load().foods.find((f) => f.name.toLowerCase() === name.toLowerCase()); }
export function addFood(food) {
  const s = load();
  if (food.id && s.foods.some((f) => f.id === food.id)) return s.foods.find((f) => f.id === food.id);
  food.id = food.id || uid('f_');
  s.foods.push(food); save();
  return food;
}
export function removeFood(id) { const s = load(); s.foods = s.foods.filter((f) => f.id !== id); save(); }
export function updateFood(id, patch) { const f = getFood(id); if (f) { Object.assign(f, patch); save(); } return f; }

// --- Rezepte ---
export function getRecipes() { return load().recipes; }
export function getRecipe(id) { return load().recipes.find((r) => r.id === id); }
export function saveRecipe(recipe) {
  const s = load();
  if (recipe.id) {
    const i = s.recipes.findIndex((r) => r.id === recipe.id);
    if (i >= 0) { s.recipes[i] = recipe; save(); return recipe; }
  }
  recipe.id = uid('r_');
  s.recipes.push(recipe); save();
  return recipe;
}
export function removeRecipe(id) { const s = load(); s.recipes = s.recipes.filter((r) => r.id !== id); save(); }

// --- Mahlzeiten ---
export function addMeal(dayKey, entry) {
  const day = getDay(dayKey);
  entry.id = uid('m_');
  day.meals.push(entry); save();
  return entry;
}
export function updateMeal(dayKey, id, patch) {
  const day = getDay(dayKey);
  const m = day.meals.find((x) => x.id === id);
  if (m) { Object.assign(m, patch); save(); }
}
export function removeMeal(dayKey, id) {
  const day = getDay(dayKey);
  day.meals = day.meals.filter((m) => m.id !== id); save();
}

// --- Tag kopieren ---
export function copyDayMeals(fromKey, toKey) {
  const from = getDay(fromKey);
  let n = 0;
  from.meals.forEach((m) => { const { id, ...rest } = m; addMeal(toKey, { ...rest }); n++; });
  return n;
}

// --- Favoriten ---
export function getFavorites() { return load().favorites || []; }
export function isFavorite(id) { return getFavorites().includes(id); }
export function toggleFavorite(id) {
  const s = load(); s.favorites = s.favorites || [];
  const i = s.favorites.indexOf(id);
  if (i >= 0) s.favorites.splice(i, 1); else s.favorites.push(id);
  save();
}

// --- Sport ---
export function addExercise(dayKey, ex) { const d = getDay(dayKey); ex.id = uid('e_'); d.exercise.push(ex); save(); return ex; }
export function removeExercise(dayKey, id) { const d = getDay(dayKey); d.exercise = d.exercise.filter((e) => e.id !== id); save(); }

// --- Schlaf / Befinden ---
export function setSleep(dayKey, sleep) { getDay(dayKey).sleep = sleep; save(); }
export function setWellbeing(dayKey, wb) { getDay(dayKey).wellbeing = wb; save(); }

// --- Zyklus ---
export function getCycle() { return load().cycle; }
export function setCycleLog(dateKey, log) { load().cycle.logs[dateKey] = log; save(); }
export function startPeriod(dateKey) {
  const c = load().cycle;
  if (!c.periods.some((p) => p.start === dateKey)) c.periods.push({ start: dateKey, end: null });
  c.periods.sort((a, b) => a.start.localeCompare(b.start)); save();
}
export function endPeriod(dateKey) {
  const c = load().cycle;
  const open = [...c.periods].reverse().find((p) => !p.end);
  if (open) open.end = dateKey; save();
}
export function removePeriod(startKey) { const c = load().cycle; c.periods = c.periods.filter((p) => p.start !== startKey); save(); }

// --- Routinen / Gewohnheiten ---
export function toggleHabitToday(id) {
  const s = load();
  s.habitLog = s.habitLog || {};
  const arr = s.habitLog[id] || [];
  const k = todayKey();
  const i = arr.indexOf(k);
  if (i >= 0) arr.splice(i, 1); else arr.push(k);
  s.habitLog[id] = arr;
  save();
}
export function setHabitsEnabled(ids) { load().habitsEnabled = ids; save(); }

// --- Profil / Ziele ---
export function setProfile(profile) { load().profile = { ...load().profile, ...profile }; save(); }
export function setTargets(targets) { load().profile.targets = targets; save(); }
