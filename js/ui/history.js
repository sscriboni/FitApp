import { getAllMeals, getPlan } from '../db.js';
import {
  escapeHtml,
  evaluateTarget,
  fmtNum,
  formatItalianDate,
  sumMealsNutrition,
} from '../utils.js';

export async function renderHistory(container) {
  const [meals, plan] = await Promise.all([getAllMeals(), getPlan()]);

  const byDate = new Map();
  for (const m of meals) {
    if (!byDate.has(m.date)) byDate.set(m.date, []);
    byDate.get(m.date).push(m);
  }

  const days = Array.from(byDate.entries()).sort((a, b) => b[0].localeCompare(a[0]));
  const avgKcal = days.length
    ? days.reduce((acc, [, list]) => acc + sumMealsNutrition(list).calories, 0) / days.length
    : 0;

  container.innerHTML = `
    <div>
      <h1 style="margin:0; font-size:1.25rem;">Storico giornaliero</h1>
      <p class="muted" style="margin:2px 0 0;">${days.length} giorni registrati · Media ${fmtNum(avgKcal, 0)} kcal/giorno</p>
    </div>

    <section class="card stack">
      ${
        days.length === 0
          ? `<div class="empty-state">Nessun pasto registrato finora. Usa il pulsante + per iniziare!</div>`
          : days
              .map(([date, list]) => {
                const totals = sumMealsNutrition(list);
                const ev = evaluateTarget(totals.calories, plan.calories);
                const sign = ev.diffTarget >= 0 ? '+' : '';
                const cls = ev.status === 'ok' ? 'badge-ok' : ev.status === 'under' ? 'badge-under' : 'badge-over';
                return `
                  <a href="#/day/${escapeHtml(date)}" class="history-row">
                    <div>
                      <div style="font-weight:700; text-transform:capitalize;">${escapeHtml(formatItalianDate(date))}</div>
                      <div class="muted" style="font-size:0.78rem;">
                        ${list.length} ${list.length === 1 ? 'pasto' : 'pasti'} · P ${fmtNum(totals.protein)}g · C ${fmtNum(totals.carbs)}g · G ${fmtNum(totals.fat)}g
                      </div>
                    </div>
                    <div style="text-align:right;">
                      <div style="font-weight:800;">${fmtNum(totals.calories, 0)} kcal</div>
                      <span class="badge ${cls}">${sign}${fmtNum(ev.diffTarget, 0)} kcal</span>
                    </div>
                  </a>
                `;
              })
              .join('')
      }
    </section>
  `;
}
