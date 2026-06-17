// Ansicht "Wissen": belegte, nach Evidenz einsortierte Ernährungs-Tipps. Quelle: data/wissen.json.
let cache = null;
let topicFilter = 'alle';
let term = '';

const TOPICS = [
  ['alle', 'Alle'], ['mikrobiom', 'Mikrobiom & Darm'], ['verdauung', 'Verdauung & Blähungen'],
  ['langlebigkeit', 'Langlebigkeit'], ['muskel', 'Muskelaufbau'], ['haut', 'Hautgesundheit'],
  ['gelenke', 'Gelenke'], ['haare', 'Haare'], ['stoffwechsel', 'Stoffwechsel'], ['allgemein', 'Allgemein']
];
const EV = {
  stark:   ['Starke Evidenz', 'ev-stark'],
  moderat: ['Moderate Evidenz', 'ev-moderat'],
  schwach: ['Schwach / umstritten', 'ev-schwach'],
  hype:    ['Überschätzt', 'ev-hype']
};

// Erlaubt anderen Ansichten, die Wissensbasis gefiltert zu öffnen (z. B. aus Empfehlungen).
export function setWissenFilter(topic) { topicFilter = topic || 'alle'; term = ''; }

export async function renderWissen(root) {
  if (!cache) {
    root.innerHTML = '<div class="spinner">Lade Wissensbasis …</div>';
    try { cache = await (await fetch('data/wissen.json')).json(); }
    catch (e) { root.innerHTML = '<div class="warnbox">Wissensbasis konnte nicht geladen werden.</div>'; return; }
  }
  draw(root);
}

function draw(root) {
  root.innerHTML = `
    <div class="card">
      <input id="w-q" type="search" placeholder="Wissen durchsuchen …" value="${term}" autocomplete="off" />
      <div id="w-topics" style="margin-top:10px;">
        ${TOPICS.map(([k, l]) => `<span class="pill ${k === topicFilter ? 'on' : ''}" data-t="${k}">${l}</span>`).join('')}
      </div>
    </div>
    <div id="w-list"></div>
    <p class="muted">Nach Evidenzstärke eingeordnet — von <strong>starker</strong> Studienlage bis <strong>überschätzt</strong>. Keine Heilversprechen; bei Beschwerden ärztlich abklären.</p>
    <div class="card">
      <h2>Eigene Frage recherchieren</h2>
      <input id="w-ext" type="search" placeholder="z. B. Magnesium und Schlaf" autocomplete="off" />
      <div class="row">
        <button class="btn secondary" id="w-pubmed">Studien (PubMed)</button>
        <button class="btn ghost" id="w-web">Web-Suche</button>
      </div>
      <p class="muted">Öffnet eine externe Suche im Browser.</p>
    </div>
  `;
  renderList(root);
  root.querySelectorAll('#w-topics .pill').forEach((p) => p.addEventListener('click', () => { topicFilter = p.dataset.t; draw(root); }));
  const q = root.querySelector('#w-q');
  q.addEventListener('input', () => { term = q.value; renderList(root); });
  const ext = root.querySelector('#w-ext');
  const openSearch = (base) => { const v = ext.value.trim(); if (v) window.open(base + encodeURIComponent(v), '_blank', 'noopener'); };
  root.querySelector('#w-pubmed').addEventListener('click', () => openSearch('https://pubmed.ncbi.nlm.nih.gov/?term='));
  root.querySelector('#w-web').addEventListener('click', () => openSearch('https://www.google.com/search?q='));
}

function renderList(root) {
  const el = root.querySelector('#w-list');
  const t = term.trim().toLowerCase();
  const cards = cache.filter((c) =>
    (topicFilter === 'alle' || c.topics.includes(topicFilter)) &&
    (!t || `${c.title} ${c.summary} ${c.how}`.toLowerCase().includes(t))
  );
  if (!cards.length) { el.innerHTML = '<div class="empty">Kein Treffer.</div>'; return; }
  el.innerHTML = cards.map((c) => {
    const ev = EV[c.evidence] || EV.moderat;
    const src = c.source.url
      ? `<a href="${c.source.url}" target="_blank" rel="noopener">${c.source.text}</a>`
      : c.source.text;
    return `<details class="card wcard">
      <summary><span class="wtitle">${c.title}</span><span class="ev ${ev[1]}">${ev[0]}</span></summary>
      <div class="body">${c.summary}
        <div class="how"><strong>Umsetzung:</strong> ${c.how}</div>
        <div class="src">Quelle: ${src}</div>
      </div>
    </details>`;
  }).join('');
}
