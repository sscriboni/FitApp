export const MEAL_CATEGORIES = [
  { key: 'breakfast', label: 'Colazione', defaultTime: '08:00' },
  { key: 'morning_snack', label: 'Spuntino mattina', defaultTime: '10:30' },
  { key: 'lunch', label: 'Pranzo', defaultTime: '13:00' },
  { key: 'afternoon_snack', label: 'Merenda', defaultTime: '17:00' },
  { key: 'dinner', label: 'Cena', defaultTime: '20:30' },
  { key: 'other', label: 'Altro', defaultTime: '22:00' },
];

export const DEFAULT_NUTRIENTS = [
  { key: 'fat', label: 'Grassi', unit: 'g', min: 50, target: 65, max: 80, enabled: true },
  { key: 'saturatedFat', label: 'di cui acidi grassi saturi', unit: 'g', subOf: 'fat', min: 0, target: 15, max: 22, enabled: true },
  { key: 'carbs', label: 'Carboidrati', unit: 'g', min: 180, target: 220, max: 260, enabled: true },
  { key: 'sugars', label: 'di cui zuccheri', unit: 'g', subOf: 'carbs', min: 0, target: 30, max: 50, enabled: true },
  { key: 'fiber', label: 'Fibre', unit: 'g', min: 25, target: 30, max: 45, enabled: true },
  { key: 'protein', label: 'Proteine', unit: 'g', min: 100, target: 125, max: 150, enabled: true },
  { key: 'salt', label: 'Sale', unit: 'g', min: 1, target: 4, max: 5, enabled: true },
];

export const DEFAULT_PLAN = {
  id: 'default',
  calories: { min: 1800, target: 2000, max: 2200, unit: 'kcal' },
  nutrients: DEFAULT_NUTRIENTS.map((n) => ({ ...n })),
  updatedAt: Date.now(),
};

export function createEmptyPer100() {
  return {
    calories: 0,
    fat: 0,
    saturatedFat: 0,
    carbs: 0,
    sugars: 0,
    fiber: 0,
    protein: 0,
    salt: 0,
  };
}

export function uuid() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function getTodayISO() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function isValidISODate(str) {
  return typeof str === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(str);
}

export function shiftISODate(iso, deltaDays) {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d + deltaDays);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function formatItalianDate(iso) {
  if (!isValidISODate(iso)) return iso;
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const today = getTodayISO();
  if (iso === today) {
    return 'Oggi, ' + dt.toLocaleDateString('it-IT', { day: 'numeric', month: 'short' });
  }
  if (iso === shiftISODate(today, -1)) {
    return 'Ieri, ' + dt.toLocaleDateString('it-IT', { day: 'numeric', month: 'short' });
  }
  return dt.toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
}

export function formatItalianDateTime(isoDateTime) {
  if (!isoDateTime) return '-';
  const dt = new Date(isoDateTime);
  if (Number.isNaN(dt.getTime())) return isoDateTime;
  return dt.toLocaleDateString('it-IT', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function getCurrentTimeHHMM() {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function toNum(val, fallback = 0) {
  if (val === '' || val === null || val === undefined) return fallback;
  const n = Number(String(val).replace(',', '.'));
  return Number.isFinite(n) ? n : fallback;
}

export function fmtNum(val, decimals = 1) {
  const n = Number(val) || 0;
  if (decimals === 0) return String(Math.round(n));
  const fixed = n.toFixed(decimals);
  return fixed.replace(/\.0+$/, '').replace(/(\.\d*?)0+$/, '$1');
}

export function computeItemNutrition(item) {
  const factor = (Number(item.quantity) || 0) / 100;
  const src = item.per100 || {};
  const out = createEmptyPer100();
  for (const key of Object.keys(out)) {
    out[key] = (Number(src[key]) || 0) * factor;
  }
  return out;
}

export function sumMealsNutrition(meals) {
  const totals = createEmptyPer100();
  for (const meal of meals || []) {
    for (const item of meal.items || []) {
      const part = computeItemNutrition(item);
      for (const key of Object.keys(totals)) {
        totals[key] += part[key];
      }
    }
  }
  return totals;
}

export function evaluateTarget(actual, bounds) {
  const val = Number(actual) || 0;
  const min = Number(bounds.min) || 0;
  const target = Number(bounds.target) || 0;
  const max = Number(bounds.max) || target || min || 1;
  const diffTarget = val - target;

  let status = 'ok';
  let statusLabel = 'Nel range';
  if (val < min) {
    status = 'under';
    statusLabel = 'Sotto min';
  } else if (val > max) {
    status = 'over';
    statusLabel = 'Oltre max';
  }

  const scaleMax = Math.max(max * 1.2, val * 1.05, 1);
  const fillPct = Math.min(100, Math.max(0, (val / scaleMax) * 100));
  const minPct = Math.min(100, Math.max(0, (min / scaleMax) * 100));
  const targetPct = Math.min(100, Math.max(0, (target / scaleMax) * 100));
  const maxPct = Math.min(100, Math.max(0, (max / scaleMax) * 100));

  return {
    actual: val,
    min,
    target,
    max,
    diffTarget,
    status,
    statusLabel,
    fillPct,
    minPct,
    targetPct,
    maxPct,
  };
}

export function showToast(message, isError = false) {
  const root = document.getElementById('toast-root');
  if (!root) return;
  const el = document.createElement('div');
  el.className = `toast${isError ? ' error' : ''}`;
  el.textContent = message;
  root.appendChild(el);
  setTimeout(() => {
    el.remove();
  }, 3200);
}

export function loadScriptOnce(src) {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[data-vendor-src="${src}"]`);
    if (existing) {
      if (existing.dataset.loaded === 'true') {
        resolve();
        return;
      }
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error(`Errore caricamento ${src}`)), { once: true });
      return;
    }
    const s = document.createElement('script');
    s.src = src;
    s.dataset.vendorSrc = src;
    s.onload = () => {
      s.dataset.loaded = 'true';
      resolve();
    };
    s.onerror = () => reject(new Error(`Impossibile caricare la libreria ${src}`));
    document.head.appendChild(s);
  });
}
