import {
  exportData,
  getProfile,
  getTheme,
  importData,
  resetAllData,
  saveProfile,
  saveTheme,
} from '../db.js';
import {
  escapeHtml,
  getTodayISO,
  showToast,
} from '../utils.js';

export async function renderProfile(container, { appVersion = '1.2.0', onProfileUpdated, onThemeChanged, getInstallPrompt, triggerInstall, checkForUpdates }) {
  const [profile, theme] = await Promise.all([
    getProfile(),
    getTheme(),
  ]);

  const canInstall = Boolean(getInstallPrompt && getInstallPrompt());
  const swActive = 'serviceWorker' in navigator && Boolean(navigator.serviceWorker.controller);

  container.innerHTML = `
    <div>
      <h1 style="margin:0; font-size:1.25rem;">Scheda personale</h1>
      <p class="muted" style="margin:2px 0 0;">Profilo, tema, backup JSON e stato PWA</p>
    </div>

    <section class="card">
      <div class="card-header">
        <div>
          <h2 class="card-title">Dati personali</h2>
          <p class="card-subtitle">Il nome è obbligatorio e viene visualizzato in alto nella prima pagina</p>
        </div>
      </div>
      <form id="profile-name-form" class="input-row">
        <input type="text" id="profile-name-input" required placeholder="Inserisci il tuo nome" value="${escapeHtml(profile.name)}">
        <button type="submit" class="btn btn-primary">Salva</button>
      </form>
    </section>

    <section class="card row-between">
      <div>
        <h2 class="card-title">Dati biometrici Fitdays</h2>
        <p class="card-subtitle">Importazione e grafici settimanali sono nella scheda dedicata</p>
      </div>
      <a href="#/biometrics" class="btn btn-primary btn-sm">Apri Biometria</a>
    </section>

    <section class="card stack">
      <h2 class="card-title">Aspetto</h2>
      <div class="segmented" id="theme-selector">
        <button type="button" class="${theme === 'auto' ? 'active' : ''}" data-theme-val="auto">Sistema</button>
        <button type="button" class="${theme === 'light' ? 'active' : ''}" data-theme-val="light">Chiaro</button>
        <button type="button" class="${theme === 'dark' ? 'active' : ''}" data-theme-val="dark">Scuro</button>
      </div>
    </section>

    <section class="card stack">
      <div>
        <h2 class="card-title">Backup locale (JSON)</h2>
        <p class="card-subtitle">Esporta o ripristina profilo, piano alimentare, dispensa, pasti e biometria</p>
      </div>
      <div class="row-between">
        <button type="button" class="btn btn-primary" id="btn-export-json">Esporta Backup JSON</button>
        <div style="display:flex; gap:6px; align-items:center;">
          <select id="import-mode" style="padding:8px; border-radius:9px; border:1px solid var(--border); background:var(--surface); color:var(--text);">
            <option value="merge">Unisci (Merge)</option>
            <option value="replace">Sostituisci tutto</option>
          </select>
          <label class="btn" for="import-json-input" style="cursor:pointer;">Importa JSON</label>
          <input type="file" id="import-json-input" accept=".json,application/json" class="hidden">
        </div>
      </div>
      <div>
        <button type="button" class="btn btn-danger btn-sm" id="btn-reset-all">Cancella tutti i dati</button>
      </div>
    </section>

    <section class="card stack">
      <div class="row-between">
        <h2 class="card-title">Stato PWA & Aggiornamenti</h2>
        <span class="badge badge-neutral">v${escapeHtml(appVersion)}</span>
      </div>
      <div class="muted">
        Connessione: <strong>${navigator.onLine ? 'Online' : 'Offline'}</strong> ·
        Modalità offline (Service Worker): <strong>${swActive ? 'Attiva' : 'In preparazione'}</strong>
      </div>
      <div>
        <button type="button" class="btn btn-sm" id="btn-check-updates">Controlla aggiornamenti</button>
      </div>
      ${
        canInstall
          ? `<button type="button" class="btn btn-primary" id="profile-install-btn">Installa FitApp sul dispositivo</button>`
          : `<p class="muted" style="margin:0; font-size:0.8rem;">
              Su <strong>Android Chrome</strong>: menu ⋮ → <em>Installa app</em>.<br>
              Su <strong>iPhone / iPad (Safari)</strong>: tocca <em>Condividi</em> → <em>Aggiungi a schermata Home</em>.
            </p>`
      }
    </section>
  `;

  container.querySelector('#profile-name-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const val = container.querySelector('#profile-name-input').value.trim();
    if (!val) {
      showToast('Il nome è obbligatorio.', true);
      return;
    }
    const saved = await saveProfile({ name: val });
    showToast(`Nome salvato: ${saved.name}`);
    if (onProfileUpdated) onProfileUpdated(saved);
  });

  container.querySelectorAll('#theme-selector button').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const next = await saveTheme(btn.dataset.themeVal);
      if (onThemeChanged) onThemeChanged(next);
      renderProfile(container, { appVersion, onProfileUpdated, onThemeChanged, getInstallPrompt, triggerInstall, checkForUpdates });
    });
  });

  container.querySelector('#btn-export-json').addEventListener('click', async () => {
    const data = await exportData();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fitapp-backup-${getTodayISO()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Backup JSON esportato');
  });

  container.querySelector('#import-json-input').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const mode = container.querySelector('#import-mode').value;
    if (mode === 'replace' && !confirm('Sostituire TUTTI i dati attuali con il backup selezionato?')) {
      e.target.value = '';
      return;
    }
    try {
      const text = await file.text();
      const payload = JSON.parse(text);
      await importData(payload, mode);
      showToast('Backup importato con successo');
      const updatedProfile = await getProfile();
      if (onProfileUpdated) onProfileUpdated(updatedProfile);
      const updatedTheme = await getTheme();
      if (onThemeChanged) onThemeChanged(updatedTheme);
      renderProfile(container, { appVersion, onProfileUpdated, onThemeChanged, getInstallPrompt, triggerInstall, checkForUpdates });
    } catch (err) {
      showToast(err.message || 'File backup non valido', true);
    } finally {
      e.target.value = '';
    }
  });

  container.querySelector('#btn-reset-all').addEventListener('click', async () => {
    if (!confirm('Vuoi davvero cancellare TUTTI i dati di FitApp (profilo, piano, dispensa, pasti e biometria)?')) return;
    await resetAllData();
    showToast('Tutti i dati sono stati cancellati');
    location.hash = '#/';
    location.reload();
  });

  const checkBtn = container.querySelector('#btn-check-updates');
  if (checkBtn && checkForUpdates) {
    checkBtn.addEventListener('click', () => checkForUpdates(true));
  }

  const installBtn = container.querySelector('#profile-install-btn');
  if (installBtn && triggerInstall) {
    installBtn.addEventListener('click', triggerInstall);
  }
}
