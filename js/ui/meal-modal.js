import { getPantry, saveMeal } from '../db.js';
import {
  MEAL_CATEGORIES,
  computeItemNutrition,
  escapeHtml,
  fmtNum,
  getCurrentTimeHHMM,
  getTodayISO,
  showToast,
  toNum,
} from '../utils.js';

export async function openMealModal({ date, category, meal = null, onSaved }) {
  const modalRoot = document.getElementById('modal-root');
  if (!modalRoot) return;

  const pantry = await getPantry();
  const state = {
    id: meal?.id || null,
    date: meal?.date || date || getTodayISO(),
    category: meal?.category || category || 'lunch',
    time: meal?.time || getCurrentTimeHHMM(),
    notes: meal?.notes || '',
    items: (meal?.items || []).map((it) => ({ ...it, per100: { ...it.per100 } })),
    search: '',
  };

  function close() {
    modalRoot.classList.add('hidden');
    modalRoot.innerHTML = '';
  }

  function calcTotal() {
    let kcal = 0;
    let protein = 0;
    let carbs = 0;
    let fat = 0;
    for (const it of state.items) {
      const n = computeItemNutrition(it);
      kcal += n.calories;
      protein += n.protein;
      carbs += n.carbs;
      fat += n.fat;
    }
    return { kcal, protein, carbs, fat };
  }

  function render() {
    const filteredPantry = pantry.filter((f) => {
      if (!state.search.trim()) return true;
      const q = state.search.trim().toLowerCase();
      return (
        f.name.toLowerCase().includes(q) ||
        (f.brand || '').toLowerCase().includes(q)
      );
    });

    const totals = calcTotal();

    modalRoot.innerHTML = `
      <div class="modal-sheet">
        <div class="modal-header">
          <h2>${state.id ? 'Modifica pasto' : 'Registra pasto'}</h2>
          <button type="button" class="btn btn-ghost btn-sm" id="meal-modal-close">Chiudi</button>
        </div>
        <div class="modal-body">
          <div class="form-grid">
            <div class="form-field">
              <label for="mm-category">Pasto</label>
              <select id="mm-category">
                ${MEAL_CATEGORIES.map(
                  (c) => `<option value="${c.key}" ${c.key === state.category ? 'selected' : ''}>${escapeHtml(c.label)}</option>`
                ).join('')}
              </select>
            </div>
            <div class="form-field">
              <label for="mm-time">Orario</label>
              <input type="time" id="mm-time" value="${escapeHtml(state.time)}">
            </div>
            <div class="form-field span-2">
              <label for="mm-date">Data</label>
              <input type="date" id="mm-date" value="${escapeHtml(state.date)}">
            </div>
          </div>

          <div class="card" style="padding:12px; margin-bottom:12px;">
            <div class="row-between" style="margin-bottom:8px;">
              <strong>Alimenti nel pasto (${state.items.length})</strong>
              <span class="badge badge-ok">${fmtNum(totals.kcal, 0)} kcal</span>
            </div>
            ${
              state.items.length === 0
                ? `<p class="muted" style="margin:4px 0;">Seleziona uno o più alimenti dalla dispensa qui sotto.</p>`
                : `<div class="stack" style="gap:8px;">
                    ${state.items
                      .map((it, idx) => {
                        const nut = computeItemNutrition(it);
                        return `
                          <div class="row-between" style="padding:7px 9px; background:var(--surface-alt); border-radius:8px;">
                            <div style="min-width:0; flex:1;">
                              <div style="font-weight:600; font-size:0.88rem;">${escapeHtml(it.name)}</div>
                              <div class="muted" style="font-size:0.76rem;">
                                ${fmtNum(nut.calories, 0)} kcal · P ${fmtNum(nut.protein)}g · C ${fmtNum(nut.carbs)}g · G ${fmtNum(nut.fat)}g
                              </div>
                            </div>
                            <div style="display:flex; align-items:center; gap:6px;">
                              <input type="number" min="1" step="1" class="mm-qty-input" data-idx="${idx}" value="${it.quantity}" style="width:70px; padding:5px 7px; border:1px solid var(--border); border-radius:7px; background:var(--surface); color:var(--text);">
                              <span class="muted">${escapeHtml(it.unit)}</span>
                              <button type="button" class="btn btn-danger btn-sm mm-remove-item" data-idx="${idx}" title="Rimuovi">✕</button>
                            </div>
                          </div>
                        `;
                      })
                      .join('')}
                  </div>`
            }
          </div>

          <div class="form-field">
            <label for="mm-pantry-search">Aggiungi alimento dalla dispensa</label>
            <input type="search" id="mm-pantry-search" placeholder="Filtra alimenti in dispensa…" value="${escapeHtml(state.search)}">
          </div>

          ${
            pantry.length === 0
              ? `<div class="empty-state" style="padding:14px;">
                  La dispensa è vuota. Aggiungi prima un alimento (manualmente o da Open Food Facts).
                  <div style="margin-top:10px;">
                    <a href="#/pantry" class="btn btn-primary btn-sm" id="mm-go-pantry">Vai alla Dispensa</a>
                  </div>
                </div>`
              : `<div class="stack" style="max-height:210px; overflow-y:auto; gap:6px;">
                  ${filteredPantry
                    .map(
                      (f) => `
                        <div class="row-between" style="padding:8px 10px; border:1px solid var(--border); border-radius:9px;">
                          <div style="min-width:0; flex:1;">
                            <div style="font-weight:600; font-size:0.86rem;">${escapeHtml(f.name)}</div>
                            <div class="muted" style="font-size:0.75rem;">
                              ${f.brand ? `${escapeHtml(f.brand)} · ` : ''}${fmtNum(f.per100.calories, 0)} kcal / 100${escapeHtml(f.unit)}
                            </div>
                          </div>
                          <div style="display:flex; gap:5px; flex-shrink:0;">
                            ${
                              f.servingSize
                                ? `<button type="button" class="btn btn-sm mm-add-food" data-id="${escapeHtml(f.id)}" data-qty="${f.servingSize}" title="${escapeHtml(f.servingLabel || '1 porzione')}">+${f.servingSize}${escapeHtml(f.unit)}</button>`
                                : ''
                            }
                            <button type="button" class="btn btn-primary btn-sm mm-add-food" data-id="${escapeHtml(f.id)}" data-qty="100">+100${escapeHtml(f.unit)}</button>
                          </div>
                        </div>
                      `
                    )
                    .join('')}
                </div>`
          }

          <div class="form-field" style="margin-top:12px;">
            <label for="mm-notes">Note (opzionale)</label>
            <input type="text" id="mm-notes" placeholder="Es. post allenamento" value="${escapeHtml(state.notes)}">
          </div>
        </div>
        <div class="modal-footer">
          <button type="button" class="btn" id="meal-modal-cancel">Annulla</button>
          <button type="button" class="btn btn-primary" id="meal-modal-save">Salva pasto</button>
        </div>
      </div>
    `;

    modalRoot.querySelector('#meal-modal-close').addEventListener('click', close);
    modalRoot.querySelector('#meal-modal-cancel').addEventListener('click', close);
    modalRoot.querySelector('#mm-category').addEventListener('change', (e) => {
      state.category = e.target.value;
    });
    modalRoot.querySelector('#mm-time').addEventListener('change', (e) => {
      state.time = e.target.value;
    });
    modalRoot.querySelector('#mm-date').addEventListener('change', (e) => {
      state.date = e.target.value;
    });
    modalRoot.querySelector('#mm-notes').addEventListener('input', (e) => {
      state.notes = e.target.value;
    });

    const searchInput = modalRoot.querySelector('#mm-pantry-search');
    searchInput.addEventListener('input', (e) => {
      const pos = e.target.selectionStart;
      state.search = e.target.value;
      render();
      const nextInput = modalRoot.querySelector('#mm-pantry-search');
      if (nextInput) {
        nextInput.focus();
        nextInput.setSelectionRange(pos, pos);
      }
    });

    const goPantry = modalRoot.querySelector('#mm-go-pantry');
    if (goPantry) {
      goPantry.addEventListener('click', () => close());
    }

    modalRoot.querySelectorAll('.mm-add-food').forEach((btn) => {
      btn.addEventListener('click', () => {
        const food = pantry.find((f) => f.id === btn.dataset.id);
        if (!food) return;
        const qty = toNum(btn.dataset.qty, 100);
        state.items.push({
          foodId: food.id,
          name: food.name,
          unit: food.unit,
          quantity: qty,
          per100: { ...food.per100 },
        });
        render();
      });
    });

    modalRoot.querySelectorAll('.mm-qty-input').forEach((inp) => {
      inp.addEventListener('change', () => {
        const idx = Number(inp.dataset.idx);
        const val = toNum(inp.value, 0);
        if (val > 0 && state.items[idx]) {
          state.items[idx].quantity = val;
          render();
        }
      });
    });

    modalRoot.querySelectorAll('.mm-remove-item').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.idx);
        state.items.splice(idx, 1);
        render();
      });
    });

    modalRoot.querySelector('#meal-modal-save').addEventListener('click', async () => {
      if (state.items.length === 0) {
        showToast('Aggiungi almeno un alimento dalla dispensa.', true);
        return;
      }
      try {
        await saveMeal({
          id: state.id || undefined,
          date: state.date,
          category: state.category,
          time: state.time,
          notes: state.notes,
          items: state.items,
          createdAt: meal?.createdAt,
        });
        showToast(state.id ? 'Pasto aggiornato' : 'Pasto registrato');
        close();
        if (onSaved) onSaved(state.date);
      } catch (err) {
        showToast(err.message || 'Errore salvataggio pasto', true);
      }
    });
  }

  modalRoot.classList.remove('hidden');
  modalRoot.onclick = (e) => {
    if (e.target === modalRoot) close();
  };
  render();
}
