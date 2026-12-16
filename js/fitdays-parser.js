import { loadScriptOnce } from './utils.js';

export function cleanNumeric(val) {
  if (val === null || val === undefined) return null;
  if (typeof val === 'number') {
    return Number.isFinite(val) ? val : null;
  }
  const str = String(val).trim();
  if (!str || str === '-' || str === '--' || str === '- -' || str === 'None') {
    return null;
  }
  const match = str.match(/[-+]?\d*\.?\d+/);
  if (!match) return null;
  const num = Number(match[0]);
  return Number.isFinite(num) ? num : null;
}

function pad2(n) {
  return String(n).padStart(2, '0');
}

function buildLocalISO(year, month, day, hour = 0, minute = 0, second = 0) {
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return `${year}-${pad2(month)}-${pad2(day)}T${pad2(hour)}:${pad2(minute)}:${pad2(second)}`;
}

export function parseFitdaysDate(val) {
  if (val === null || val === undefined) return null;

  // Excel serial date number fallback
  if (typeof val === 'number' && Number.isFinite(val) && val > 20000) {
    const ms = Math.round((val - 25569) * 86400 * 1000);
    const dt = new Date(ms);
    if (!Number.isNaN(dt.getTime())) {
      return buildLocalISO(
        dt.getUTCFullYear(),
        dt.getUTCMonth() + 1,
        dt.getUTCDate(),
        dt.getUTCHours(),
        dt.getUTCMinutes(),
        dt.getUTCSeconds()
      );
    }
  }

  const str = String(val).trim();
  if (!str || str === '-' || str === '- -') return null;

  // '08:01 30/03/2024'
  let m = str.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?\s+(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (m) {
    return buildLocalISO(+m[6], +m[5], +m[4], +m[1], +m[2], +(m[3] || 0));
  }

  // '30/03/2024 08:01(:00)'
  m = str.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (m) {
    return buildLocalISO(+m[3], +m[2], +m[1], +m[4], +m[5], +(m[6] || 0));
  }

  // '2024-03-30 08:01(:00)' or '2024/03/30 08:01'
  m = str.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})[ T](\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (m) {
    return buildLocalISO(+m[1], +m[2], +m[3], +m[4], +m[5], +(m[6] || 0));
  }

  // Regex extraction anywhere in string
  m = str.match(/(\d{1,2}):(\d{2})\s+(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (m) {
    return buildLocalISO(+m[5], +m[4], +m[3], +m[1], +m[2], 0);
  }

  return null;
}

function cleanSegmental(val) {
  if (val === null || val === undefined) return null;
  const s = String(val).trim();
  if (!s || s === '-' || s === '--' || s === '- -') return null;
  return s;
}

export async function parseFitdaysArrayBuffer(arrayBuffer) {
  if (!window.XLSX) {
    await loadScriptOnce('./js/vendor/xlsx.full.min.js');
  }
  if (!window.XLSX) {
    throw new Error('Libreria Excel (SheetJS) non disponibile.');
  }

  let workbook;
  try {
    workbook = window.XLSX.read(new Uint8Array(arrayBuffer), { type: 'array', raw: true });
  } catch (err) {
    throw new Error(`Impossibile leggere il file Fitdays: ${err.message}`);
  }

  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) return [];
  const sheet = workbook.Sheets[firstSheetName];
  const rows = window.XLSX.utils.sheet_to_json(sheet, { header: 1, raw: true, defval: '' });

  if (!rows || rows.length < 2) return [];

  const headers = rows[0].map((h) => String(h ?? '').trim());
  const normHeaders = headers.map((h) => h.toLowerCase().replace(/\s+/g, '_'));

  // Store list of column indices per normalized header to handle duplicates (e.g. 'muscolo_scheletrico')
  const headerIndices = new Map();
  normHeaders.forEach((h, idx) => {
    if (!headerIndices.has(h)) headerIndices.set(h, []);
    headerIndices.get(h).push(idx);
  });

  function findCol(key, occurrence = 0) {
    if (headerIndices.has(key)) {
      const list = headerIndices.get(key);
      return list[occurrence] ?? list[0];
    }
    const matches = [];
    normHeaders.forEach((h, idx) => {
      if (h.includes(key)) matches.push(idx);
    });
    return matches[occurrence] ?? matches[0] ?? -1;
  }

  const cols = {
    weight: findCol('peso', 0),
    bmi: findCol('bmi', 0),
    bodyFat: findCol('grasso_corporeo', 0),
    subcutaneousFat: findCol('grasso_sottocutaneo', 0),
    heartRate: findCol('frequenza_cardiaca', 0),
    visceralFat: findCol('grasso_viscerale', 0),
    bodyWater: findCol('acqua_del_corpo', 0),
    skeletalMusclePct: findCol('muscolo_scheletrico', 0),
    skeletalMuscleKg: findCol('muscolo_scheletrico', 1),
    muscleMass: findCol('massa_muscolare', 0),
    boneMass: findCol('massa_ossea', 0),
    proteinPct: findCol('proteine', 0),
    bmr: findCol('bmr', 0),
    bodyAge: findCol('età_corporea', 0),
    fatMass: findCol('massa_grassa', 0),
    waterContent: findCol("contenuto_d'acqua", 0),
    asmi: findCol('asmi', 0),
    bodyScore: findCol('punteggio_corporeo', 0),
    targetWeightRec: findCol('peso_target_consigliato', 0),
    segFatRA: findCol('right_arm-analisi_segmentale_del_grasso', 0),
    segFatLA: findCol('left_arm-analisi_segmentale_del_grasso', 0),
    segFatTR: findCol('trunk-analisi_segmentale_del_grasso', 0),
    segFatRL: findCol('right_leg-analisi_segmentale_del_grasso', 0),
    segFatLL: findCol('left_leg-analisi_segmentale_del_grasso', 0),
    segMusRA: findCol('right_arm-equilibrio_muscolare', 0),
    segMusLA: findCol('left_arm-equilibrio_muscolare', 0),
    segMusTR: findCol('trunk-equilibrio_muscolare', 0),
    segMusRL: findCol('right_leg-equilibrio_muscolare', 0),
    segMusLL: findCol('left_leg-equilibrio_muscolare', 0),
  };

  const records = [];
  for (let i = 1; i < rows.length; i += 1) {
    const row = rows[i];
    if (!row || !row.length) continue;

    const measuredAt = parseFitdaysDate(row[0]);
    if (!measuredAt) continue;

    const cell = (colIdx) => (colIdx >= 0 && colIdx < row.length ? row[colIdx] : null);
    const weight = cleanNumeric(cell(cols.weight));
    if (weight === null || weight <= 0) continue;

    // Handle duplicate 'Muscolo scheletrico' safely (percentage vs kg)
    let skelPct = cleanNumeric(cell(cols.skeletalMusclePct));
    let skelKg = cols.skeletalMuscleKg !== cols.skeletalMusclePct
      ? cleanNumeric(cell(cols.skeletalMuscleKg))
      : null;
    const rawFirstSkel = String(cell(cols.skeletalMusclePct) ?? '');
    if (rawFirstSkel.toLowerCase().includes('kg') && skelKg === null) {
      skelKg = skelPct;
      skelPct = null;
    }

    const hrNum = cleanNumeric(cell(cols.heartRate));

    records.push({
      measured_at: measuredAt,
      date: measuredAt.slice(0, 10),
      source: 'fitdays',
      weight_kg: weight,
      bmi: cleanNumeric(cell(cols.bmi)),
      body_fat_pct: cleanNumeric(cell(cols.bodyFat)),
      subcutaneous_fat_pct: cleanNumeric(cell(cols.subcutaneousFat)),
      heart_rate_bpm: hrNum && hrNum > 0 ? Math.round(hrNum) : null,
      visceral_fat: cleanNumeric(cell(cols.visceralFat)),
      body_water_pct: cleanNumeric(cell(cols.bodyWater)),
      skeletal_muscle_pct: skelPct,
      skeletal_muscle_kg: skelKg,
      muscle_mass_kg: cleanNumeric(cell(cols.muscleMass)),
      bone_mass_kg: cleanNumeric(cell(cols.boneMass)),
      protein_pct: cleanNumeric(cell(cols.proteinPct)),
      bmr_kcal: cleanNumeric(cell(cols.bmr)),
      body_age: cleanNumeric(cell(cols.bodyAge)),
      fat_mass_kg: cleanNumeric(cell(cols.fatMass)),
      water_content_kg: cleanNumeric(cell(cols.waterContent)),
      asmi: cleanNumeric(cell(cols.asmi)),
      body_score: cleanNumeric(cell(cols.bodyScore)),
      target_weight_rec_kg: cleanNumeric(cell(cols.targetWeightRec)),
      segmental_fat_right_arm: cleanSegmental(cell(cols.segFatRA)),
      segmental_fat_left_arm: cleanSegmental(cell(cols.segFatLA)),
      segmental_fat_trunk: cleanSegmental(cell(cols.segFatTR)),
      segmental_fat_right_leg: cleanSegmental(cell(cols.segFatRL)),
      segmental_fat_left_leg: cleanSegmental(cell(cols.segFatLL)),
      segmental_muscle_right_arm: cleanSegmental(cell(cols.segMusRA)),
      segmental_muscle_left_arm: cleanSegmental(cell(cols.segMusLA)),
      segmental_muscle_trunk: cleanSegmental(cell(cols.segMusTR)),
      segmental_muscle_right_leg: cleanSegmental(cell(cols.segMusRL)),
      segmental_muscle_left_leg: cleanSegmental(cell(cols.segMusLL)),
    });
  }

  records.sort((a, b) => a.measured_at.localeCompare(b.measured_at));
  return records;
}
