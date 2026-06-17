// Barcode-Scanner über die Kamera (zxing-js vom CDN) + manuelle Nummer-Eingabe.
// Kamera braucht sicheren Kontext -> localhost/HTTPS; auf dem iPhone nach HTTPS-Hosting.
let controls = null;
let overlay = null;

export async function startScan(onCode) {
  if (overlay) return;
  overlay = document.createElement('div');
  overlay.className = 'scan-overlay';
  overlay.innerHTML = `
    <video id="scan-video" playsinline muted></video>
    <div class="scan-frame"></div>
    <p class="scan-hint">Barcode in den Rahmen halten …</p>
    <div id="scan-manual"></div>
    <div class="scan-actions">
      <button class="btn" id="scan-close">Schließen</button>
      <button class="btn secondary" id="scan-type">Nummer eintippen</button>
    </div>
  `;
  document.body.appendChild(overlay);
  const video = overlay.querySelector('#scan-video');
  overlay.querySelector('#scan-close').onclick = stopScan;
  overlay.querySelector('#scan-type').onclick = () => {
    const box = overlay.querySelector('#scan-manual');
    box.innerHTML = `
      <div class="scan-manual-box">
        <input id="scan-code" type="text" inputmode="numeric" placeholder="Barcode-Nummer (Ziffern)" autocomplete="off" />
        <button class="btn" id="scan-go">Suchen</button>
      </div>`;
    const inp = box.querySelector('#scan-code');
    inp.focus();
    box.querySelector('#scan-go').onclick = () => {
      const code = inp.value.trim();
      if (code) { stopScan(); onCode(code); }
    };
  };

  try {
    const mod = await import('https://esm.sh/@zxing/browser@0.1.5');
    const reader = new mod.BrowserMultiFormatReader();
    controls = await reader.decodeFromVideoDevice(undefined, video, (result) => {
      if (result) { const code = result.getText(); stopScan(); onCode(code); }
    });
  } catch (e) {
    // Kamera nicht verfügbar: Overlay offen lassen, damit „Nummer eintippen" nutzbar bleibt.
    const hint = overlay?.querySelector('.scan-hint');
    if (hint) hint.textContent = 'Kamera nicht verfügbar – tippe die Barcode-Nummer ein.';
  }
}

export function stopScan() {
  try { controls?.stop?.(); } catch (e) { /* ignore */ }
  controls = null;
  overlay?.remove();
  overlay = null;
}
