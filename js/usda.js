// Anbindung an USDA FoodData Central: Lebensmittel im Internet suchen
// und in unser Nährwert-Schema (pro 100 g) umrechnen.
import { getState } from './db.js';

const BASE = 'https://api.nal.usda.gov/fdc/v1';

// USDA-Nährstoffnummer -> [Zielpfad, Faktor]. Faktor 1000: g -> mg.
const MAP = {
  '208': ['kcal', 1], '203': ['protein', 1], '205': ['carbs', 1], '269': ['sugar', 1], '291': ['fiber', 1],
  '204': ['fat', 1], '606': ['satFat', 1], '605': ['transFat', 1],
  '512': ['aa.his', 1000], '503': ['aa.ile', 1000], '504': ['aa.leu', 1000], '505': ['aa.lys', 1000],
  '506': ['aa.met', 1000], '508': ['aa.phe', 1000], '502': ['aa.thr', 1000], '501': ['aa.trp', 1000], '510': ['aa.val', 1000],
  '303': ['micro.eisen', 1], '301': ['micro.kalzium', 1], '304': ['micro.magnesium', 1], '309': ['micro.zink', 1],
  '306': ['micro.kalium', 1], '307': ['micro.natrium', 1], '317': ['micro.selen', 1], '314': ['micro.jod', 1],
  '312': ['micro.kupfer', 1], '315': ['micro.mangan', 1], '305': ['micro.phosphor', 1],
  '320': ['micro.vitA', 1], '404': ['micro.vitB1', 1], '405': ['micro.vitB2', 1], '406': ['micro.vitB3', 1],
  '415': ['micro.vitB6', 1], '435': ['micro.folat', 1], '418': ['micro.vitB12', 1], '401': ['micro.vitC', 1],
  '328': ['micro.vitD', 1], '323': ['micro.vitE', 1], '430': ['micro.vitK', 1]
};

function apiKey() {
  return (getState().profile.usdaKey || '').trim() || 'DEMO_KEY';
}

function set(obj, path, value) {
  const [a, b] = path.split('.');
  if (b) { obj[a] = obj[a] || {}; obj[a][b] = value; }
  else obj[a] = value;
}

// Wandelt ein USDA-Food in unser Schema (per100). Sucht Werte aus foodNutrients.
function mapFood(food) {
  const per100 = { aa: {}, micro: {} };
  let mufa = 0, pufa = 0, epa = 0, dha = 0, ala = 0;
  for (const n of food.foodNutrients || []) {
    const num = String(n.nutrientNumber ?? n.nutrient?.number ?? '');
    const val = n.value ?? n.amount;
    if (val == null) continue;
    if (num === '645') { mufa = val; continue; }
    if (num === '646') { pufa = val; continue; }
    if (num === '629') { epa = val; continue; }
    if (num === '621') { dha = val; continue; }
    if (num === '851') { ala = val; continue; }
    const m = MAP[num];
    if (m) set(per100, m[0], +(val * m[1]).toFixed(2));
  }
  if (mufa || pufa) per100.unsatFat = +(mufa + pufa).toFixed(2);
  if (epa || dha) per100.omega3 = +((epa + dha) * 1000).toFixed(1); // g -> mg
  if (ala) per100.omega3ala = +(ala * 1000).toFixed(1);
  return {
    id: 'usda_' + food.fdcId,
    name: cleanName(food.description),
    source: `USDA FoodData Central (${food.dataType}, #${food.fdcId})`,
    per100
  };
}

function cleanName(desc) {
  if (!desc) return 'Unbekannt';
  // USDA-Beschreibungen sind oft GROSS und mit Kommas; etwas hübscher machen.
  const lower = desc.toLowerCase();
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

// Treffer-Relevanz: einfache Grundnahrungsmittel nach oben, Gebäck/Süßes nach unten
function relevance(food, query) {
  const d = (food.description || '').toLowerCase();
  const q = query.toLowerCase().trim();
  const first = q.split(/\s+/)[0];
  let s = 0;
  if (d === q) s += 100;
  if (d.startsWith(q)) s += 60;
  else if (d.startsWith(first)) s += 35;
  if (d.includes(q)) s += 12;
  if (food.dataType === 'Foundation') s += 10;
  else if (food.dataType === 'SR Legacy') s += 6;
  if (/cookie|cake|bread|bar\b|candy|pie|muffin|pastry|sauce|\bmix\b|infant|baby|dessert|snack|chip|cracker|drink|beverage/.test(d)) s -= 30;
  s -= d.length * 0.06;                 // kürzer = generischer
  s -= (d.split(',').length - 1) * 2;   // weniger Kommas = einfacher
  return s;
}

export async function searchFoods(query) {
  const params = new URLSearchParams({
    query,
    dataType: 'Foundation,SR Legacy', // nur geprüfte generische Lebensmittel; Markenprodukte via Barcode
    pageSize: '50',
    api_key: apiKey()
  });
  const res = await fetch(`${BASE}/foods/search?${params}`);
  if (!res.ok) {
    if (res.status === 429) throw new Error('Zu viele Anfragen (Limit). Eigenen kostenlosen USDA-Key im Profil eintragen.');
    throw new Error('Suche fehlgeschlagen (' + res.status + ')');
  }
  const data = await res.json();
  const foods = (data.foods || []).slice();
  foods.sort((a, b) => relevance(b, query) - relevance(a, query));
  return foods.slice(0, 24).map(mapFood);
}
