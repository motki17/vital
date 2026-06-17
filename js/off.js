// Open Food Facts: Produktsuche per Barcode (zuverlässig, viele CH/DE-Produkte, pro 100 g).
const num = (v) => (typeof v === 'number' && isFinite(v) ? v : undefined);
const r2 = (v) => (v == null ? v : +v.toFixed(2));

function mapProduct(p) {
  const n = p.nutriments || {};
  const per100 = { aa: {}, micro: {} };
  const macro = {
    kcal: n['energy-kcal_100g'], protein: n.proteins_100g, carbs: n.carbohydrates_100g,
    sugar: n.sugars_100g, fiber: n.fiber_100g, fat: n.fat_100g,
    satFat: n['saturated-fat_100g'], transFat: n['trans-fat_100g']
  };
  for (const k in macro) { const v = num(macro[k]); if (v != null) per100[k] = r2(v); }
  const mufa = num(n['monounsaturated-fat_100g']) || 0, pufa = num(n['polyunsaturated-fat_100g']) || 0;
  if (mufa || pufa) per100.unsatFat = r2(mufa + pufa);
  const o3 = num(n['omega-3-fat_100g']); if (o3) per100.omega3 = r2(o3 * 1000);

  // Natrium: bevorzugt sodium (g) -> mg, sonst aus Salz (g) ableiten
  const sodium = num(n.sodium_100g), salt = num(n.salt_100g);
  if (sodium != null) per100.micro.natrium = r2(sodium * 1000);
  else if (salt != null) per100.micro.natrium = r2(salt * 393);

  // Mineralstoffe (OFF speichert in g) -> mg
  const minMg = { eisen: n.iron_100g, kalzium: n.calcium_100g, magnesium: n.magnesium_100g, zink: n.zinc_100g, kalium: n.potassium_100g, phosphor: n.phosphorus_100g };
  for (const k in minMg) { const v = num(minMg[k]); if (v != null) per100.micro[k] = r2(v * 1000); }
  const vc = num(n['vitamin-c_100g']); if (vc != null) per100.micro.vitC = r2(vc * 1000);

  const name = p.product_name_de || p.product_name || p.generic_name || 'Produkt';
  const brand = (p.brands || '').split(',')[0].trim();
  return {
    id: 'off_' + p.code,
    name: brand && !name.toLowerCase().includes(brand.toLowerCase()) ? `${name} (${brand})` : name,
    source: `Open Food Facts (${brand || 'Produkt'}, #${p.code})`,
    per100
  };
}

export async function lookupBarcode(code) {
  const url = `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=code,product_name,product_name_de,generic_name,brands,nutriments`;
  const res = await fetch(url);
  if (!res.ok) throw new Error('Produktabfrage fehlgeschlagen (' + res.status + ')');
  const data = await res.json();
  if (data.status !== 1 || !data.product) return null;
  return mapProduct(data.product);
}
