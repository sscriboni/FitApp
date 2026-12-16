# backend/app/services/fitdays_parser.py
import re
from datetime import datetime
from typing import Dict, Any, List, Optional
import xlrd

def clean_numeric(val: Any) -> Optional[float]:
    """
    Extracts a numeric float from strings like:
    '66.65 (57.3-77.5)kg' -> 66.65
    '14.5%' -> 14.5
    '1602.0kcal' -> 1602.0
    '8.2kg/m²' -> 8.2
    '-' -> None
    """
    if val is None:
        return None
    if isinstance(val, (int, float)):
        return float(val)
    
    val_str = str(val).strip()
    if not val_str or val_str in ("-", "--", "None", ""):
        return None
    
    # Match the leading or primary decimal number
    match = re.search(r"[-+]?\d*\.?\d+", val_str)
    if match:
        try:
            return float(match.group())
        except ValueError:
            return None
    return None

def parse_fitdays_date(val: Any) -> Optional[datetime]:
    """
    Parses dates like '08:01 30/03/2024' or '30/03/2024 08:01' or Excel serial dates
    """
    if val is None:
        return None
    
    val_str = str(val).strip()
    if not val_str or val_str == "-":
        return None

    formats = [
        "%H:%M %d/%m/%Y",
        "%d/%m/%Y %H:%M",
        "%d/%m/%Y %H:%M:%S",
        "%Y-%m-%d %H:%M:%S",
        "%Y-%m-%d %H:%M",
        "%Y/%m/%d %H:%M",
        "%d-%m-%Y %H:%M"
    ]
    
    for fmt in formats:
        try:
            return datetime.strptime(val_str, fmt)
        except ValueError:
            continue
            
    # If it is formatted differently, try regex extraction
    match = re.search(r"(\d{1,2}):(\d{2})\s+(\d{1,2})/(\d{1,2})/(\d{4})", val_str)
    if match:
        h, m, day, month, year = map(int, match.groups())
        return datetime(year, month, day, h, m)

    return None

def parse_fitdays_file(file_path_or_bytes) -> List[Dict[str, Any]]:
    """
    Opens the Fitdays export file (which is an Excel 97-2003 .xls format, even if named .csv)
    and returns a structured list of biometric entries.
    """
    records = []
    
    try:
        if isinstance(file_path_or_bytes, str):
            wb = xlrd.open_workbook(file_path_or_bytes)
        else:
            wb = xlrd.open_workbook(file_contents=file_path_or_bytes)
    except Exception as e:
        raise ValueError(f"Impossibile leggere il file Fitdays come formato Excel: {e}")

    sheet = wb.sheet_by_index(0)
    if sheet.nrows < 2:
        return []

    # First row is headers
    headers = [str(sheet.cell_value(0, col)).strip() for col in range(sheet.ncols)]
    
    # Normalize header names map
    header_map = {}
    for idx, h in enumerate(headers):
        h_clean = h.lower().replace(" ", "_")
        header_map[h_clean] = idx

    for row_idx in range(1, sheet.nrows):
        row_vals = [sheet.cell_value(row_idx, col) for col in range(sheet.ncols)]
        
        # Get date
        date_raw = row_vals[0] if len(row_vals) > 0 else None
        dt = parse_fitdays_date(date_raw)
        if not dt:
            continue
        
        def get_val(col_prefix: str) -> Any:
            for h, col_i in header_map.items():
                if col_prefix in h:
                    if col_i < len(row_vals):
                        return row_vals[col_i]
            return None

        # Extract values
        weight = clean_numeric(get_val("peso"))
        if weight is None or weight <= 0:
            continue

        record = {
            "measured_at": dt,
            "source": "fitdays",
            "weight_kg": weight,
            "bmi": clean_numeric(get_val("bmi")),
            "body_fat_pct": clean_numeric(get_val("grasso_corporeo")),
            "subcutaneous_fat_pct": clean_numeric(get_val("grasso_sottocutaneo")),
            "heart_rate_bpm": int(clean_numeric(get_val("frequenza_cardiaca")) or 0) or None,
            "visceral_fat": clean_numeric(get_val("grasso_viscerale")),
            "body_water_pct": clean_numeric(get_val("acqua_del_corpo")),
            "skeletal_muscle_pct": clean_numeric(get_val("muscolo_scheletrico")),
            "muscle_mass_kg": clean_numeric(get_val("massa_muscolare")),
            "bone_mass_kg": clean_numeric(get_val("massa_ossea")),
            "protein_pct": clean_numeric(get_val("proteine")),
            "bmr_kcal": clean_numeric(get_val("bmr")),
            "body_age": clean_numeric(get_val("età_corporea")),
            "fat_mass_kg": clean_numeric(get_val("massa_grassa")),
            "water_content_kg": clean_numeric(get_val("contenuto_d'acqua")),
            "asmi": clean_numeric(get_val("asmi")),
            "body_score": clean_numeric(get_val("punteggio_corporeo")),
            "target_weight_rec_kg": clean_numeric(get_val("peso_target_consigliato")),
            
            # Segmentals (raw string representation for arm, leg, trunk details)
            "segmental_fat_right_arm": str(get_val("right_arm-analisi_segmentale_del_grasso") or "") or None,
            "segmental_fat_left_arm": str(get_val("left_arm-analisi_segmentale_del_grasso") or "") or None,
            "segmental_fat_trunk": str(get_val("trunk-analisi_segmentale_del_grasso") or "") or None,
            "segmental_fat_right_leg": str(get_val("right_leg-analisi_segmentale_del_grasso") or "") or None,
            "segmental_fat_left_leg": str(get_val("left_leg-analisi_segmentale_del_grasso") or "") or None,
            
            "segmental_muscle_right_arm": str(get_val("right_arm-equilibrio_muscolare") or "") or None,
            "segmental_muscle_left_arm": str(get_val("left_arm-equilibrio_muscolare") or "") or None,
            "segmental_muscle_trunk": str(get_val("trunk-equilibrio_muscolare") or "") or None,
            "segmental_muscle_right_leg": str(get_val("right_leg-equilibrio_muscolare") or "") or None,
            "segmental_muscle_left_leg": str(get_val("left_leg-equilibrio_muscolare") or "") or None,
        }
        records.append(record)

    # Sort chronologically
    records.sort(key=lambda x: x["measured_at"])
    return records
