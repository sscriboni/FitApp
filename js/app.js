import { getProfile, getTheme, saveProfile } from './db.js';
import { getTodayISO, isValidISODate, showToast } from './utils.js';
import { renderDashboard } from './ui/dashboard.js';
import { renderPantry } from './ui/pantry.js';
import { renderPlan } from './ui/plan.js';
import { renderHistory } from './ui/history.js';
import { renderBiometrics } from './ui/biometrics.js';
import { renderProfile } from './ui/profile.js';
import { openMealModal } from './ui/meal-modal.js';

export const APP_VERSION = '1.2.0';

const viewEl = document.getElementById('app-view');
const headerUserEl = document.getElementById('header-user-name');
const headerVersionEl = document.getElementById('header-app-version');
const offlineEl = document.getElementById('offline-indicator');
const headerInstallBtn = document.getElementById('header-install-btn');
const updateBanner = document.getElementById('update-banner');
const reloadSwBtn = document.getElementById('btn-reload-sw');
const fabBtn = document.getElementById('fab-add-meal');

let deferredInstallPrompt = null;
let swRegistration = null;
let waitingSW = null;
let isReloadingForSW = false;
let currentDate = getTodayISO();

function applyTheme(theme) {
  if (theme === 'light' || theme === 'dark') {
    document.documentElement.setAttribute('data-theme', theme);
  } else {
    document.documentElement.removeAttribute('data-theme');
  }
}

function updateHeaderName(name) {
  if (headerUserEl) {
    headerUserEl.textContent = name ? `Ciao, ${name}` : '';
  }
}

function updateOnlineUI() {
  if (!offlineEl) return;
  offlineEl.classList.toggle('hidden', navigator.onLine);
}

async function triggerInstall() {
  if (!deferredInstallPrompt) return;
  deferredInstallPrompt.prompt();
  await deferredInstallPrompt.userChoice;
  deferredInstallPrompt = null;
  headerInstallBtn?.classList.add('hidden');
}

function openMandatoryNameModal() {
  return new Promise((resolve) => {
    const modalRoot = document.getElementById('modal-root');
    if (!modalRoot) {
      resolve();
      return;
    }
    modalRoot.innerHTML = `
      <div class="modal-sheet">
        <div class="modal-header">
          <h2>Benvenuto in FitApp</h2>
        </div>
        <form class="modal-body" id="onboarding-name-form">
          <p class="muted" style="margin-top:0;">
            Inserisci il tuo nome per personalizzare la tua scheda personale e la pagina iniziale.
          </p>
          <div class="form-field">
            <label for="onboarding-name-input">Il tuo nome *</label>
            <input type="text" id="onboarding-name-input" required autofocus placeholder="Es. Stefano">
          </div>
          <button type="submit" class="btn btn-primary btn-block">Inizia</button>
        </form>
      </div>
    `;
    modalRoot.classList.remove('hidden');
    modalRoot.onclick = null;

    modalRoot.querySelector('#onboarding-name-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const val = modalRoot.querySelector('#onboarding-name-input').value.trim();
      if (!val) {
        showToast('Inserisci il tuo nome per continuare.', true);
        return;
      }
      const saved = await saveProfile({ name: val });
      updateHeaderName(saved.name);
      modalRoot.classList.add('hidden');
      modalRoot.innerHTML = '';
      resolve(saved);
    });
  });
}

function parseRoute() {
  const hash = location.hash || '#/';
  const clean = hash.replace(/^#/, '');
  if (clean.startsWith('/day/')) {
    const dateStr = clean.slice(5, 15);
    return { route: 'dashboard', date: isValidISODate(dateStr) ? dateStr : getTodayISO() };
  }
  if (clean === '/pantry') return { route: 'pantry' };
  if (clean === '/plan') return { route: 'plan' };
  if (clean === '/history') return { route: 'history' };
  if (clean === '/biometrics') return { route: 'biometrics' };
  if (clean === '/profile') return { route: 'profile' };
  return { route: 'dashboard', date: getTodayISO() };
}

function highlightNav(route) {
  document.querySelectorAll('.bottom-nav .nav-item').forEach((el) => {
    el.classList.toggle('active', el.dataset.route === route);
  });
  const profileBtn = document.getElementById('header-profile-btn');
  if (profileBtn) {
    profileBtn.classList.toggle('active', route === 'profile');
  }
  if (fabBtn) {
    fabBtn.classList.toggle('hidden', route !== 'dashboard' && route !== 'history');
  }
}

window.__FITAPP_BOOTED = true;

async function renderCurrentRoute() {
  try {
    const parsed = parseRoute();
    highlightNav(parsed.route);

    if (parsed.route === 'dashboard') {
      currentDate = parsed.date;
      await renderDashboard(viewEl, currentDate, (nextDate) => {
        currentDate = nextDate;
        location.hash = nextDate === getTodayISO() ? '#/' : `#/day/${nextDate}`;
      });
    } else if (parsed.route === 'pantry') {
      await renderPantry(viewEl);
    } else if (parsed.route === 'plan') {
      await renderPlan(viewEl);
    } else if (parsed.route === 'history') {
      await renderHistory(viewEl);
    } else if (parsed.route === 'biometrics') {
      await renderBiometrics(viewEl);
    } else if (parsed.route === 'profile') {
      await renderProfile(viewEl, {
        appVersion: APP_VERSION,
        onProfileUpdated: (p) => updateHeaderName(p.name),
        onThemeChanged: (t) => applyTheme(t),
        getInstallPrompt: () => deferredInstallPrompt,
        triggerInstall,
        checkForUpdates,
      });
    }
  } catch (err) {
    console.error('Errore rendering vista:', err);
    if (viewEl) {
      viewEl.innerHTML = `
        <div class="card stack">
          <h2 class="card-title">Errore di caricamento</h2>
          <p class="muted">${String(err?.message || err)}</p>
          <button type="button" class="btn btn-primary" onclick="location.reload()">Ricarica</button>
        </div>
      `;
    }
  }
}

function showUpdateBanner(worker) {
  waitingSW = worker;
  updateBanner?.classList.remove('hidden');
}

async function checkForUpdates(manual = false) {
  if (!('serviceWorker' in navigator)) {
    if (manual) showToast('Service Worker non supportato da questo browser.', true);
    return;
  }
  if (!navigator.onLine) {
    if (manual) showToast('Sei offline: impossibile controllare aggiornamenti.', true);
    return;
  }
  try {
    const reg = swRegistration || (await navigator.serviceWorker.getRegistration('./'));
    if (!reg) {
      if (manual) showToast('Service Worker non ancora registrato.');
      return;
    }
    swRegistration = reg;
    await reg.update();
    if (reg.waiting) {
      showUpdateBanner(reg.waiting);
      if (manual) showToast('Nuova versione trovata! Premi "Aggiorna" in alto.');
    } else if (reg.installing) {
      if (manual) showToast('Download nuova versione in corso…');
    } else if (manual) {
      showToast(`FitApp è già aggiornata (v${APP_VERSION}).`);
    }
  } catch (err) {
    if (manual) showToast(`Controllo aggiornamenti fallito: ${err.message || err}`, true);
  }
}

function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (isReloadingForSW) return;
    isReloadingForSW = true;
    location.reload();
  });

  const doRegister = async () => {
    try {
      const reg = await navigator.serviceWorker.register('./sw.js', {
        scope: './',
        updateViaCache: 'none',
      });
      swRegistration = reg;

      if (reg.waiting) {
        showUpdateBanner(reg.waiting);
      }

      reg.addEventListener('updatefound', () => {
        const newWorker = reg.installing;
        if (!newWorker) return;
        newWorker.addEventListener('statechange', () => {
          if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
            showUpdateBanner(newWorker);
          }
        });
      });

      // Proactive update check on startup
      reg.update().catch(() => {});

      // Check for updates when returning to foreground or back online
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          checkForUpdates(false);
        }
      });
      window.addEventListener('online', () => checkForUpdates(false));
      setInterval(() => checkForUpdates(false), 30 * 60 * 1000);
    } catch (err) {
      console.warn('Registrazione Service Worker fallita:', err);
    }
  };
  if (document.readyState === 'complete') {
    doRegister();
  } else {
    window.addEventListener('load', doRegister, { once: true });
  }
}

async function bootstrap() {
  if (headerVersionEl) {
    headerVersionEl.textContent = `v${APP_VERSION}`;
  }
  updateOnlineUI();
  window.addEventListener('online', updateOnlineUI);
  window.addEventListener('offline', updateOnlineUI);

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    headerInstallBtn?.classList.remove('hidden');
  });

  headerInstallBtn?.addEventListener('click', triggerInstall);

  reloadSwBtn?.addEventListener('click', () => {
    if (waitingSW) {
      waitingSW.postMessage({ type: 'SKIP_WAITING' });
    } else {
      location.reload();
    }
  });

  fabBtn?.addEventListener('click', () => {
    openMealModal({
      date: currentDate,
      onSaved: (savedDate) => {
        currentDate = savedDate;
        if (parseRoute().route === 'dashboard') {
          renderCurrentRoute();
        } else {
          location.hash = savedDate === getTodayISO() ? '#/' : `#/day/${savedDate}`;
        }
      },
    });
  });

  try {
    const [theme, profile] = await Promise.all([getTheme(), getProfile()]);
    applyTheme(theme);
    updateHeaderName(profile.name);

    window.addEventListener('hashchange', renderCurrentRoute);
    registerServiceWorker();

    await renderCurrentRoute();

    if (!profile.name) {
      await openMandatoryNameModal();
      await renderCurrentRoute();
    }
  } catch (err) {
    console.error('Errore avvio FitApp:', err);
    if (viewEl) {
      viewEl.innerHTML = `
        <div class="card stack">
          <h2 class="card-title">Impossibile avviare FitApp</h2>
          <p class="muted">${String(err?.message || err)}</p>
          <button type="button" class="btn btn-primary" onclick="location.reload()">Riprova</button>
        </div>
      `;
    }
  }
}

bootstrap();
