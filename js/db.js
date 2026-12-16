import { DEFAULT_PLAN, DEFAULT_NUTRIENTS, uuid } from './utils.js';

const DB_NAME = 'fitapp-pwa-db';
const DB_VERSION = 1;

let dbPromise = null;

function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB non disponibile in questo browser.'));
      return;
    }
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        dbPromise = null;
        reject(new Error('Timeout apertura database locale (IndexedDB).'));
      }
    }, 5000);

    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (event) => {
      const db = event.target.result;
      if (!db.objectStoreNames.contains('plan')) {
        db.createObjectStore('plan', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('pantry')) {
        const pantry = db.createObjectStore('pantry', { keyPath: 'id' });
        pantry.createIndex('by_name', 'nameLower', { unique: false });
        pantry.createIndex('by_barcode', 'barcode', { unique: false });
      }
      if (!db.objectStoreNames.contains('meals')) {
        const meals = db.createObjectStore('meals', { keyPath: 'id' });
        meals.createIndex('by_date', 'date', { unique: false });
      }
      if (!db.objectStoreNames.contains('biometrics')) {
        const bio = db.createObjectStore('biometrics', { keyPath: 'measured_at' });
        bio.createIndex('by_date', 'date', { unique: false });
      }
      if (!db.objectStoreNames.contains('settings')) {
        db.createObjectStore('settings', { keyPath: 'key' });
      }
    };
    req.onblocked = () => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        dbPromise = null;
        reject(new Error('Database bloccato da un\'altra scheda di FitApp.'));
      }
    };
    req.onsuccess = () => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        resolve(req.result);
      }
    };
    req.onerror = () => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        dbPromise = null;
        reject(req.error || new Error('Errore apertura IndexedDB'));
      }
    };
  });
  return dbPromise;
}

function reqToPromise(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function withStore(storeName, mode, fn) {
  const db = await openDB();
  const tx = db.transaction(storeName, mode);
  const store = tx.objectStore(storeName);

  const txDone = new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Errore transazione IndexedDB'));
    tx.onabort = () => reject(tx.error || new Error('Transazione annullata'));
  });

  const result = await fn(store, tx);
  await txDone;
  return result;
}

/* ---------- Settings & Profile ---------- */

export async function getSetting(key, defaultValue = null) {
  const row = await withStore('settings', 'readonly', (s) => reqToPromise(s.get(key)));
  return row ? row.value : defaultValue;
}

export async function setSetting(key, value) {
  await withStore('settings', 'readwrite', (s) => reqToPromise(s.put({ key, value })));
}

export async function getProfile() {
  const profile = await getSetting('profile', { name: '' });
  return { name: String(profile?.name || '').trim() };
}

export async function saveProfile(profile) {
  const name = String(profile?.name || '').trim();
  if (!name) throw new Error('Il nome è obbligatorio');
  await setSetting('profile', { name });
  return { name };
}

export async function getTheme() {
  return getSetting('theme', 'auto');
}

export async function saveTheme(theme) {
  const valid = ['auto', 'light', 'dark'].includes(theme) ? theme : 'auto';
  await setSetting('theme', valid);
  return valid;
}

/* ---------- Plan ---------- */

function normalizePlan(plan) {
  const base = plan || DEFAULT_PLAN;
  const byKey = new Map((base.nutrients || []).map((n) => [n.key, n]));
  // Keep strictly the classic nutrition-table macronutrients
  const nutrients = DEFAULT_NUTRIENTS.map((def) => {
    const saved = byKey.get(def.key);
    return {
      ...def,
      min: saved?.min ?? def.min,
      target: saved?.target ?? def.target,
      max: saved?.max ?? def.max,
      enabled: saved?.enabled !== undefined ? Boolean(saved.enabled) : def.enabled,
    };
  });
  return {
    id: 'default',
    calories: {
      min: base.calories?.min ?? DEFAULT_PLAN.calories.min,
      target: base.calories?.target ?? DEFAULT_PLAN.calories.target,
      max: base.calories?.max ?? DEFAULT_PLAN.calories.max,
      unit: 'kcal',
    },
    nutrients,
    updatedAt: base.updatedAt || Date.now(),
  };
}

export async function getPlan() {
  const saved = await withStore('plan', 'readonly', (s) => reqToPromise(s.get('default')));
  if (!saved) {
    const fresh = normalizePlan(DEFAULT_PLAN);
    await withStore('plan', 'readwrite', (s) => reqToPromise(s.put(fresh)));
    return fresh;
  }
  return normalizePlan(saved);
}

export async function savePlan(plan) {
  const clean = normalizePlan({ ...plan, updatedAt: Date.now() });
  await withStore('plan', 'readwrite', (s) => reqToPromise(s.put(clean)));
  return clean;
}

/* ---------- Pantry ---------- */

export async function getPantry() {
  const items = await withStore('pantry', 'readonly', (s) => reqToPromise(s.getAll()));
  return (items || []).sort((a, b) => (a.name || '').localeCompare(b.name || '', 'it'));
}

export async function getPantryItem(id) {
  return withStore('pantry', 'readonly', (s) => reqToPromise(s.get(id)));
}

export async function savePantryItem(item) {
  const now = Date.now();
  const clean = {
    id: item.id || uuid(),
    name: String(item.name || '').trim(),
    nameLower: String(item.name || '').trim().toLowerCase(),
    brand: String(item.brand || '').trim(),
    barcode: String(item.barcode || '').trim(),
    source: item.source || 'manual',
    unit: item.unit === 'ml' ? 'ml' : 'g',
    servingLabel: String(item.servingLabel || '').trim(),
    servingSize: item.servingSize ? Number(item.servingSize) : null,
    per100: {
      calories: Number(item.per100?.calories) || 0,
      fat: Number(item.per100?.fat) || 0,
      saturatedFat: Number(item.per100?.saturatedFat) || 0,
      carbs: Number(item.per100?.carbs) || 0,
      sugars: Number(item.per100?.sugars) || 0,
      fiber: Number(item.per100?.fiber) || 0,
      protein: Number(item.per100?.protein) || 0,
      salt: Number(item.per100?.salt) || 0,
    },
    createdAt: item.createdAt || now,
    updatedAt: now,
  };
  if (!clean.name) throw new Error('Il nome dell\'alimento è obbligatorio');
  await withStore('pantry', 'readwrite', (s) => reqToPromise(s.put(clean)));
  return clean;
}

export async function deletePantryItem(id) {
  await withStore('pantry', 'readwrite', (s) => reqToPromise(s.delete(id)));
}

/* ---------- Meals ---------- */

export async function getMealsByDate(dateISO) {
  const rows = await withStore('meals', 'readonly', (s) =>
    reqToPromise(s.index('by_date').getAll(dateISO))
  );
  return (rows || []).sort((a, b) => (a.time || '').localeCompare(b.time || ''));
}

export async function getAllMeals() {
  return withStore('meals', 'readonly', (s) => reqToPromise(s.getAll()));
}

export async function saveMeal(meal) {
  const now = Date.now();
  const clean = {
    id: meal.id || uuid(),
    date: meal.date,
    category: meal.category || 'lunch',
    time: meal.time || '12:00',
    notes: String(meal.notes || '').trim(),
    items: (meal.items || []).map((it) => ({
      foodId: it.foodId || null,
      name: String(it.name || '').trim(),
      unit: it.unit === 'ml' ? 'ml' : 'g',
      quantity: Number(it.quantity) || 0,
      per100: {
        calories: Number(it.per100?.calories) || 0,
        fat: Number(it.per100?.fat) || 0,
        saturatedFat: Number(it.per100?.saturatedFat) || 0,
        carbs: Number(it.per100?.carbs) || 0,
        sugars: Number(it.per100?.sugars) || 0,
        fiber: Number(it.per100?.fiber) || 0,
        protein: Number(it.per100?.protein) || 0,
        salt: Number(it.per100?.salt) || 0,
      },
    })),
    createdAt: meal.createdAt || now,
    updatedAt: now,
  };
  await withStore('meals', 'readwrite', (s) => reqToPromise(s.put(clean)));
  return clean;
}

export async function deleteMeal(id) {
  await withStore('meals', 'readwrite', (s) => reqToPromise(s.delete(id)));
}

/* ---------- Biometrics (Fitdays) ---------- */

export async function getAllBiometrics() {
  const rows = await withStore('biometrics', 'readonly', (s) => reqToPromise(s.getAll()));
  return (rows || []).sort((a, b) => (a.measured_at || '').localeCompare(b.measured_at || ''));
}

export async function getLatestBiometric() {
  const all = await getAllBiometrics();
  return all.length ? all[all.length - 1] : null;
}

export async function upsertBiometrics(records) {
  const existing = await getAllBiometrics();
  const existingKeys = new Set(existing.map((r) => r.measured_at));
  let inserted = 0;
  let updated = 0;

  await withStore('biometrics', 'readwrite', (store) => {
    for (const rec of records) {
      if (!rec.measured_at) continue;
      if (existingKeys.has(rec.measured_at)) {
        updated += 1;
      } else {
        inserted += 1;
        existingKeys.add(rec.measured_at);
      }
      store.put(rec);
    }
  });

  return { inserted, updated, total: existingKeys.size };
}

export async function deleteBiometric(measuredAt) {
  await withStore('biometrics', 'readwrite', (s) => reqToPromise(s.delete(measuredAt)));
}

export async function clearBiometrics() {
  await withStore('biometrics', 'readwrite', (s) => reqToPromise(s.clear()));
}

/* ---------- Backup Export / Import ---------- */

export async function exportData() {
  const [plan, pantry, meals, biometrics, profile, theme] = await Promise.all([
    getPlan(),
    getPantry(),
    getAllMeals(),
    getAllBiometrics(),
    getProfile(),
    getTheme(),
  ]);
  return {
    app: 'FitApp',
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    settings: { profile, theme },
    plan,
    pantry,
    meals,
    biometrics,
  };
}

export async function importData(payload, mode = 'merge') {
  if (!payload || typeof payload !== 'object' || payload.app !== 'FitApp') {
    throw new Error('File backup non valido (formato FitApp non riconosciuto)');
  }
  const db = await openDB();
  const storeNames = ['plan', 'pantry', 'meals', 'biometrics', 'settings'];

  await new Promise((resolve, reject) => {
    const tx = db.transaction(storeNames, 'readwrite');
    if (mode === 'replace') {
      for (const name of storeNames) {
        tx.objectStore(name).clear();
      }
    }

    if (payload.plan) {
      tx.objectStore('plan').put(normalizePlan(payload.plan));
    }
    if (Array.isArray(payload.pantry)) {
      const ps = tx.objectStore('pantry');
      for (const item of payload.pantry) {
        if (item && item.id && item.name) {
          ps.put({ ...item, nameLower: String(item.name).toLowerCase() });
        }
      }
    }
    if (Array.isArray(payload.meals)) {
      const ms = tx.objectStore('meals');
      for (const meal of payload.meals) {
        if (meal && meal.id && meal.date) ms.put(meal);
      }
    }
    if (Array.isArray(payload.biometrics)) {
      const bs = tx.objectStore('biometrics');
      for (const bio of payload.biometrics) {
        if (bio && bio.measured_at) bs.put(bio);
      }
    }
    if (payload.settings) {
      const ss = tx.objectStore('settings');
      if (payload.settings.profile?.name) {
        ss.put({ key: 'profile', value: { name: String(payload.settings.profile.name).trim() } });
      }
      if (payload.settings.theme) {
        ss.put({ key: 'theme', value: payload.settings.theme });
      }
    }

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function resetAllData() {
  const db = await openDB();
  const storeNames = ['plan', 'pantry', 'meals', 'biometrics', 'settings'];
  await new Promise((resolve, reject) => {
    const tx = db.transaction(storeNames, 'readwrite');
    for (const name of storeNames) {
      tx.objectStore(name).clear();
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
