import { getLatestBiometric, getPlan, savePlan } from '../db.js';
import { escapeHtml, fmtNum, showToast, toNum } from '../utils.js';

export async function renderPlan(container) {
  const [plan, latestBio] = await Promise.all([getPlan(), getLatestBiometric()]);

  container.innerHTML = `
    <div>
      <h1 style="margin:0; font-size:1.25rem;">Piano alimentare giornaliero</h1>
      <p class="muted" style="margin:2px 0 0;">Imposta fabbisogno calorico e dosaggio dei macronutrienti (minimo, indicativo e massimo)</p>
    </div>

    <form id="plan-form" class="stack">
      <section class="card">
        <div class="card-header" style="margin-bottom:8px;">
          <div>
            <h2 class="card-title">Fabbisogno calorico (kcal)</h2>
            ${
              latestBio?.bmr_kcal
                ? `<p class="card-subtitle">Riferimento Fitdays: BMR ${fmtNum(latestBio.bmr_kcal, 0)} kcal (peso ${fmtNum(latestBio.weight_kg, 1)} kg)</p>`
                : `<p class="card-subtitle">Definisci il tuo range calorico giornaliero</p>`
            }
          </div>
        </div>
        <div class="form-grid-3">
          <div class="form-field">
            <label for="cal-min">Minimo</label>
            <input type="number" min="0" step="10" id="cal-min" value="${plan.calories.min}" required>
          </div>
          <div class="form-field">
            <label for="cal-target">Indicativo</label>
            <input type="number" min="0" step="10" id="cal-target" value="${plan.calories.target}" required>
          </div>
          <div class="form-field">
            <label for="cal-max">Massimo</label>
            <input type="number" min="0" step="10" id="cal-max" value="${plan.calories.max}" required>
          </div>
        </div>
      </section>

      <section class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">Macronutrienti (tabella nutrizionale)</h2>
            <p class="card-subtitle">Valori giornalieri in grammi (g)</p>
          </div>
        </div>
        ${plan.nutrients
          .map(
            (n) => `
              <div class="plan-row">
                <div class="plan-row-header">
                  <label>
                    <input type="checkbox" class="plan-enabled" data-key="${escapeHtml(n.key)}" ${n.enabled ? 'checked' : ''}>
                    <span>${escapeHtml(n.label)} (${escapeHtml(n.unit)})</span>
                  </label>
                </div>
                <div class="form-grid-3">
                  <div class="form-field" style="margin-bottom:0;">
                    <label>Minimo</label>
                    <input type="number" min="0" step="0.5" class="plan-min" data-key="${escapeHtml(n.key)}" value="${n.min}">
                  </div>
                  <div class="form-field" style="margin-bottom:0;">
                    <label>Indicativo</label>
                    <input type="number" min="0" step="0.5" class="plan-target" data-key="${escapeHtml(n.key)}" value="${n.target}">
                  </div>
                  <div class="form-field" style="margin-bottom:0;">
                    <label>Massimo</label>
                    <input type="number" min="0" step="0.5" class="plan-max" data-key="${escapeHtml(n.key)}" value="${n.max}">
                  </div>
                </div>
              </div>
            `
          )
          .join('')}
      </section>

      <button type="submit" class="btn btn-primary btn-block">Salva piano alimentare</button>
    </form>
  `;

  container.querySelector('#plan-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const calMin = toNum(container.querySelector('#cal-min').value, 0);
    const calTarget = toNum(container.querySelector('#cal-target').value, 0);
    const calMax = toNum(container.querySelector('#cal-max').value, 0);

    if (calMin > calTarget || calTarget > calMax) {
      showToast('Calorie: deve valere Minimo ≤ Indicativo ≤ Massimo.', true);
      return;
    }

    const updatedNutrients = [];
    for (const n of plan.nutrients) {
      const enabled = container.querySelector(`.plan-enabled[data-key="${n.key}"]`).checked;
      const min = toNum(container.querySelector(`.plan-min[data-key="${n.key}"]`).value, 0);
      const target = toNum(container.querySelector(`.plan-target[data-key="${n.key}"]`).value, 0);
      const max = toNum(container.querySelector(`.plan-max[data-key="${n.key}"]`).value, 0);
      if (min > target || target > max) {
        showToast(`${n.label}: deve valere Minimo ≤ Indicativo ≤ Massimo.`, true);
        return;
      }
      updatedNutrients.push({ ...n, enabled, min, target, max });
    }

    try {
      await savePlan({
        ...plan,
        calories: { min: calMin, target: calTarget, max: calMax, unit: 'kcal' },
        nutrients: updatedNutrients,
      });
      showToast('Piano alimentare salvato');
    } catch (err) {
      showToast(err.message || 'Errore salvataggio piano', true);
    }
  });
}
