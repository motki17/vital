// Ansicht "Körper": Schlaf, Sport/Bewegung und Befinden (psychisch/physisch/viszeral).
import { getState, getDay, setSleep, addExercise, removeExercise } from '../db.js';
import { getSelectedDate } from '../session.js';
import { exerciseKcal } from '../activity.js';

const SPORT_TYPES = ['Spazieren','Joggen','Radfahren','Krafttraining','Yoga','Schwimmen','HIIT','Tanzen','Wandern','Sonstiges'];
const INTENSITY = [['leicht','Leicht'],['mittel','Mittel'],['intensiv','Intensiv']];

function durationMin(bed, wake) {
  if (!bed || !wake) return null;
  const [bh, bm] = bed.split(':').map(Number);
  const [wh, wm] = wake.split(':').map(Number);
  let d = (wh * 60 + wm) - (bh * 60 + bm);
  if (d <= 0) d += 24 * 60;
  return d;
}
const fmt = (min) => min == null ? '–' : `${Math.floor(min/60)} h ${min%60} min`;

export function renderBody(root, ctx) {
  const key = getSelectedDate();
  const day = getDay(key);
  const s = day.sleep || {};
  root.innerHTML = `
    <div class="card">
      <h2>Schlaf</h2>
      <div class="row">
        <div><label>Zubettgehen</label><input id="bed" type="time" value="${s.bed || '23:00'}" /></div>
        <div><label>Aufstehen</label><input id="wake" type="time" value="${s.wake || '07:00'}" /></div>
      </div>
      <div class="center" style="margin:14px 0;"><div class="big-num" id="dur">${fmt(s.durationMin)}</div><div class="muted">Schlafdauer</div></div>
      <label>Qualität</label>
      <div class="seg" id="quality">${[1,2,3,4,5].map((n) => `<span class="pill ${s.quality===n?'on':''}" data-q="${n}">${n}</span>`).join('')}</div>
      <label>Notizen</label>
      <textarea id="sleep-notes" rows="2" placeholder="Aufwachen, Träume, Koffein …">${s.notes || ''}</textarea>
      <button class="btn" id="save-sleep">Schlaf speichern</button>
    </div>

    <div class="card">
      <h2>Sport &amp; Bewegung</h2>
      <div id="ex-list"></div>
      <label>Art</label>
      <select id="ex-type">${SPORT_TYPES.map((t) => `<option>${t}</option>`).join('')}</select>
      <div id="ex-custom-wrap" style="display:none;"><label>Was hast du gemacht?</label><input id="ex-custom" type="text" placeholder="z. B. Klettern, Reiten, Pilates" /></div>
      <div class="row">
        <div><label>Dauer (min)</label><input id="ex-min" type="number" inputmode="numeric" value="30" min="0" /></div>
      </div>
      <label>Intensität</label>
      <div class="seg" id="ex-int">${INTENSITY.map(([v,l],i) => `<span class="pill ${i===1?'on':''}" data-int="${v}">${l}</span>`).join('')}</div>
      <label>Notiz</label>
      <input id="ex-note" type="text" placeholder="optional" />
      <div id="ex-prev" class="muted" style="margin-top:8px;"></div>
      <button class="btn" id="add-ex">Bewegung hinzufügen</button>
    </div>
  `;

  // Schlaf
  const bed = root.querySelector('#bed'), wake = root.querySelector('#wake'), durEl = root.querySelector('#dur');
  const updDur = () => (durEl.textContent = fmt(durationMin(bed.value, wake.value)));
  bed.addEventListener('input', updDur); wake.addEventListener('input', updDur);
  let quality = s.quality || null;
  segPick(root, '#quality', 'q', (v) => (quality = v));
  root.querySelector('#save-sleep').addEventListener('click', (e) => {
    setSleep(key, { bed: bed.value, wake: wake.value, durationMin: durationMin(bed.value, wake.value), quality, notes: root.querySelector('#sleep-notes').value });
    flash(e.target, 'Schlaf speichern');
  });

  // Sport-Liste
  const exList = root.querySelector('#ex-list');
  const weight = getState().profile.weightKg;
  const renderEx = () => {
    if (!day.exercise.length) { exList.innerHTML = '<p class="muted">Heute noch keine Bewegung erfasst.</p>'; return; }
    const total = day.exercise.reduce((a, e) => a + exerciseKcal(e, weight), 0);
    exList.innerHTML = day.exercise.map((e) => `<div class="entry">
      <div><div>${e.type}</div><div class="meta">${e.min} min · ${e.intensity} · ~${exerciseKcal(e, weight)} kcal${e.note ? ' · ' + e.note : ''}</div></div>
      <div class="actions"><button class="del" data-id="${e.id}">✕</button></div></div>`).join('')
      + `<div class="kv" style="margin-top:10px;"><span class="name">Heute verbrannt (Schätzung)</span><span><strong>~${total} kcal</strong></span></div>`
      + (weight ? '' : '<div class="muted" style="margin-top:4px;">Für genauere Schätzung Gewicht im Profil eintragen.</div>');
    exList.querySelectorAll('.del').forEach((b) => b.addEventListener('click', () => { removeExercise(key, b.dataset.id); renderEx(); }));
  };
  renderEx();
  let intensity = 'mittel';
  const exType = root.querySelector('#ex-type');
  const exCustomWrap = root.querySelector('#ex-custom-wrap');
  const exCustom = root.querySelector('#ex-custom');
  const exMin = root.querySelector('#ex-min');
  const exPrev = root.querySelector('#ex-prev');
  const effectiveType = () => (exType.value === 'Sonstiges' && exCustom.value.trim()) ? exCustom.value.trim() : exType.value;
  const updatePrev = () => {
    const min = parseInt(exMin.value, 10) || 0;
    const kcal = exerciseKcal({ type: effectiveType(), min, intensity }, weight);
    exPrev.textContent = min > 0 ? `Geschätzter Verbrauch: ~${kcal} kcal` : '';
  };
  exType.addEventListener('change', () => { exCustomWrap.style.display = exType.value === 'Sonstiges' ? 'block' : 'none'; updatePrev(); });
  exCustom.addEventListener('input', updatePrev);
  exMin.addEventListener('input', updatePrev);
  segPick(root, '#ex-int', 'int', (v) => { intensity = v; updatePrev(); });
  updatePrev();
  root.querySelector('#add-ex').addEventListener('click', () => {
    const min = parseInt(exMin.value, 10);
    if (!min || min <= 0) return;
    addExercise(key, { type: effectiveType(), min, intensity, note: root.querySelector('#ex-note').value });
    root.querySelector('#ex-note').value = ''; exCustom.value = '';
    renderEx();
  });
}

function segPick(root, sel, attr, cb) {
  const grp = root.querySelector(sel);
  grp.querySelectorAll('.pill').forEach((p) => p.addEventListener('click', () => {
    const v = isNaN(p.dataset[attr]) ? p.dataset[attr] : Number(p.dataset[attr]);
    grp.querySelectorAll('.pill').forEach((x) => x.classList.remove('on'));
    p.classList.add('on'); cb(v);
  }));
}
function flash(btn, label) { btn.textContent = '✓ Gespeichert'; setTimeout(() => (btn.textContent = label), 1200); }
