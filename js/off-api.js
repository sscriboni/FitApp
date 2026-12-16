function numOrZero(val) {
  const n = Number(val);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : 0;
}

function normalizeOFFProduct(p) {
  if (!p) return null;
  const nut = p.nutriments || {};
  const name =
    p.product_name_it ||
    p.product_name ||
    p.generic_name_it ||
    p.generic_name ||
    '';
  if (!name.trim()) return null;

  let kcal = nut['energy-kcal_100g'];
  if (kcal === undefined || kcal === null || kcal === '') {
    const kj = Number(nut['energy-kj_100g'] ?? nut.energy_100g);
    if (Number.isFinite(kj) && kj > 0) {
      kcal = Math.round(kj / 4.184);
    }
  }

  let salt = nut.salt_100g;
  if ((salt === undefined || salt === null || salt === '') && nut.sodium_100g !== undefined) {
    const sod = Number(nut.sodium_100g);
    if (Number.isFinite(sod)) salt = sod * 2.5;
  }

  const servingQty = Number(p.serving_quantity);
  const unit = String(p.quantity || '').toLowerCase().includes('ml') || String(p.serving_size || '').toLowerCase().includes('ml')
    ? 'ml'
    : 'g';

  return {
    name: name.trim(),
    brand: String(p.brands || '').split(',')[0].trim(),
    barcode: String(p.code || '').trim(),
    source: 'openfoodfacts',
    unit,
    servingLabel: p.serving_size ? String(p.serving_size).trim() : '',
    servingSize: Number.isFinite(servingQty) && servingQty > 0 ? Math.round(servingQty) : null,
    per100: {
      calories: Math.round(numOrZero(kcal)),
      fat: numOrZero(nut.fat_100g),
      saturatedFat: numOrZero(nut['saturated-fat_100g']),
      carbs: numOrZero(nut.carbohydrates_100g),
      sugars: numOrZero(nut.sugars_100g),
      fiber: numOrZero(nut.fiber_100g),
      protein: numOrZero(nut.proteins_100g),
      salt: numOrZero(salt),
    },
  };
}

async function fetchWithTimeout(url, timeoutMs = 12000) {
  if (!navigator.onLine) {
    throw new Error('Sei offline: la ricerca su Open Food Facts richiede una connessione internet.');
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!resp.ok) {
      throw new Error(`Open Food Facts ha risposto con errore ${resp.status}`);
    }
    return await resp.json();
  } catch (err) {
    if (err.name === 'AbortError') {
      throw new Error('Timeout durante la connessione a Open Food Facts.');
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export async function searchProducts(query) {
  const q = String(query || '').trim();
  if (!q) return [];
  const params = new URLSearchParams({
    search_terms: q,
    search_simple: '1',
    action: 'process',
    json: '1',
    page_size: '15',
    lc: 'it',
    cc: 'it',
    fields: 'code,product_name,product_name_it,generic_name,generic_name_it,brands,quantity,serving_size,serving_quantity,nutriments',
  });
  const url = `https://world.openfoodfacts.org/cgi/search.pl?${params.toString()}`;
  const data = await fetchWithTimeout(url);
  const products = Array.isArray(data.products) ? data.products : [];
  return products.map(normalizeOFFProduct).filter(Boolean);
}

export async function fetchProductByBarcode(barcode) {
  const code = String(barcode || '').replace(/\D+/g, '');
  if (!code) throw new Error('Codice a barre non valido.');
  const url = `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=code,product_name,product_name_it,generic_name,generic_name_it,brands,quantity,serving_size,serving_quantity,nutriments`;
  const data = await fetchWithTimeout(url);
  if (data.status !== 1 || !data.product) {
    return null;
  }
  return normalizeOFFProduct({ ...data.product, code });
}
