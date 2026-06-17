// Ansicht "Essen": Bibliothek-Suche, Internet-Import, Rezepte, Tagessummen.
import { getState, getFoods, getFood, getRecipes, getDay, addMeal, removeMeal, updateMeal, addFood, updateFood, getFavorites, toggleFavorite, isFavorite, copyDayMeals, todayKey } from '../db.js';
import { getSelectedDate } from '../session.js';
import { computeTotals, entryNutrients, entryLabel, recipeTotals, round, pct } from '../nutrition.js';
import { targetsFor, LIMIT_KEYS, goalInfo, focusNutrients } from '../reference.js';
import { AA, MICRO, MACROS, FAT_PARTS } from '../nutrients.js';
import { searchFoods } from '../usda.js';
import { lookupBarcode } from '../off.js';
import { startScan } from '../scanner.js';
import { dayBurn } from '../activity.js';

const MEAL_TYPES = [['fruehstueck','Frühstück'],['mittag','Mittag'],['abend','Abend'],['snack','Snack']];
const SHOWN_MICRO = ['eisen','kalzium','magnesium','zink','folat','vitB12','vitC','vitD','jod','kalium'];

let mealType = 'fruehstueck';
let addMode = 'food'; // 'food' | 'rezept'
let pending = null; // {kind:'food'|'recipe', item}

export function renderFood(root, ctx) {
  const key = getSelectedDate();
  const day = getDay(key);
  const targets = targetsFor(getState().profile);
  const totals = computeTotals(day.meals);

  root.innerHTML = `
    <div class="card" id="summary"></div>
    <div class="card">
      <h2>Hinzufügen</h2>
      <div class="seg" id="mealtype">
        ${MEAL_TYPES.map(([v,l]) => `<span class="pill ${v===mealType?'on':''}" data-mt="${v}">${l}</span>`).join('')}
      </div>
      <div class="seg" id="addmode" style="margin-top:10px;">
        <span class="pill ${addMode==='food'?'on':''}" data-mode="food">Lebensmittel</span>
        <span class="pill ${addMode==='rezept'?'on':''}" data-mode="rezept">Rezept</span>
      </div>
      <div id="fav-block">${addMode==='food'?favRow():''}</div>
      <details style="margin-top:10px;">
        <summary class="btn ghost small">Mahlzeiten von einem Tag kopieren</summary>
        <div class="row" style="margin-top:8px;">
          <input type="date" id="copy-from" value="${prevDay(key)}" />
          <button class="btn small" id="copy-go">Kopieren</button>
        </div>
        <div id="copy-msg" class="muted"></div>
      </details>
      <input id="q" type="search" placeholder="${addMode==='food'?'Lebensmittel suchen (z. B. banana, lentils)':'Rezept suchen …'}" autocomplete="off" />
      <div class="row" id="tool-row" style="margin-top:8px; ${addMode==='food'?'':'display:none;'}">
        <button class="btn ghost small" id="scan">Barcode</button>
        <button class="btn ghost small" id="web">Im Web</button>
        <button class="btn ghost small" id="manual">Von Hand</button>
      </div>
      <div id="results"></div>
      <div id="pending"></div>
    </div>
    <div class="card" id="entries"></div>
  `;

  renderSummary(root.querySelector('#summary'), totals, targets, getState().profile, dayBurn(day));
  renderEntries(root.querySelector('#entries'), day, key, ctx);

  root.querySelectorAll('#mealtype .pill').forEach((p) => p.addEventListener('click', () => {
    mealType = p.dataset.mt;
    root.querySelectorAll('#mealtype .pill').forEach((x) => x.classList.toggle('on', x.dataset.mt === mealType));
  }));

  const q = root.querySelector('#q');
  const results = root.querySelector('#results');
  const pendingEl = root.querySelector('#pending');

  const bindResults = () => {
    results.querySelectorAll('[data-pick]').forEach((b) => b.addEventListener('click', () => {
      const [kind, id] = b.dataset.pick.split(':');
      const item = kind === 'r' ? getRecipes().find((x) => x.id === id) : getFoods().find((x) => x.id === id);
      if (item) { pending = { kind: kind === 'r' ? 'recipe' : 'food', item }; showPending(); }
    }));
    results.querySelector('#net')?.addEventListener('click', () => netSearch(q.value.trim()));
  };
  const renderResults = () => {
    const term = q.value.trim().toLowerCase();
    if (addMode === 'rezept') {
      const all = getRecipes();
      const recipes = term ? all.filter((r) => r.name.toLowerCase().includes(term)) : all;
      results.innerHTML = recipes.length
        ? recipes.map((r) => resultRow(r.name, `${r.ingredients.length} Zutaten · ${recipePerServing(r)}`, `r:${r.id}`)).join('')
        : `<p class="muted" style="margin:10px 0;">${all.length ? 'Kein Rezept gefunden.' : 'Noch keine Rezepte – im Profil-Tab erstellen.'}</p>`;
      bindResults();
      return;
    }
    if (!term) { results.innerHTML = ''; return; }
    const foods = getFoods().filter((f) => f.name.toLowerCase().includes(term)).slice(0, 10);
    let html = foods.map((f) => resultRow(f.name, f.source || 'Bibliothek', `f:${f.id}`)).join('');
    if (!foods.length) html += `<p class="muted" style="margin:10px 0;">Nicht in deiner Bibliothek.</p>`;
    html += `<button class="btn ghost" id="net" ${term.length < 2 ? 'disabled' : ''}>„${q.value.trim()}" im Internet suchen (USDA)</button>`;
    results.innerHTML = html;
    bindResults();
  };

  const netSearch = async (term) => {
    results.innerHTML = `<div class="spinner">Suche im Internet …</div>`;
    try {
      const found = await searchFoods(term);
      if (!found.length) { results.innerHTML = `<p class="muted">Nichts gefunden. Anders formulieren (auch Englisch geht oft besser).</p>`; return; }
      results.innerHTML = found.map((f) => resultRow(f.name, kcalLabel(f), `n:${f.id}`)).join('') +
        `<p class="muted" style="margin-top:8px;">Auswählen speichert das Lebensmittel in deiner Bibliothek.</p>`;
      results.querySelectorAll('[data-pick]').forEach((b) => b.addEventListener('click', () => {
        const id = b.dataset.pick.slice(2);
        const food = found.find((x) => x.id === id);
        const saved = addFood(food);
        pending = { kind: 'food', item: saved };
        showPending();
      }));
    } catch (e) {
      results.innerHTML = `<div class="warnbox">${e.message}</div>`;
    }
  };

  const showPending = () => {
    if (!pending) { pendingEl.innerHTML = ''; return; }
    const isRecipe = pending.kind === 'recipe';
    const item = pending.item;
    const portions = (!isRecipe && item.portions) ? item.portions : [];

    pendingEl.innerHTML = `
      <hr class="sep" />
      <strong>${item.name}</strong>
      ${isRecipe ? '' : `<button class="btn ghost small" id="fav-toggle" style="margin-left:8px;">${isFavorite(item.id) ? '★ Favorit' : '☆ Favorit'}</button>`}
      <div class="row" style="margin-top:8px;">
        ${isRecipe ? '' : `<div><label>Einheit</label><select id="unit">
          <option value="g">Gramm / ml</option>
          ${portions.map((p, i) => `<option value="p:${i}">${p.label} (${p.grams} g)</option>`).join('')}
        </select></div>`}
        <div><label id="amount-label">${isRecipe ? 'Portionen' : 'Menge (g/ml)'}</label>
          <input id="amount" type="number" inputmode="decimal" value="${isRecipe ? 1 : 100}" min="0" step="${isRecipe ? 0.5 : 1}" /></div>
      </div>
      ${isRecipe ? '' : `<button class="btn ghost small" id="add-portion" style="margin-top:8px;">+ eigene Portion (z. B. 1 Stück = 120 g)</button><div id="portion-form"></div>`}
      <div id="prev" class="muted" style="margin-top:8px;"></div>
      <div class="row">
        <button class="btn" id="confirm">Hinzufügen</button>
        <button class="btn secondary" id="cancel">Abbrechen</button>
      </div>
    `;
    const amount = pendingEl.querySelector('#amount');
    const unitSel = pendingEl.querySelector('#unit');
    const amountLabel = pendingEl.querySelector('#amount-label');
    const prev = pendingEl.querySelector('#prev');

    const usingPortion = () => unitSel && unitSel.value.startsWith('p:');
    const gramsOf = () => {
      const a = parseFloat(amount.value) || 0;
      return usingPortion() ? a * portions[+unitSel.value.slice(2)].grams : a;
    };
    const upd = () => {
      const a = parseFloat(amount.value) || 0;
      const entry = isRecipe ? { recipeId: item.id, servings: a } : { foodId: item.id, grams: gramsOf() };
      const n = entryNutrients(entry);
      const g = usingPortion() ? ` (${round(gramsOf())} g)` : '';
      prev.textContent = `${round(n.kcal)} kcal · ${round(n.protein,1)} g Protein · ${round(n.fiber,1)} g Ballaststoffe${g}`;
    };
    amount.addEventListener('input', upd);
    unitSel?.addEventListener('change', () => {
      if (usingPortion()) { amountLabel.textContent = 'Anzahl'; amount.value = 1; amount.step = '0.5'; }
      else { amountLabel.textContent = 'Menge (g/ml)'; amount.value = 100; amount.step = '1'; }
      upd();
    });
    upd();

    pendingEl.querySelector('#add-portion')?.addEventListener('click', () => {
      const pf = pendingEl.querySelector('#portion-form');
      pf.innerHTML = `<div class="row" style="margin-top:6px;">
        <div><label>Bezeichnung</label><input id="p-label" placeholder="z. B. Stück, Glas" /></div>
        <div><label>entspricht (g/ml)</label><input id="p-grams" type="number" inputmode="decimal" placeholder="120" /></div>
      </div><button class="btn secondary small" id="p-save" style="margin-top:6px;">Portion speichern</button>`;
      pf.querySelector('#p-save').addEventListener('click', () => {
        const label = pf.querySelector('#p-label').value.trim();
        const grams = parseFloat(pf.querySelector('#p-grams').value);
        if (!label || !grams || grams <= 0) return;
        pending.item = updateFood(item.id, { portions: [...portions, { label, grams }] });
        showPending();
        const sel = pendingEl.querySelector('#unit');
        if (sel) { sel.value = `p:${pending.item.portions.length - 1}`; sel.dispatchEvent(new Event('change')); }
      });
    });

    amount.focus();
    pendingEl.querySelector('#confirm').addEventListener('click', () => {
      const a = parseFloat(amount.value);
      if (!a || a <= 0) return;
      let entry;
      if (isRecipe) entry = { recipeId: item.id, servings: a, type: mealType };
      else {
        entry = { foodId: item.id, grams: gramsOf(), type: mealType };
        if (usingPortion()) { entry.portionLabel = portions[+unitSel.value.slice(2)].label; entry.count = a; }
      }
      addMeal(key, entry);
      pending = null;
      renderFood(root, ctx);
    });
    pendingEl.querySelector('#fav-toggle')?.addEventListener('click', (e) => {
      toggleFavorite(item.id);
      e.target.textContent = isFavorite(item.id) ? '★ Favorit' : '☆ Favorit';
    });
    pendingEl.querySelector('#cancel').addEventListener('click', () => { pending = null; pendingEl.innerHTML = ''; });
  };

  root.querySelector('#scan').addEventListener('click', () => startScan(async (code) => {
    results.innerHTML = `<div class="spinner">Produkt zu Barcode ${code} …</div>`;
    try {
      const food = await lookupBarcode(code);
      if (!food) { results.innerHTML = `<div class="warnbox">Barcode ${code} nicht gefunden. Nutze die Suche oder „Von Hand anlegen".</div>`; return; }
      pending = { kind: 'food', item: addFood(food) };
      results.innerHTML = `<p class="muted">Gefunden: ${food.name}</p>`;
      showPending();
    } catch (e) { results.innerHTML = `<div class="warnbox">${e.message}</div>`; }
  }));
  root.querySelector('#web').addEventListener('click', () => {
    const term = q.value.trim();
    const query = term ? `${term} Nährwerte pro 100g` : 'Nährwerte Lebensmittel';
    window.open('https://www.google.com/search?q=' + encodeURIComponent(query), '_blank', 'noopener');
  });
  root.querySelector('#manual').addEventListener('click', () => {
    manualForm(pendingEl, (food) => { pending = { kind: 'food', item: addFood(food) }; showPending(); });
  });

  const bindFavs = () => root.querySelectorAll('#favs .pill').forEach((p) => p.addEventListener('click', () => {
    const f = getFood(p.dataset.fav);
    if (f) { pending = { kind: 'food', item: f }; showPending(); }
  }));
  bindFavs();

  root.querySelectorAll('#addmode .pill').forEach((p) => p.addEventListener('click', () => {
    addMode = p.dataset.mode;
    root.querySelectorAll('#addmode .pill').forEach((x) => x.classList.toggle('on', x.dataset.mode === addMode));
    const foodMode = addMode === 'food';
    root.querySelector('#tool-row').style.display = foodMode ? 'flex' : 'none';
    root.querySelector('#fav-block').innerHTML = foodMode ? favRow() : '';
    bindFavs();
    q.value = '';
    q.placeholder = foodMode ? 'Lebensmittel suchen (z. B. banana, lentils)' : 'Rezept suchen …';
    pending = null; pendingEl.innerHTML = '';
    renderResults();
  }));

  root.querySelector('#copy-go')?.addEventListener('click', () => {
    const from = root.querySelector('#copy-from').value;
    if (!from) return;
    const n = copyDayMeals(from, key);
    if (n > 0) renderFood(root, ctx);
    else root.querySelector('#copy-msg').textContent = 'Keine Mahlzeiten an diesem Tag.';
  });

  q.addEventListener('input', renderResults);
  if (addMode === 'rezept') renderResults();
}

function recipePerServing(r) {
  const { totals } = recipeTotals(r);
  const s = r.servings || 1;
  return `~${round(totals.kcal / s)} kcal/Portion`;
}

function favRow() {
  const favs = getFavorites().map((id) => getFood(id)).filter(Boolean);
  if (!favs.length) return '';
  return `<label>Favoriten (tippen zum Hinzufügen)</label><div id="favs">${favs.map((f) => `<span class="pill" data-fav="${f.id}">${f.name}</span>`).join('')}</div>`;
}
function prevDay(key) { return todayKey(new Date(new Date(key + 'T12:00:00').getTime() - 86400000)); }

export function manualForm(container, onSaved) {
  container.innerHTML = `
    <hr class="sep" />
    <h3>Neues Lebensmittel – Werte pro 100 g</h3>
    <label>Name</label><input id="mf-name" placeholder="z. B. Migros Bircher Müesli" />
    <div class="grid2">${MACROS.map((m) => `<div><label>${m.label} (${m.unit})</label><input data-mk="${m.key}" type="number" inputmode="decimal" /></div>`).join('')}</div>
    <details style="margin-top:10px;">
      <summary class="btn secondary small">Aminosäuren & Mikros (optional)</summary>
      <h3>Aminosäuren (mg)</h3>
      <div class="grid2">${AA.map((a) => `<div><label>${a.label}</label><input data-ak="${a.key}" type="number" inputmode="decimal" /></div>`).join('')}</div>
      <h3>Mikronährstoffe</h3>
      <div class="grid2">${MICRO.map((m) => `<div><label>${m.label} (${m.unit})</label><input data-mck="${m.key}" type="number" inputmode="decimal" /></div>`).join('')}</div>
    </details>
    <button class="btn" id="mf-save">Speichern & hinzufügen</button>
    <button class="btn secondary" id="mf-cancel">Abbrechen</button>
  `;
  container.querySelector('#mf-save').addEventListener('click', () => {
    const name = container.querySelector('#mf-name').value.trim();
    if (!name) { container.querySelector('#mf-name').focus(); return; }
    const per100 = { aa: {}, micro: {} };
    container.querySelectorAll('[data-mk]').forEach((i) => { if (i.value) per100[i.dataset.mk] = parseFloat(i.value); });
    container.querySelectorAll('[data-ak]').forEach((i) => { if (i.value) per100.aa[i.dataset.ak] = parseFloat(i.value); });
    container.querySelectorAll('[data-mck]').forEach((i) => { if (i.value) per100.micro[i.dataset.mck] = parseFloat(i.value); });
    onSaved({ name, source: 'manuell erfasst', per100 });
  });
  container.querySelector('#mf-cancel').addEventListener('click', () => { container.innerHTML = ''; });
}

function resultRow(name, sub, pick) {
  return `<div class="search-result">
    <div class="info"><div>${name}</div><div class="sub">${sub}</div></div>
    <button class="btn small" data-pick="${pick}">+</button>
  </div>`;
}
function kcalLabel(f) { return `${round(f.per100.kcal || 0)} kcal · ${round(f.per100.protein || 0, 1)} g Protein /100g`; }

function bar(label, value, target, unit, decimals = 0, isLimit = false) {
  const p = pct(value, target);
  // Standard rosa; Limit-Werte (z. B. Zucker) gelb ab 80 %, rot über 100 %.
  let cls = '';
  if (isLimit) cls = p > 100 ? 'over' : p > 80 ? 'warn' : '';
  return `<div class="nutrient">
    <div class="top"><span>${label}${isLimit ? ' (max)' : ''}</span><span class="val">${round(value,decimals)} / ${round(target,decimals)} ${unit} · ${p}%</span></div>
    <div class="bar"><span class="${cls}" style="width:${Math.min(p,100)}%"></span></div>
  </div>`;
}

function resolveNutrient(path, t, tg) {
  if (path.startsWith('aa.')) { const k = path.slice(3); const a = AA.find((x) => x.key === k); return { label: a.label, unit: 'mg', value: t.aa[k] || 0, target: tg.aa[k], isLimit: false, dec: 0 }; }
  if (path.startsWith('micro.')) { const k = path.slice(6); const m = MICRO.find((x) => x.key === k); return { label: m.label, unit: m.unit, value: t.micro[k] || 0, target: tg.micro[k], isLimit: LIMIT_KEYS.includes(k), dec: 0 }; }
  const m = MACROS.find((x) => x.key === path); return { label: m.label, unit: m.unit, value: t[path] || 0, target: tg[path], isLimit: LIMIT_KEYS.includes(path), dec: path === 'kcal' ? 0 : 1 };
}

function renderSummary(el, t, tg, profile, burn = 0) {
  const focusHtml = focusNutrients(profile).map((p) => { const r = resolveNutrient(p, t, tg); return bar(r.label, r.value, r.target, r.unit, r.dec, r.isLimit); }).join('');
  const aaHtml = AA.map((a) => kvPct(a.label, t.aa[a.key], tg.aa[a.key])).join('');
  const microHtml = SHOWN_MICRO.map((k) => {
    const m = MICRO.find((x) => x.key === k);
    return kvPct(m.label, t.micro[k] || 0, tg.micro[k], LIMIT_KEYS.includes(k));
  }).join('');
  const fatHtml = FAT_PARTS.map((fp) => {
    const v = t[fp.key] || 0;
    const color = fp.tone === 'ok' ? 'var(--ok)' : fp.tone === 'warn' ? 'var(--warn)' : 'var(--bad)';
    return `<div class="kv"><span class="name">${fp.label}</span><span style="color:${color}">${round(v,1)} g</span></div>`;
  }).join('');

  el.innerHTML = `
    <div class="focus">
      <div class="focus-title">Dein Ziel · ${goalInfo(profile).label}</div>
      ${focusHtml}
    </div>
    <h2>Tagessummen</h2>
    ${bar('Energie', t.kcal, tg.kcal + burn, 'kcal')}
    ${burn > 0 ? `<div class="muted" style="margin:-2px 0 10px;">Ziel ${round(tg.kcal)} + ~${burn} kcal Sport → verfügbar ${round(tg.kcal + burn)} kcal</div>` : ''}
    ${bar('Protein', t.protein, tg.protein, 'g', 1)}
    ${bar('Ballaststoffe', t.fiber, tg.fiber, 'g', 1)}
    ${bar('Omega-3 (EPA+DHA)', t.omega3, tg.omega3, 'mg')}
    <h3>Fette (gesamt ${round(t.fat,1)} g)</h3>
    ${fatHtml}
    ${bar('Zucker', t.sugar, tg.sugar, 'g', 1, true)}
    <h3>Essenzielle Aminosäuren</h3>
    <div class="grid2">${aaHtml}</div>
    <h3>Mikronährstoffe</h3>
    <div class="grid2">${microHtml}</div>
  `;
}

function kvPct(label, value, target, isLimit = false) {
  const p = pct(value, target);
  let color = 'var(--text-dim)';
  if (isLimit) color = p > 100 ? 'var(--bad)' : 'var(--ok)';
  else color = p >= 90 ? 'var(--ok)' : p >= 60 ? 'var(--warn)' : 'var(--text-dim)';
  return `<div class="kv"><span class="name">${label}</span><span style="color:${color}">${p}%</span></div>`;
}

function renderEntries(el, day, key, ctx) {
  if (!day.meals.length) { el.innerHTML = '<h2>Mahlzeiten</h2><div class="empty">Noch nichts erfasst.</div>'; return; }
  let html = '<h2>Mahlzeiten</h2>';
  for (const [type, label] of MEAL_TYPES) {
    const items = day.meals.filter((m) => m.type === type);
    if (!items.length) continue;
    html += `<div class="meal-group-title">${label}</div>`;
    for (const m of items) {
      const info = entryLabel(m);
      const n = entryNutrients(m);
      html += `<div class="entry">
        <div><div>${info.name}${info.isRecipe ? '<span class="tag-recipe">Rezept</span>' : ''}</div>
        <div class="meta">${info.amount} · ${round(n.kcal)} kcal · ${round(n.protein,1)} g P</div></div>
        <div class="actions"><button class="edit" data-id="${m.id}" data-rec="${info.isRecipe?1:0}">✎</button><button class="del" data-id="${m.id}">✕</button></div>
      </div>`;
    }
  }
  el.innerHTML = html;
  el.querySelectorAll('.del').forEach((b) => b.addEventListener('click', () => { removeMeal(key, b.dataset.id); ctx.rerender(); }));
  el.querySelectorAll('.edit').forEach((b) => b.addEventListener('click', () => {
    const isRec = b.dataset.rec === '1';
    const cur = day.meals.find((m) => m.id === b.dataset.id);
    const val = prompt(isRec ? 'Portionen:' : 'Menge in g/ml:', isRec ? cur.servings : cur.grams);
    const num = parseFloat(val);
    if (num && num > 0) { updateMeal(key, b.dataset.id, isRec ? { servings: num } : { grams: num, portionLabel: null, count: null }); ctx.rerender(); }
  }));
}
