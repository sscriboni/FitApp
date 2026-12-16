import {
  clearBiometrics,
  deleteBiometric,
  getAllBiometrics,
  upsertBiometrics,
} from '../db.js';
import { parseFitdaysArrayBuffer } from '../fitdays-parser.js';
import {
  PERIOD_OPTIONS,
  aggregateWeekly,
  filterRecordsByPeriod,
  parseTrunkFatKg,
  renderInteractiveChart,
} from '../charts.js';
import {
  escapeHtml,
  fmtNum,
  formatItalianDateTime,
  showToast,
} from '../utils.js';

export async function renderBiometrics(container) {
  const state = {
    period: '3m',
    showTrend: true,
    muscleUnit: 'kg', // 'kg' | 'pct'
  };

  async function draw() {
    const biometrics = await getAllBiometrics();
    const latest = biometrics.length ? biometrics[biometrics.length - 1] : null;
    const prev = biometrics.length > 1 ? biometrics[biometrics.length - 2] : null;
    const weightDelta = latest && prev ? latest.weight_kg - prev.weight_kg : null;

    const filtered = filterRecordsByPeriod(biometrics, state.period);
    const weeks = aggregateWeekly(filtered);

    container.innerHTML = `
      <div class="row-between">
        <div>
          <h1 style="margin:0; font-size:1.25rem;">Biometria Fitdays</h1>
          <p class="muted" style="margin:2px 0 0;">${biometrics.length} misurazioni salvate localmente</p>
        </div>
        <label class="btn btn-primary btn-sm" for="fitdays-file-input" style="cursor:pointer;">
          + Importa Fitdays
        </label>
        <input type="file" id="fitdays-file-input" accept=".csv,.xls,.xlsx" class="hidden">
      </div>

      ${
        !latest
          ? `
            <section class="card stack">
              <div class="empty-state">
                Nessuna misurazione biometrica importata.<br>
                Carica un file esportato dall'app <strong>Fitdays</strong> (<code>.xls</code>, <code>.csv</code> o <code>.xlsx</code>) per visualizzare i grafici settimanali e le linee di tendenza, anche offline.
              </div>
            </section>
          `
          : `
            <section class="card stack">
              <div class="row-between">
                <div>
                  <h2 class="card-title">Andamento settimanale</h2>
                  <p class="card-subtitle">Medie Lun–Dom (${weeks.length} settimane su ${filtered.length} pesate)</p>
                </div>
                <label class="trend-toggle-label">
                  <input type="checkbox" id="bio-trend-toggle" ${state.showTrend ? 'checked' : ''}>
                  <span>Linea di tendenza</span>
                </label>
              </div>
              <div class="segmented" id="bio-period-selector" role="tablist" aria-label="Periodo grafici">
                ${PERIOD_OPTIONS.map(
                  (p) =>
                    `<button type="button" class="${state.period === p.key ? 'active' : ''}" data-period="${p.key}" title="${escapeHtml(p.title)}">${escapeHtml(p.label)}</button>`
                ).join('')}
              </div>
            </section>

            <section class="card">
              <div class="card-header">
                <div>
                  <h2 class="card-title">Peso vs Muscolo scheletrico</h2>
                  <p class="card-subtitle">Doppio asse Y: Peso (kg) a sinistra, Muscolo (${state.muscleUnit === 'kg' ? 'kg' : '%'}) a destra</p>
                </div>
                <div class="segmented" id="muscle-unit-toggle" style="width:auto; min-width:92px;">
                  <button type="button" class="${state.muscleUnit === 'kg' ? 'active' : ''}" data-unit="kg" style="padding:4px 9px; font-size:0.78rem;">kg</button>
                  <button type="button" class="${state.muscleUnit === 'pct' ? 'active' : ''}" data-unit="pct" style="padding:4px 9px; font-size:0.78rem;">%</button>
                </div>
              </div>
              <div id="chart-weight-muscle"></div>
            </section>

            <section class="card">
              <div class="card-header">
                <div>
                  <h2 class="card-title">Massa grassa vs % Grasso corporeo</h2>
                  <p class="card-subtitle">Doppio asse Y: Massa grassa (kg) a sinistra, Grasso corporeo (%) a destra</p>
                </div>
              </div>
              <div id="chart-fat-mass"></div>
            </section>

            <section class="card">
              <div class="card-header">
                <div>
                  <h2 class="card-title">Accumulo grasso: Tronco, Sottocutaneo e Viscerale</h2>
                  <p class="card-subtitle">Scala normalizzata 0–100% per confrontare i 3 andamenti (valori reali in legenda e al tap)</p>
                </div>
              </div>
              <div id="chart-fat-accum"></div>
            </section>

            <section class="card">
              <div class="row-between">
                <div>
                  <h2 class="card-title">Ultima misurazione</h2>
                  <p class="card-subtitle">${escapeHtml(formatItalianDateTime(latest.measured_at))}</p>
                </div>
                ${
                  weightDelta !== null
                    ? `<span class="badge badge-neutral">${weightDelta >= 0 ? '+' : ''}${fmtNum(weightDelta, 2)} kg vs prec.</span>`
                    : ''
                }
              </div>
              <div class="bio-grid">
                <div class="bio-stat"><div class="bio-stat-label">Peso</div><div class="bio-stat-value">${fmtNum(latest.weight_kg, 2)} kg</div></div>
                <div class="bio-stat"><div class="bio-stat-label">BMI</div><div class="bio-stat-value">${latest.bmi !== null ? fmtNum(latest.bmi, 1) : '-'}</div></div>
                <div class="bio-stat"><div class="bio-stat-label">Grasso corporeo</div><div class="bio-stat-value">${latest.body_fat_pct !== null ? `${fmtNum(latest.body_fat_pct, 1)}%` : '-'}</div></div>
                <div class="bio-stat"><div class="bio-stat-label">Muscolo scheletrico</div><div class="bio-stat-value">${latest.skeletal_muscle_kg !== null ? `${fmtNum(latest.skeletal_muscle_kg, 1)} kg` : '-'}${latest.skeletal_muscle_pct !== null ? ` (${fmtNum(latest.skeletal_muscle_pct, 1)}%)` : ''}</div></div>
                <div class="bio-stat"><div class="bio-stat-label">Grasso tronco</div><div class="bio-stat-value">${parseTrunkFatKg(latest) !== null ? `${fmtNum(parseTrunkFatKg(latest), 1)} kg` : '-'}</div></div>
                <div class="bio-stat"><div class="bio-stat-label">BMR</div><div class="bio-stat-value">${latest.bmr_kcal !== null ? `${fmtNum(latest.bmr_kcal, 0)} kcal` : '-'}</div></div>
              </div>

              <details style="margin-top:10px;">
                <summary>Dettagli completi e analisi segmentale</summary>
                <div class="bio-grid">
                  <div class="bio-stat"><div class="bio-stat-label">Massa muscolare</div><div class="bio-stat-value">${latest.muscle_mass_kg !== null ? `${fmtNum(latest.muscle_mass_kg, 1)} kg` : '-'}</div></div>
                  <div class="bio-stat"><div class="bio-stat-label">Grasso viscerale</div><div class="bio-stat-value">${latest.visceral_fat ?? '-'}</div></div>
                  <div class="bio-stat"><div class="bio-stat-label">Grasso sottocutaneo</div><div class="bio-stat-value">${latest.subcutaneous_fat_pct !== null ? `${fmtNum(latest.subcutaneous_fat_pct, 1)}%` : '-'}</div></div>
                  <div class="bio-stat"><div class="bio-stat-label">Massa grassa</div><div class="bio-stat-value">${latest.fat_mass_kg !== null ? `${fmtNum(latest.fat_mass_kg, 1)} kg` : '-'}</div></div>
                  <div class="bio-stat"><div class="bio-stat-label">Acqua corporea</div><div class="bio-stat-value">${latest.body_water_pct !== null ? `${fmtNum(latest.body_water_pct, 1)}%` : '-'}</div></div>
                  <div class="bio-stat"><div class="bio-stat-label">Massa ossea</div><div class="bio-stat-value">${latest.bone_mass_kg !== null ? `${fmtNum(latest.bone_mass_kg, 1)} kg` : '-'}</div></div>
                  <div class="bio-stat"><div class="bio-stat-label">Proteine</div><div class="bio-stat-value">${latest.protein_pct !== null ? `${fmtNum(latest.protein_pct, 1)}%` : '-'}</div></div>
                  <div class="bio-stat"><div class="bio-stat-label">Età corporea</div><div class="bio-stat-value">${latest.body_age !== null ? `${fmtNum(latest.body_age, 0)} anni` : '-'}</div></div>
                  <div class="bio-stat"><div class="bio-stat-label">Punteggio corporeo</div><div class="bio-stat-value">${latest.body_score !== null ? fmtNum(latest.body_score, 0) : '-'}</div></div>
                  <div class="bio-stat"><div class="bio-stat-label">Peso target cons.</div><div class="bio-stat-value">${latest.target_weight_rec_kg !== null ? `${fmtNum(latest.target_weight_rec_kg, 1)} kg` : '-'}</div></div>
                  <div class="bio-stat"><div class="bio-stat-label">ASMI</div><div class="bio-stat-value">${latest.asmi !== null ? `${fmtNum(latest.asmi, 1)} kg/m²` : '-'}</div></div>
                  <div class="bio-stat"><div class="bio-stat-label">Freq. cardiaca</div><div class="bio-stat-value">${latest.heart_rate_bpm ? `${latest.heart_rate_bpm} bpm` : '-'}</div></div>
                </div>
                ${
                  latest.segmental_fat_trunk || latest.segmental_muscle_trunk
                    ? `<div style="margin-top:10px; font-size:0.8rem;" class="stack">
                        <strong>Analisi segmentale grasso:</strong>
                        <div class="muted">Braccio DX: ${escapeHtml(latest.segmental_fat_right_arm || '-')} · Braccio SX: ${escapeHtml(latest.segmental_fat_left_arm || '-')} · Tronco: ${escapeHtml(latest.segmental_fat_trunk || '-')} · Gamba DX: ${escapeHtml(latest.segmental_fat_right_leg || '-')} · Gamba SX: ${escapeHtml(latest.segmental_fat_left_leg || '-')}</div>
                        <strong>Equilibrio muscolare segmentale:</strong>
                        <div class="muted">Braccio DX: ${escapeHtml(latest.segmental_muscle_right_arm || '-')} · Braccio SX: ${escapeHtml(latest.segmental_muscle_left_arm || '-')} · Tronco: ${escapeHtml(latest.segmental_muscle_trunk || '-')} · Gamba DX: ${escapeHtml(latest.segmental_muscle_right_leg || '-')} · Gamba SX: ${escapeHtml(latest.segmental_muscle_left_leg || '-')}</div>
                      </div>`
                    : ''
                }
              </details>

              <details style="margin-top:8px;">
                <summary>Storico misurazioni (${biometrics.length})</summary>
                <div class="bio-list">
                  ${biometrics
                    .slice()
                    .reverse()
                    .slice(0, 80)
                    .map(
                      (b) => `
                        <div class="bio-list-row">
                          <div>
                            <strong>${fmtNum(b.weight_kg, 2)} kg</strong>
                            <span class="muted"> · ${escapeHtml(formatItalianDateTime(b.measured_at))}</span>
                            ${b.body_fat_pct !== null ? `<span class="muted"> · Grasso ${fmtNum(b.body_fat_pct, 1)}%</span>` : ''}
                          </div>
                          <button type="button" class="btn btn-danger btn-sm bio-del-one" data-id="${escapeHtml(b.measured_at)}">✕</button>
                        </div>
                      `
                    )
                    .join('')}
                </div>
                <div style="margin-top:8px;">
                  <button type="button" class="btn btn-danger btn-sm" id="bio-clear-all">Svuota storico biometrico</button>
                </div>
              </details>
            </section>
          `
      }
    `;

    // Bind Fitdays file import
    container.querySelector('#fitdays-file-input').addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        showToast('Lettura file Fitdays in corso…');
        const buf = await file.arrayBuffer();
        const records = await parseFitdaysArrayBuffer(buf);
        if (!records.length) {
          showToast('Nessuna misurazione valida trovata nel file Fitdays.', true);
          return;
        }
        const res = await upsertBiometrics(records);
        showToast(`Fitdays importato: ${res.inserted} nuove, ${res.updated} aggiornate (${res.total} totali).`);
        draw();
      } catch (err) {
        showToast(err.message || 'Errore importazione Fitdays', true);
      } finally {
        e.target.value = '';
      }
    });

    if (!latest) return;

    // Render the 3 interactive SVG charts
    renderInteractiveChart(container.querySelector('#chart-weight-muscle'), {
      mode: 'dual',
      weeks,
      showTrend: state.showTrend,
      series: [
        { key: 'weight_kg', label: 'Peso', unit: ' kg', decimals: 1, color: '#0f8a4b', axis: 'left' },
        state.muscleUnit === 'kg'
          ? { key: 'skeletal_muscle_kg', label: 'Muscolo schel.', unit: ' kg', decimals: 1, color: '#2563eb', axis: 'right' }
          : { key: 'skeletal_muscle_pct', label: 'Muscolo schel.', unit: '%', decimals: 1, color: '#2563eb', axis: 'right' },
      ],
    });

    renderInteractiveChart(container.querySelector('#chart-fat-mass'), {
      mode: 'dual',
      weeks,
      showTrend: state.showTrend,
      series: [
        { key: 'fat_mass_kg', label: 'Massa grassa', unit: ' kg', decimals: 1, color: '#ea580c', axis: 'left' },
        { key: 'body_fat_pct', label: '% Grasso corp.', unit: '%', decimals: 1, color: '#dc2626', axis: 'right' },
      ],
    });

    renderInteractiveChart(container.querySelector('#chart-fat-accum'), {
      mode: 'normalized',
      weeks,
      showTrend: state.showTrend,
      series: [
        { key: 'trunk_fat_kg', label: 'Grasso tronco', unit: ' kg', decimals: 1, color: '#d97706' },
        { key: 'subcutaneous_fat_pct', label: 'Sottocutaneo', unit: '%', decimals: 1, color: '#7c3aed' },
        { key: 'visceral_fat', label: 'Viscerale', unit: '', decimals: 1, color: '#dc2626' },
      ],
    });

    // Bind chart controls
    container.querySelectorAll('#bio-period-selector button').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.period = btn.dataset.period;
        draw();
      });
    });

    container.querySelector('#bio-trend-toggle').addEventListener('change', (e) => {
      state.showTrend = e.target.checked;
      draw();
    });

    container.querySelectorAll('#muscle-unit-toggle button').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.muscleUnit = btn.dataset.unit;
        draw();
      });
    });

    container.querySelectorAll('.bio-del-one').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await deleteBiometric(btn.dataset.id);
        showToast('Misurazione eliminata');
        draw();
      });
    });

    const clearBioBtn = container.querySelector('#bio-clear-all');
    if (clearBioBtn) {
      clearBioBtn.addEventListener('click', async () => {
        if (!confirm('Eliminare tutte le misurazioni biometriche?')) return;
        await clearBiometrics();
        showToast('Storico biometrico svuotato');
        draw();
      });
    }
  }

  await draw();
}
