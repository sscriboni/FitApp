import { deletePantryItem, getPantry, savePantryItem } from '../db.js';
import { fetchProductByBarcode, searchProducts } from '../off-api.js';
import { openBarcodeScanner } from '../barcode-scanner.js';
import { createEmptyPer100, escapeHtml, fmtNum, showToast, toNum } from '../utils.js';

function openFoodEditorModal(food, onSaved) {
  const modalRoot = document.getElementById('modal-root');
  if (!modalRoot) return;

  const isEdit = Boolean(food?.id);
  const f = food || {
    name: '',
    brand: '',
    barcode: '',
    unit: 'g',
    servingLabel: '',
    servingSize: '',
    source: 'manual',
    per100: createEmptyPer100(),
  };

  function close() {
    modalRoot.classList.add('hidden');
    modalRoot.innerHTML = '';
  }

  modalRoot.innerHTML = `
    <div class="modal-sheet">
      <div class="modal-header">
        <h2>${isEdit ? 'Modifica alimento' : 'Nuovo alimento in dispensa'}</h2>
        <button type="button" class="btn btn-ghost btn-sm" id="food-modal-close">Chiudi</button>
      </div>
      <form class="modal-body" id="food-editor-form">
        <div class="form-grid">
          <div class="form-field span-2">
            <label for="fe-name">Nome alimento *</label>
            <input type="text" id="fe-name" required value="${escapeHtml(f.name)}" placeholder="Es. Fiocchi d'avena integrali">
          </div>
          <div class="form-field">
            <label for="fe-brand">Marca</label>
            <input type="text" id="fe-brand" value="${escapeHtml(f.brand || '')}" placeholder="Opzionale">
          </div>
          <div class="form-field">
            <label for="fe-barcode">Codice a barre</label>
            <input type="text" id="fe-barcode" value="${escapeHtml(f.barcode || '')}" placeholder="EAN">
          </div>
          <div class="form-field">
            <label for="fe-unit">Unità base</label>
            <select id="fe-unit">
              <option value="g" ${f.unit !== 'ml' ? 'selected' : ''}>Grammi (g)</option>
              <option value="ml" ${f.unit === 'ml' ? 'selected' : ''}>Millilitri (ml)</option>
            </select>
          </div>
          <div class="form-field">
            <label for="fe-serving-size">Porzione standard (${f.unit === 'ml' ? 'ml' : 'g'})</label>
            <input type="number" min="0" step="1" id="fe-serving-size" value="${f.servingSize || ''}" placeholder="Es. 50">
          </div>
        </div>

        <h3 style="margin:10px 0 8px; font-size:0.9rem;">Tabella nutrizionale per 100${f.unit === 'ml' ? 'ml' : 'g'}</h3>
        <div class="form-grid">
          <div class="form-field">
            <label for="fe-kcal">Energia (kcal)</label>
            <input type="number" min="0" step="1" id="fe-kcal" value="${f.per100?.calories ?? 0}">
          </div>
          <div class="form-field">
            <label for="fe-fat">Grassi (g)</label>
            <input type="number" min="0" step="0.1" id="fe-fat" value="${f.per100?.fat ?? 0}">
          </div>
          <div class="form-field">
            <label for="fe-sat">di cui saturi (g)</label>
            <input type="number" min="0" step="0.1" id="fe-sat" value="${f.per100?.saturatedFat ?? 0}">
          </div>
          <div class="form-field">
            <label for="fe-carbs">Carboidrati (g)</label>
            <input type="number" min="0" step="0.1" id="fe-carbs" value="${f.per100?.carbs ?? 0}">
          </div>
          <div class="form-field">
            <label for="fe-sugars">di cui zuccheri (g)</label>
            <input type="number" min="0" step="0.1" id="fe-sugars" value="${f.per100?.sugars ?? 0}">
          </div>
          <div class="form-field">
            <label for="fe-fiber">Fibre (g)</label>
            <input type="number" min="0" step="0.1" id="fe-fiber" value="${f.per100?.fiber ?? 0}">
          </div>
          <div class="form-field">
            <label for="fe-protein">Proteine (g)</label>
            <input type="number" min="0" step="0.1" id="fe-protein" value="${f.per100?.protein ?? 0}">
          </div>
          <div class="form-field">
            <label for="fe-salt">Sale (g)</label>
            <input type="number" min="0" step="0.01" id="fe-salt" value="${f.per100?.salt ?? 0}">
          </div>
        </div>
      </form>
      <div class="modal-footer">
        <button type="button" class="btn" id="food-modal-cancel">Annulla</button>
        <button type="submit" form="food-editor-form" class="btn btn-primary">Salva in dispensa</button>
      </div>
    </div>
  `;

  modalRoot.classList.remove('hidden');
  modalRoot.onclick = (e) => {
    if (e.target === modalRoot) close();
  };
  modalRoot.querySelector('#food-modal-close').addEventListener('click', close);
  modalRoot.querySelector('#food-modal-cancel').addEventListener('click', close);

  modalRoot.querySelector('#food-editor-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await savePantryItem({
        id: f.id,
        name: modalRoot.querySelector('#fe-name').value,
        brand: modalRoot.querySelector('#fe-brand').value,
        barcode: modalRoot.querySelector('#fe-barcode').value,
        unit: modalRoot.querySelector('#fe-unit').value,
        servingSize: toNum(modalRoot.querySelector('#fe-serving-size').value, null),
        servingLabel: f.servingLabel || '',
        source: f.source || 'manual',
        createdAt: f.createdAt,
        per100: {
          calories: toNum(modalRoot.querySelector('#fe-kcal').value, 0),
          fat: toNum(modalRoot.querySelector('#fe-fat').value, 0),
          saturatedFat: toNum(modalRoot.querySelector('#fe-sat').value, 0),
          carbs: toNum(modalRoot.querySelector('#fe-carbs').value, 0),
          sugars: toNum(modalRoot.querySelector('#fe-sugars').value, 0),
          fiber: toNum(modalRoot.querySelector('#fe-fiber').value, 0),
          protein: toNum(modalRoot.querySelector('#fe-protein').value, 0),
          salt: toNum(modalRoot.querySelector('#fe-salt').value, 0),
        },
      });
      showToast(isEdit ? 'Alimento aggiornato' : 'Alimento salvato in dispensa');
      close();
      if (onSaved) onSaved();
    } catch (err) {
      showToast(err.message || 'Errore salvataggio alimento', true);
    }
  });
}

export async function renderPantry(container) {
  const state = {
    tab: 'local', // 'local' | 'off'
    localFilter: '',
    offQuery: '',
    offResults: [],
    offLoading: false,
    offMessage: '',
  };

  async function draw() {
    const pantry = await getPantry();
    const filtered = pantry.filter((item) => {
      if (!state.localFilter.trim()) return true;
      const q = state.localFilter.trim().toLowerCase();
      return (
        item.name.toLowerCase().includes(q) ||
        (item.brand || '').toLowerCase().includes(q) ||
        (item.barcode || '').includes(q)
      );
    });

    container.innerHTML = `
      <div class="row-between">
        <div>
          <h1 style="margin:0; font-size:1.25rem;">Dispensa</h1>
          <p class="muted" style="margin:2px 0 0;">${pantry.length} alimenti salvati offline</p>
        </div>
        <button type="button" class="btn btn-primary btn-sm" id="pantry-new-btn">+ Nuovo alimento</button>
      </div>

      <div class="segmented" role="tablist">
        <button type="button" class="${state.tab === 'local' ? 'active' : ''}" data-tab="local">La mia dispensa</button>
        <button type="button" class="${state.tab === 'off' ? 'active' : ''}" data-tab="off">Open Food Facts</button>
      </div>

      ${
        state.tab === 'local'
          ? `
            <div class="card stack">
              <input type="search" id="pantry-local-search" placeholder="Cerca per nome, marca o codice a barre…" value="${escapeHtml(state.localFilter)}" style="width:100%; padding:9px 11px; border:1px solid var(--border); border-radius:9px; background:var(--surface); color:var(--text); font:inherit;">
              ${
                filtered.length === 0
                  ? `<div class="empty-state">
                      ${
                        pantry.length === 0
                          ? 'La dispensa è ancora vuota. Aggiungi un alimento manualmente oppure cercalo su Open Food Facts.'
                          : 'Nessun alimento corrisponde alla ricerca.'
                      }
                    </div>`
                  : `<div class="stack">
                      ${filtered
                        .map(
                          (f) => `
                            <div class="food-card">
                              <div class="food-card-main">
                                <div class="food-card-title">${escapeHtml(f.name)}</div>
                                <div class="food-card-brand">
                                  ${f.brand ? escapeHtml(f.brand) : 'Alimento locale'}${f.barcode ? ` · EAN ${escapeHtml(f.barcode)}` : ''} · per 100${escapeHtml(f.unit)}
                                </div>
                                <div class="food-macros-line">
                                  <span class="food-macro-chip"><strong>${fmtNum(f.per100.calories, 0)}</strong> kcal</span>
                                  <span class="food-macro-chip">G ${fmtNum(f.per100.fat)}g</span>
                                  <span class="food-macro-chip">Sat ${fmtNum(f.per100.saturatedFat)}g</span>
                                  <span class="food-macro-chip">C ${fmtNum(f.per100.carbs)}g</span>
                                  <span class="food-macro-chip">Zuc ${fmtNum(f.per100.sugars)}g</span>
                                  <span class="food-macro-chip">Fib ${fmtNum(f.per100.fiber)}g</span>
                                  <span class="food-macro-chip">P ${fmtNum(f.per100.protein)}g</span>
                                  <span class="food-macro-chip">Sale ${fmtNum(f.per100.salt, 2)}g</span>
                                </div>
                              </div>
                              <div class="food-card-actions">
                                <button type="button" class="btn btn-sm pantry-edit-btn" data-id="${escapeHtml(f.id)}">Modifica</button>
                                <button type="button" class="btn btn-danger btn-sm pantry-del-btn" data-id="${escapeHtml(f.id)}">✕</button>
                              </div>
                            </div>
                          `
                        )
                        .join('')}
                    </div>`
              }
            </div>
          `
          : `
            <div class="card stack">
              <div>
                <h2 class="card-title">Cerca su Open Food Facts</h2>
                <p class="card-subtitle">Cerca per nome, inserisci un codice a barre o scansionalo con la fotocamera</p>
              </div>
              <form id="off-search-form" class="stack">
                <div class="input-row">
                  <input type="search" id="off-query-input" placeholder="Es. yogurt greco, pasta barilla, 8076800195057" value="${escapeHtml(state.offQuery)}">
                  <button type="submit" class="btn btn-primary" ${state.offLoading ? 'disabled' : ''}>Cerca</button>
                </div>
                <button type="button" class="btn btn-block" id="off-scan-barcode-btn">
                  📷 Scansiona barcode con fotocamera
                </button>
              </form>

              ${state.offLoading ? `<div class="empty-state">Ricerca su Open Food Facts in corso…</div>` : ''}
              ${state.offMessage ? `<p class="muted" style="margin:0;">${escapeHtml(state.offMessage)}</p>` : ''}

              ${
                state.offResults.length > 0
                  ? `<div class="stack">
                      ${state.offResults
                        .map(
                          (item, idx) => `
                            <div class="food-card">
                              <div class="food-card-main">
                                <div class="food-card-title">${escapeHtml(item.name)}</div>
                                <div class="food-card-brand">
                                  ${item.brand ? escapeHtml(item.brand) : 'Open Food Facts'}${item.barcode ? ` · EAN ${escapeHtml(item.barcode)}` : ''} · per 100${escapeHtml(item.unit)}
                                </div>
                                <div class="food-macros-line">
                                  <span class="food-macro-chip"><strong>${fmtNum(item.per100.calories, 0)}</strong> kcal</span>
                                  <span class="food-macro-chip">G ${fmtNum(item.per100.fat)}g</span>
                                  <span class="food-macro-chip">C ${fmtNum(item.per100.carbs)}g</span>
                                  <span class="food-macro-chip">P ${fmtNum(item.per100.protein)}g</span>
                                  <span class="food-macro-chip">Sale ${fmtNum(item.per100.salt, 2)}g</span>
                                </div>
                              </div>
                              <div class="food-card-actions">
                                <button type="button" class="btn btn-primary btn-sm off-save-btn" data-idx="${idx}">Salva</button>
                              </div>
                            </div>
                          `
                        )
                        .join('')}
                    </div>`
                  : ''
              }
            </div>
          `
      }
    `;

    container.querySelector('#pantry-new-btn').addEventListener('click', () => {
      openFoodEditorModal(null, draw);
    });

    container.querySelectorAll('.segmented button').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.tab = btn.dataset.tab;
        draw();
      });
    });

    if (state.tab === 'local') {
      const localSearch = container.querySelector('#pantry-local-search');
      localSearch.addEventListener('input', (e) => {
        const pos = e.target.selectionStart;
        state.localFilter = e.target.value;
        draw().then(() => {
          const inp = container.querySelector('#pantry-local-search');
          if (inp) {
            inp.focus();
            inp.setSelectionRange(pos, pos);
          }
        });
      });

      container.querySelectorAll('.pantry-edit-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const food = pantry.find((p) => p.id === btn.dataset.id);
          if (food) openFoodEditorModal(food, draw);
        });
      });

      container.querySelectorAll('.pantry-del-btn').forEach((btn) => {
        btn.addEventListener('click', async () => {
          if (!confirm('Eliminare questo alimento dalla dispensa?')) return;
          await deletePantryItem(btn.dataset.id);
          showToast('Alimento eliminato');
          draw();
        });
      });
    } else {
      async function runOffSearch(rawQuery) {
        const q = String(rawQuery || '').trim();
        state.offQuery = q;
        if (!q) return;
        state.offLoading = true;
        state.offMessage = '';
        state.offResults = [];
        await draw();
        try {
          const isBarcode = /^\d{8,14}$/.test(q);
          if (isBarcode) {
            const product = await fetchProductByBarcode(q);
            if (product) {
              state.offResults = [product];
              state.offMessage = `Prodotto trovato per codice ${q}.`;
            } else {
              state.offMessage = `Nessun prodotto trovato su Open Food Facts per il codice ${q}.`;
            }
          } else {
            const results = await searchProducts(q);
            state.offResults = results;
            state.offMessage = results.length
              ? `Trovati ${results.length} prodotti su Open Food Facts.`
              : 'Nessun prodotto trovato per questa ricerca.';
          }
        } catch (err) {
          state.offMessage = err.message || 'Errore durante la ricerca online.';
        } finally {
          state.offLoading = false;
          draw();
        }
      }

      container.querySelector('#off-search-form').addEventListener('submit', (e) => {
        e.preventDefault();
        runOffSearch(container.querySelector('#off-query-input').value);
      });

      container.querySelector('#off-scan-barcode-btn').addEventListener('click', () => {
        openBarcodeScanner((code) => {
          showToast(`Codice rilevato: ${code}`);
          runOffSearch(code);
        });
      });

      container.querySelectorAll('.off-save-btn').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const item = state.offResults[Number(btn.dataset.idx)];
          if (!item) return;
          try {
            await savePantryItem(item);
            showToast(`"${item.name}" aggiunto alla dispensa!`);
          } catch (err) {
            showToast(err.message || 'Errore salvataggio', true);
          }
        });
      });
    }
  }

  await draw();
}
