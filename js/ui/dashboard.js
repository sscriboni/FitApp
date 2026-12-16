import { deleteMeal, getMealsByDate, getPlan, getProfile } from '../db.js';
import {
  MEAL_CATEGORIES,
  computeItemNutrition,
  escapeHtml,
  evaluateTarget,
  fmtNum,
  formatItalianDate,
  getTodayISO,
  shiftISODate,
  showToast,
  sumMealsNutrition,
} from '../utils.js';
import { openMealModal } from './meal-modal.js';

function renderDeviationBadge(ev, unit, decimals = 0) {
  const sign = ev.diffTarget >= 0 ? '+' : '';
  const diffStr = `${sign}${fmtNum(ev.diffTarget, decimals)} ${unit}`;
  const cls = ev.status === 'ok' ? 'badge-ok' : ev.status === 'under' ? 'badge-under' : 'badge-over';
  return `<span class="badge ${cls}">${ev.statusLabel} (${diffStr})</span>`;
}

function renderRangeBar(ev) {
  const zoneLeft = ev.minPct;
  const zoneWidth = Math.max(0, ev.maxPct - ev.minPct);
  return `
    <div class="range-bar-wrap" aria-hidden="true">
      <div class="range-bar-zone" style="left:${zoneLeft}%; width:${zoneWidth}%;"></div>
      <div class="range-bar-fill ${ev.status}" style="width:${ev.fillPct}%;"></div>
      <div class="range-marker" style="left:${ev.minPct}%;" title="Minimo"></div>
      <div class="range-marker target" style="left:${ev.targetPct}%;" title="Indicativo"></div>
      <div class="range-marker" style="left:${ev.maxPct}%;" title="Massimo"></div>
    </div>
  `;
}

export async function renderDashboard(container, dateISO, onNavigateDate) {
  const activeDate = dateISO || getTodayISO();
  const [profile, plan, meals] = await Promise.all([
    getProfile(),
    getPlan(),
    getMealsByDate(activeDate),
  ]);

  const totals = sumMealsNutrition(meals);
  const calEval = evaluateTarget(totals.calories, plan.calories);
  const enabledMacros = (plan.nutrients || []).filter((n) => n.enabled);
  const today = getTodayISO();

  const mealsByCategory = new Map(MEAL_CATEGORIES.map((c) => [c.key, []]));
  for (const m of meals) {
    const key = mealsByCategory.has(m.category) ? m.category : 'other';
    mealsByCategory.get(key).push(m);
  }

  container.innerHTML = `
    <section class="home-hero">
      <div>
        <h1 class="home-hero-name" id="dashboard-user-greeting">Ciao, ${escapeHtml(profile.name || 'Utente')}</h1>
        <p class="home-hero-sub">Resoconto giornaliero rispetto al tuo piano alimentare</p>
      </div>
      <a href="#/profile" class="btn btn-sm">Profilo</a>
    </section>

    <section class="date-bar" aria-label="Selezione giorno">
      <button type="button" class="btn btn-icon" id="dash-prev-day" aria-label="Giorno precedente">‹</button>
      <div class="date-bar-center">
        <span class="date-label">${escapeHtml(formatItalianDate(activeDate))}</span>
        <input type="date" class="date-input-hidden" id="dash-date-picker" value="${escapeHtml(activeDate)}" aria-label="Scegli data">
        ${activeDate !== today ? `<button type="button" class="btn btn-sm" id="dash-today">Oggi</button>` : ''}
      </div>
      <button type="button" class="btn btn-icon" id="dash-next-day" aria-label="Giorno successivo">›</button>
    </section>

    <section class="card" aria-label="Calorie assorbite">
      <div class="card-header" style="margin-bottom:6px;">
        <div>
          <h2 class="card-title">Calorie assorbite</h2>
          <p class="card-subtitle">Fabbisogno: ${fmtNum(plan.calories.target, 0)} kcal (min ${fmtNum(plan.calories.min, 0)} – max ${fmtNum(plan.calories.max, 0)})</p>
        </div>
        ${renderDeviationBadge(calEval, 'kcal', 0)}
      </div>
      <div class="calorie-hero">
        <div class="calorie-big">${fmtNum(totals.calories, 0)} <small>/ ${fmtNum(plan.calories.target, 0)} kcal</small></div>
      </div>
      ${renderRangeBar(calEval)}
      <div class="range-meta">
        <span>Min ${fmtNum(plan.calories.min, 0)} kcal</span>
        <span>Indicativo ${fmtNum(plan.calories.target, 0)} kcal</span>
        <span>Max ${fmtNum(plan.calories.max, 0)} kcal</span>
      </div>
    </section>

    <section class="card" aria-label="Macronutrienti">
      <div class="card-header">
        <div>
          <h2 class="card-title">Macronutrienti</h2>
          <p class="card-subtitle">Scostamento dal dosaggio giornaliero del piano</p>
        </div>
        <a href="#/plan" class="btn btn-sm">Modifica piano</a>
      </div>
      <div class="macro-list">
        ${enabledMacros
          .map((n) => {
            const ev = evaluateTarget(totals[n.key] || 0, n);
            const sign = ev.diffTarget >= 0 ? '+' : '';
            const cls = ev.status === 'ok' ? 'badge-ok' : ev.status === 'under' ? 'badge-under' : 'badge-over';
            return `
              <div class="macro-row${n.subOf ? ' sub-nutrient' : ''}">
                <div class="macro-row-top">
                  <span class="macro-name">${escapeHtml(n.label)}</span>
                  <div class="macro-values">
                    <span class="macro-actual">${fmtNum(ev.actual)}${escapeHtml(n.unit)}</span>
                    <span class="muted">/ ${fmtNum(ev.target)}${escapeHtml(n.unit)}</span>
                    <span class="badge ${cls}">${sign}${fmtNum(ev.diffTarget)}${escapeHtml(n.unit)}</span>
                  </div>
                </div>
                ${renderRangeBar(ev)}
                <div class="range-meta">
                  <span>Range: ${fmtNum(ev.min)}–${fmtNum(ev.max)} ${escapeHtml(n.unit)}</span>
                  <span>${ev.statusLabel}</span>
                </div>
              </div>
            `;
          })
          .join('')}
      </div>
    </section>

    <section class="card" aria-label="Pasti della giornata">
      <div class="card-header">
        <div>
          <h2 class="card-title">Pasti del giorno</h2>
          <p class="card-subtitle">${meals.length === 0 ? 'Nessun pasto registrato' : `${meals.length} ${meals.length === 1 ? 'pasto registrato' : 'pasti registrati'}`}</p>
        </div>
        <button type="button" class="btn btn-primary btn-sm" id="dash-add-meal-btn">+ Registra pasto</button>
      </div>
      ${MEAL_CATEGORIES.map((cat) => {
        const catMeals = mealsByCategory.get(cat.key) || [];
        const catKcal = sumMealsNutrition(catMeals).calories;
        return `
          <div class="meal-group">
            <div class="meal-group-header">
              <div class="meal-group-title">
                <span>${escapeHtml(cat.label)}</span>
                ${catKcal > 0 ? `<span class="meal-group-kcal">${fmtNum(catKcal, 0)} kcal</span>` : ''}
              </div>
              <button type="button" class="btn btn-sm dash-add-cat-meal" data-cat="${cat.key}">+ Aggiungi</button>
            </div>
            ${
              catMeals.length === 0
                ? `<div class="meal-empty">Nessun alimento registrato</div>`
                : catMeals
                    .map(
                      (m) => `
                        <div class="meal-entry">
                          <div class="meal-entry-head">
                            <span>Ore ${escapeHtml(m.time || '--:--')}${m.notes ? ` · ${escapeHtml(m.notes)}` : ''}</span>
                            <div style="display:flex; gap:6px;">
                              <button type="button" class="btn btn-ghost btn-sm dash-edit-meal" data-id="${escapeHtml(m.id)}">Modifica</button>
                              <button type="button" class="btn btn-danger btn-sm dash-del-meal" data-id="${escapeHtml(m.id)}">Elimina</button>
                            </div>
                          </div>
                          <ul class="meal-item-list">
                            ${(m.items || [])
                              .map((it) => {
                                const nut = computeItemNutrition(it);
                                return `
                                  <li class="meal-item-row">
                                    <span>
                                      <span class="meal-item-name">${escapeHtml(it.name)}</span>
                                      <span class="meal-item-qty"> (${fmtNum(it.quantity)}${escapeHtml(it.unit)})</span>
                                    </span>
                                    <span class="meal-item-kcal">${fmtNum(nut.calories, 0)} kcal</span>
                                  </li>
                                `;
                              })
                              .join('')}
                          </ul>
                        </div>
                      `
                    )
                    .join('')
            }
          </div>
        `;
      }).join('')}
    </section>
  `;

  container.querySelector('#dash-prev-day').addEventListener('click', () => {
    onNavigateDate(shiftISODate(activeDate, -1));
  });
  container.querySelector('#dash-next-day').addEventListener('click', () => {
    onNavigateDate(shiftISODate(activeDate, 1));
  });
  container.querySelector('#dash-date-picker').addEventListener('change', (e) => {
    if (e.target.value) onNavigateDate(e.target.value);
  });
  const todayBtn = container.querySelector('#dash-today');
  if (todayBtn) {
    todayBtn.addEventListener('click', () => onNavigateDate(today));
  }

  const reload = () => renderDashboard(container, activeDate, onNavigateDate);

  container.querySelector('#dash-add-meal-btn').addEventListener('click', () => {
    openMealModal({ date: activeDate, onSaved: reload });
  });

  container.querySelectorAll('.dash-add-cat-meal').forEach((btn) => {
    btn.addEventListener('click', () => {
      openMealModal({ date: activeDate, category: btn.dataset.cat, onSaved: reload });
    });
  });

  container.querySelectorAll('.dash-edit-meal').forEach((btn) => {
    btn.addEventListener('click', () => {
      const meal = meals.find((m) => m.id === btn.dataset.id);
      if (meal) openMealModal({ date: activeDate, meal, onSaved: reload });
    });
  });

  container.querySelectorAll('.dash-del-meal').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!confirm('Eliminare questo pasto?')) return;
      await deleteMeal(btn.dataset.id);
      showToast('Pasto eliminato');
      reload();
    });
  });
}
