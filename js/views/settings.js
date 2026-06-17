// Ansicht "Profil": Profil/Ziele (anpassbar), Bibliothek, Rezepte, USDA-Schlüssel, Backup.
import { getState, setProfile, setTargets, getFoods, removeFood, addFood, getRecipes, saveRecipe, removeRecipe, getFood } from '../db.js';
import { estimateCalories, calorieTarget, defaultTargets, goalInfo, GOALS } from '../reference.js';
import { searchFoods } from '../usda.js';
import { lookupBarcode } from '../off.js';
import { startScan } from '../scanner.js';
import { manualForm } from './food.js';
import { recipeTotals, round } from '../nutrition.js';
import { AA, MICRO } from '../nutrients.js';
import { exportData, importData } from '../backup.js';

let recipeDraft = null; // {id?, name, servings, ingredients:[]}

export function renderSettings(root, ctx) {
  const s = getState();
  const p = s.profile;
  const def = defaultTargets(p);
  const ov = p.targets || {};

  root.innerHTML = `
    <div class="card">
      <h2>Profil</h2>
      <div class="row">
        <div><label>Gewicht (kg)</label><input id="weight" type="number" inputmode="decimal" value="${p.weightKg ?? ''}" /></div>
        <div><label>Größe (cm)</label><input id="height" type="number" inputmode="decimal" value="${p.heightCm ?? ''}" /></div>
      </div>
      <div class="row">
        <div><label>Alter</label><input id="age" type="number" inputmode="numeric" value="${p.age ?? ''}" /></div>
        <div><label>Geschlecht</label><select id="sex">
          <option value="w" ${p.sex==='w'?'selected':''}>weiblich</option>
          <option value="m" ${p.sex==='m'?'selected':''}>männlich</option>
          <option value="d" ${p.sex==='d'?'selected':''}>divers</option>
        </select></div>
      </div>
      <label>Aktivität</label>
      <select id="activity">
        <option value="niedrig" ${p.activity==='niedrig'?'selected':''}>niedrig</option>
        <option value="mittel" ${p.activity==='mittel'?'selected':''}>mittel</option>
        <option value="hoch" ${p.activity==='hoch'?'selected':''}>hoch</option>
      </select>
      <label>Fitnessziel</label>
      <select id="goal">
        ${Object.entries(GOALS).map(([k, g]) => `<option value="${k}" ${p.goal===k?'selected':''}>${g.label}</option>`).join('')}
      </select>
      <p class="muted" id="cal-est"></p>
      <button class="btn" id="save-profile">Profil speichern</button>
    </div>

    <div class="card">
      <h2>Zielwerte anpassen</h2>
      <p class="muted">Leer = automatisch aus deinem Profil. Eigene Zahl eintragen, wenn dir etwas zu viel/wenig ist.</p>
      ${tInput('kcal','Energie (kcal)', def.kcal, ov.kcal)}
      ${tInput('protein','Protein (g)', def.protein, ov.protein)}
      ${tInput('fiber','Ballaststoffe (g)', def.fiber, ov.fiber)}
      ${tInput('omega3','Omega-3 EPA+DHA (mg)', def.omega3, ov.omega3)}
      ${tInput('satFat','Gesättigte Fette max (g)', def.satFat, ov.satFat)}
      <details style="margin-top:10px;">
        <summary class="btn secondary">Aminosäuren & Mikronährstoffe anpassen</summary>
        <h3>Aminosäuren (mg)</h3>
        <div class="grid2">${AA.map((a) => tInput('aa.'+a.key, a.label, def.aa[a.key], ov.aa?.[a.key], true)).join('')}</div>
        <h3>Mikronährstoffe</h3>
        <div class="grid2">${MICRO.map((m) => tInput('micro.'+m.key, `${m.label} (${m.unit})`, def.micro[m.key], ov.micro?.[m.key], true)).join('')}</div>
      </details>
      <button class="btn" id="save-targets">Ziele speichern</button>
    </div>

    <div class="card" id="recipe-card"></div>

    <div class="card">
      <h2>Bibliothek (${getFoods().length})</h2>
      <input id="lib-filter" type="search" placeholder="Bibliothek durchsuchen …" autocomplete="off" />
      <div id="lib-list" class="scrolllist"></div>
    </div>

    <div class="card">
      <h2>Internet-Suche (USDA)</h2>
      <p class="muted">Standardmäßig läuft die Suche über einen geteilten Test-Schlüssel (begrenzt). Für unbegrenzte Nutzung einen kostenlosen eigenen Schlüssel auf fdc.nal.usda.gov/api-key-signup eintragen.</p>
      <label>USDA API-Key (optional)</label>
      <input id="usdaKey" type="text" value="${p.usdaKey || ''}" placeholder="DEMO_KEY" />
      <button class="btn secondary" id="save-key">Schlüssel speichern</button>
    </div>

    <div class="card">
      <h2>Backup</h2>
      <p class="muted">Alle Daten als Datei sichern (z. B. in iCloud Drive) oder wiederherstellen.</p>
      <button class="btn" id="export">Daten exportieren</button>
      <label style="margin-top:14px;">Backup importieren (überschreibt alles)</label>
      <input id="import" type="file" accept="application/json,.json" />
      <div id="import-msg" class="muted"></div>
      <hr class="sep" />
      <button class="btn secondary" id="reset">Alle Daten löschen</button>
    </div>
  `;

  // Profil
  const liveEst = () => {
    const prof = readProfile(root);
    const base = estimateCalories(prof), tgt = calorieTarget(prof), g = goalInfo(prof);
    const protein = prof.weightKg ? Math.round(prof.weightKg * g.proteinPerKg) : null;
    root.querySelector('#cal-est').innerHTML = base
      ? `Grundbedarf ~${base} kcal · <strong>Ziel: ${tgt} kcal</strong> (${g.label})${protein ? ` · Protein ~${protein} g (${g.proteinPerKg} g/kg)` : ''}`
      : 'Gewicht, Größe, Alter & Geschlecht eingeben für Schätzung.';
  };
  ['#weight','#height','#age','#sex','#activity','#goal'].forEach((sel) => root.querySelector(sel).addEventListener('input', liveEst));
  liveEst();
  root.querySelector('#save-profile').addEventListener('click', (e) => { setProfile(readProfile(root)); flash(e.target, 'Profil speichern'); ctx.rerender(); });

  // Ziele
  root.querySelector('#save-targets').addEventListener('click', (e) => {
    const targets = { aa: {}, micro: {} };
    root.querySelectorAll('[data-t]').forEach((i) => {
      if (i.value === '') return;
      const path = i.dataset.t, val = parseFloat(i.value);
      if (isNaN(val)) return;
      if (path.startsWith('aa.')) targets.aa[path.slice(3)] = val;
      else if (path.startsWith('micro.')) targets.micro[path.slice(6)] = val;
      else targets[path] = val;
    });
    setTargets(targets); flash(e.target, 'Ziele speichern');
  });

  renderRecipeCard(root, ctx);
  renderLibrary(root, ctx);
  root.querySelector('#lib-filter')?.addEventListener('input', () => renderLibrary(root, ctx));

  // USDA-Key
  root.querySelector('#save-key').addEventListener('click', (e) => { setProfile({ usdaKey: root.querySelector('#usdaKey').value.trim() }); flash(e.target, 'Schlüssel speichern'); });

  // Backup
  root.querySelector('#export').addEventListener('click', exportData);
  root.querySelector('#import').addEventListener('change', (ev) => {
    const file = ev.target.files[0]; if (!file) return;
    importData(file, (ok, err) => {
      root.querySelector('#import-msg').textContent = ok ? '✓ Import erfolgreich.' : '✗ Fehler: ' + err;
      if (ok) setTimeout(() => ctx.rerender(), 700);
    });
  });
  root.querySelector('#reset').addEventListener('click', () => {
    if (confirm('Wirklich ALLE Daten löschen? Vorher exportieren!')) { localStorage.removeItem('vital-data-v1'); location.reload(); }
  });
}

function renderLibrary(root, ctx) {
  const el = root.querySelector('#lib-list');
  const all = getFoods();
  if (!all.length) { el.innerHTML = '<div class="empty">Noch leer. Lebensmittel fügst du im „Essen"-Tab über die Suche hinzu.</div>'; return; }
  const filter = (root.querySelector('#lib-filter')?.value || '').trim().toLowerCase();
  const foods = filter ? all.filter((f) => f.name.toLowerCase().includes(filter)) : all;
  if (!foods.length) { el.innerHTML = '<p class="muted">Kein Treffer.</p>'; return; }
  el.innerHTML = foods.map((f) => `<div class="entry">
    <div><div>${f.name}</div><div class="meta">${round(f.per100.kcal||0)} kcal/100g · ${(f.source||'').split('(')[0]}</div></div>
    <div class="actions"><button class="del" data-id="${f.id}">✕</button></div></div>`).join('');
  el.querySelectorAll('.del').forEach((b) => b.addEventListener('click', () => {
    if (confirm('Lebensmittel aus Bibliothek löschen?')) { removeFood(b.dataset.id); ctx.rerender(); }
  }));
}

function renderRecipeCard(root, ctx) {
  const card = root.querySelector('#recipe-card');
  if (!recipeDraft) recipeDraft = { name: '', servings: 1, ingredients: [] };
  const totals = recipeTotals({ ingredients: recipeDraft.ingredients });
  const perServing = (k) => round((totals.totals[k] || 0) / (recipeDraft.servings || 1), k === 'kcal' ? 0 : 1);

  card.innerHTML = `
    <h2>Rezepte</h2>
    <input id="r-search" type="search" placeholder="Rezepte durchsuchen (Essensideen) …" autocomplete="off" />
    <div id="r-list" class="scrolllist"></div>

    <hr class="sep" />
    <h3>${recipeDraft.id ? 'Rezept bearbeiten' : 'Neues Rezept'}</h3>
    <label>Name</label><input id="r-name" type="text" value="${recipeDraft.name}" placeholder="z. B. Mein Porridge" />
    <label>Portionen</label><input id="r-serv" type="number" min="1" step="1" value="${recipeDraft.servings}" />
    <h3>Zutaten</h3>
    <div id="r-ings"></div>
    <label>Zutat suchen (Bibliothek oder Internet)</label>
    <input id="r-food" type="search" placeholder="z. B. Haferflocken, oats …" autocomplete="off" />
    <div class="row" style="margin-top:8px;">
      <button class="btn ghost small" id="r-scan">Barcode</button>
      <button class="btn ghost small" id="r-manual">Von Hand</button>
    </div>
    <div id="r-results"></div>
    <div id="r-selected"></div>
    <div class="note">Pro Portion: ${perServing('kcal')} kcal · ${perServing('protein')} g Protein · ${perServing('fiber')} g Ballaststoffe</div>
    <button class="btn" id="r-save" ${recipeDraft.ingredients.length && recipeDraft.name ? '' : 'disabled'}>Rezept speichern</button>
    ${recipeDraft.id ? '<button class="btn secondary" id="r-new">Neues Rezept beginnen</button>' : ''}
  `;

  // Zutaten des Entwurfs
  const ingsEl = card.querySelector('#r-ings');
  ingsEl.innerHTML = recipeDraft.ingredients.length
    ? recipeDraft.ingredients.map((ing, i) => { const f = getFood(ing.foodId); return `<div class="entry"><div>${f ? f.name : '?'} <span class="meta">${ing.grams} g</span></div><div class="actions"><button class="del" data-i="${i}">✕</button></div></div>`; }).join('')
    : '<p class="muted">Noch keine Zutaten.</p>';
  ingsEl.querySelectorAll('.del').forEach((b) => b.addEventListener('click', () => { recipeDraft.ingredients.splice(+b.dataset.i, 1); renderRecipeCard(root, ctx); }));

  // Durchsuchbare Rezept-Bibliothek mit Nährwerten/Portion
  const buildList = () => {
    const el = card.querySelector('#r-list');
    const term = (card.querySelector('#r-search').value || '').toLowerCase();
    const recipes = getRecipes().filter((r) => !term || r.name.toLowerCase().includes(term));
    el.innerHTML = recipes.length ? recipes.map((r) => {
      const t = recipeTotals(r); const sv = r.servings || 1;
      return `<div class="entry"><div><div>${r.name}</div><div class="meta">${r.ingredients.length} Zutaten · ${r.servings} Port. · ~${round(t.totals.kcal / sv)} kcal · ${round(t.totals.protein / sv, 1)} g P /Portion</div></div><div class="actions"><button class="edit" data-edit="${r.id}">✎</button><button class="del" data-del="${r.id}">✕</button></div></div>`;
    }).join('') : `<p class="muted">${getRecipes().length ? 'Kein Rezept gefunden.' : 'Noch keine Rezepte.'}</p>`;
    el.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', () => { const r = getRecipes().find((x) => x.id === b.dataset.edit); recipeDraft = { id: r.id, name: r.name, servings: r.servings, ingredients: r.ingredients.map((i) => ({ ...i })) }; renderRecipeCard(root, ctx); card.scrollIntoView({ behavior: 'smooth' }); }));
    el.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', () => { if (confirm('Rezept löschen?')) { removeRecipe(b.dataset.del); ctx.rerender(); } }));
  };
  buildList();
  card.querySelector('#r-search').addEventListener('input', buildList);

  // Name / Portionen
  card.querySelector('#r-name').addEventListener('input', (e) => (recipeDraft.name = e.target.value));
  card.querySelector('#r-serv').addEventListener('input', (e) => { recipeDraft.servings = parseInt(e.target.value, 10) || 1; });

  // Zutat-Suche (Bibliothek + Internet/USDA)
  const rFood = card.querySelector('#r-food');
  const rResults = card.querySelector('#r-results');
  const rSelected = card.querySelector('#r-selected');
  const showSelected = (food) => {
    rSelected.innerHTML = `<div class="note">Ausgewählt: <strong>${food.name}</strong></div>
      <div class="row"><input id="r-grams" type="number" inputmode="decimal" placeholder="Menge in g/ml" value="100" /><button class="btn small" id="r-add-ing">Hinzufügen</button></div>`;
    rSelected.querySelector('#r-add-ing').addEventListener('click', () => {
      const grams = parseFloat(rSelected.querySelector('#r-grams').value);
      if (grams > 0) { recipeDraft.ingredients.push({ foodId: food.id, grams }); renderRecipeCard(root, ctx); }
    });
  };
  const rRender = () => {
    const term = rFood.value.trim().toLowerCase();
    if (!term) { rResults.innerHTML = ''; return; }
    const matches = getFoods().filter((f) => f.name.toLowerCase().includes(term)).slice(0, 8);
    rResults.innerHTML = matches.map((f) => `<div class="search-result"><div class="info"><div>${f.name}</div><div class="sub">${round(f.per100.kcal || 0)} kcal/100g</div></div><button class="btn small" data-fid="${f.id}">+</button></div>`).join('')
      + `<button class="btn ghost" id="r-net" ${term.length < 2 ? 'disabled' : ''}>„${rFood.value.trim()}" im Internet suchen (USDA)</button>`;
    rResults.querySelectorAll('[data-fid]').forEach((b) => b.addEventListener('click', () => showSelected(getFood(b.dataset.fid))));
    rResults.querySelector('#r-net')?.addEventListener('click', async () => {
      rResults.innerHTML = '<div class="spinner">Suche im Internet …</div>';
      try {
        const found = await searchFoods(rFood.value.trim());
        if (!found.length) { rResults.innerHTML = '<p class="muted">Nichts gefunden.</p>'; return; }
        rResults.innerHTML = found.map((f) => `<div class="search-result"><div class="info"><div>${f.name}</div><div class="sub">${round(f.per100.kcal || 0)} kcal · ${round(f.per100.protein || 0, 1)} g P /100g</div></div><button class="btn small" data-net="${f.id}">+</button></div>`).join('');
        rResults.querySelectorAll('[data-net]').forEach((b) => b.addEventListener('click', () => { const food = found.find((x) => x.id === b.dataset.net); showSelected(addFood(food)); }));
      } catch (e) { rResults.innerHTML = `<div class="warnbox">${e.message}</div>`; }
    });
  };
  rFood.addEventListener('input', rRender);
  card.querySelector('#r-scan').addEventListener('click', () => startScan(async (code) => {
    rResults.innerHTML = '<div class="spinner">Produkt suchen …</div>';
    try {
      const food = await lookupBarcode(code);
      if (!food) { rResults.innerHTML = `<div class="warnbox">Barcode ${code} nicht gefunden.</div>`; return; }
      rResults.innerHTML = '';
      showSelected(addFood(food));
    } catch (e) { rResults.innerHTML = `<div class="warnbox">${e.message}</div>`; }
  }));
  card.querySelector('#r-manual').addEventListener('click', () => {
    manualForm(rResults, (food) => { rResults.innerHTML = ''; showSelected(addFood(food)); });
  });

  // Speichern / Neu
  card.querySelector('#r-save').addEventListener('click', () => {
    recipeDraft.name = card.querySelector('#r-name').value.trim();
    recipeDraft.servings = parseInt(card.querySelector('#r-serv').value, 10) || 1;
    if (!recipeDraft.name || !recipeDraft.ingredients.length) return;
    saveRecipe(recipeDraft); recipeDraft = null; ctx.rerender();
  });
  card.querySelector('#r-new')?.addEventListener('click', () => { recipeDraft = null; renderRecipeCard(root, ctx); });
}

function tInput(path, label, def, val, compact) {
  return `<div${compact ? '' : ''}>
    <label>${label}</label>
    <input data-t="${path}" type="number" inputmode="decimal" value="${val ?? ''}" placeholder="${def ?? ''}" />
  </div>`;
}
function readProfile(root) {
  const num = (sel) => { const v = parseFloat(root.querySelector(sel).value); return isNaN(v) ? null : v; };
  return { weightKg: num('#weight'), heightCm: num('#height'), age: num('#age'), sex: root.querySelector('#sex').value, activity: root.querySelector('#activity').value, goal: root.querySelector('#goal').value };
}
function flash(btn, label) { btn.textContent = '✓ Gespeichert'; setTimeout(() => (btn.textContent = label), 1200); }
