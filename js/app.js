// Haupt-Controller: Initialisierung, Tab-Navigation, Datumsleiste.
import { load } from './db.js';
import { getSelectedDate, setSelectedDate, shiftDate, resetToToday, relativeLabel, prettyDate, isToday, isFuture } from './session.js';
import { renderFood } from './views/food.js';
import { renderBody } from './views/body.js';
import { renderCycle } from './views/cycle.js';
import { renderDashboard } from './views/dashboard.js';
import { renderWissen } from './views/wissen.js';
import { renderSettings } from './views/settings.js';

const VIEWS = {
  food: { title: 'Essen', render: renderFood, dayBased: true },
  body: { title: 'Körper', render: renderBody, dayBased: true },
  cycle: { title: 'Zyklus', render: renderCycle, dayBased: false },
  dashboard: { title: 'Trends', render: renderDashboard, dayBased: false },
  wissen: { title: 'Wissen', render: renderWissen, dayBased: false },
  settings: { title: 'Profil', render: renderSettings, dayBased: false }
};

const viewEl = document.getElementById('view');
const titleEl = document.getElementById('header-title');
const dateEl = document.getElementById('header-date');
const dateBar = document.getElementById('datebar');

let current = 'food';

export function navigate(name) {
  current = name;
  const v = VIEWS[name];
  titleEl.textContent = v.title;
  document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t.dataset.view === name));
  renderDateBar(v.dayBased);
  viewEl.innerHTML = '';
  v.render(viewEl, { navigate, rerender: () => navigate(name) });
  window.scrollTo(0, 0);
}

function renderDateBar(dayBased) {
  if (!dayBased) { dateBar.hidden = true; dateBar.innerHTML = ''; return; }
  dateBar.hidden = false;
  const rel = relativeLabel();
  const future = isFuture();
  dateBar.innerHTML = `
    <button id="d-prev" aria-label="Vorheriger Tag">‹</button>
    <button id="d-label">
      <span class="rel">${rel || prettyDate()}</span>
      ${rel ? `<span class="sub">${prettyDate()}</span>` : ''}
      ${future ? '<span class="planning">Planung</span>' : ''}
    </button>
    <button id="d-next" aria-label="Nächster Tag">›</button>
    ${isToday() ? '' : '<button id="d-today" class="today-btn">Heute</button>'}
    <input type="date" id="d-picker" value="${getSelectedDate()}" />
  `;
  dateBar.querySelector('#d-prev').onclick = () => { shiftDate(-1); navigate(current); };
  dateBar.querySelector('#d-next').onclick = () => { shiftDate(1); navigate(current); };
  dateBar.querySelector('#d-today')?.addEventListener('click', () => { resetToToday(); navigate(current); });
  const picker = dateBar.querySelector('#d-picker');
  dateBar.querySelector('#d-label').onclick = () => { if (picker.showPicker) picker.showPicker(); else picker.click(); };
  picker.onchange = () => { if (picker.value) { setSelectedDate(picker.value); navigate(current); } };
}

function initTabs() {
  document.querySelectorAll('.tab').forEach((t) => t.addEventListener('click', () => navigate(t.dataset.view)));
}

async function main() {
  load();
  initTabs();
  dateEl.textContent = new Date().toLocaleDateString('de-CH', { weekday: 'short', day: 'numeric', month: 'short' });
  navigate('food');
  if ('serviceWorker' in navigator) {
    try { await navigator.serviceWorker.register('sw.js'); } catch (e) { /* offline optional */ }
  }
}

main();
