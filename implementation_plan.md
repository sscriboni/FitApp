# Piano di Implementazione — FitApp (PWA Piano Alimentare, Dispensa, Diario Pasti e Biometria)

## Obiettivo

Creare **FitApp**, una Progressive Web App (PWA) 100% statica sviluppata in **Vanilla HTML, CSS e JavaScript (ES Modules)** senza alcun build step, installabile su dispositivi mobili (Android e iOS), funzionante **offline** e pronta per il deploy sul server statico al sottopercorso `/app/fitapp/` tramite lo script incrementale `deploy_ftp.py`.

### Macro Funzionalità

1. **Pagina Iniziale — Resoconto Giornaliero (`#/`)**:
   - Mostra nella **parte alta dell'app il Nome dell'utente** configurato nella Scheda Personale (es. `"Ciao, Mario"` / intestazione personalizzata).
   - Navigazione data (`<`, calendario, `Oggi`, `>`).
   - Riepilogo **calorie assorbite** rispetto al fabbisogno calorico del piano alimentare.
   - Riepilogo dei **soli macronutrienti della classica tabella nutrizionale** (Grassi, di cui acidi grassi saturi, Carboidrati, di cui zuccheri, Fibre, Proteine, Sale) con indicazione chiara di **assunto**, **target indicativo**, **range min–max** e **scostamento** (sotto il minimo / nel range / sopra il massimo). Nessun micronutriente in pagina.
   - Elenco dei pasti della giornata (Colazione, Spuntino, Pranzo, Merenda, Cena) con dettaglio degli alimenti consumati e accesso rapido alla registrazione di nuovi pasti.

2. **Gestione del Piano Alimentare (`#/plan`)**:
   - Definizione del **fabbisogno calorico giornaliero** (valore indicativo, minimo e massimo in `kcal`).
   - Definizione del dosaggio giornaliero dei **macronutrienti della classica tabella nutrizionale** (Reg. UE 1169/2011):
     - **Grassi** (`g`)
     - **di cui acidi grassi saturi** (`g`)
     - **Carboidrati** (`g`)
     - **di cui zuccheri** (`g`)
     - **Fibre** (`g`)
     - **Proteine** (`g`)
     - **Sale** (`g`)
   - Per ogni voce: **quantità indicativa (target)**, **misura minima (`min`)** e **misura massima (`max`)** (con possibilità di attivare/disattivare singole voci se desiderato).

3. **Gestione della Dispensa (`#/pantry`) con Open Food Facts e Scansione Barcode**:
   - Catalogo locale (IndexedDB) dei cibi disponibili con i relativi **valori nutrizionali per 100g / 100ml** (tabella nutrizionale classica: Energia kcal, Grassi, Grassi saturi, Carboidrati, Zuccheri, Fibre, Proteine, Sale) e porzione standard opzionale (es. `1 vasetto = 125g`).
   - Creazione, modifica, ricerca locale ed eliminazione manuale degli alimenti.
   - **Integrazione Open Food Facts** (quando online): ricerca prodotti per **nome**, per **codice a barre (EAN)** manuale oppure tramite **scansione barcode dalla fotocamera del telefono** (fotocamera posteriore, con ricerca automatica immediata su `world.openfoodfacts.org`), anteprima dei valori nutrizionali e salvataggio in 1 click nella dispensa locale (dopodiché l'alimento è usabile **100% offline**).

4. **Registrazione dei Pasti (`+ Registra pasto`)**:
   - Selezione data, fascia pasto (Colazione, Spuntino mattina, Pranzo, Merenda, Cena, Altro) e orario.
   - Selezione di uno o più **alimenti dalla dispensa** con indicazione della **quantità** (in `g`/`ml` oppure in multipli della porzione standard).
   - Calcolo automatico istantaneo di calorie e macronutrienti in proporzione alla quantità inserita.
   - Modifica ed eliminazione dei pasti registrati, più accesso allo **Storico (`#/history`)** per consultare i giorni passati.

5. **Scheda Personale (`#/profile`) e Dati Biometrici (Importazione Fitdays)**:
   - Campo **Nome** (**obbligatorio**), salvato localmente e mostrato nella parte alta della prima pagina dell'app. Al primo avvio (se il nome non è ancora impostato), l'app richiede l'inserimento del nome tramite una rapida modale di benvenuto.
   - **Importazione Dati Biometrici da Fitdays** (100% client-side e offline, fedele a [fitdays_parser.py](file:///g:/Il%20mio%20Drive/Progetti/FitApp/fitdays_parser.py)):
     - Supporta file esportati dall'app Fitdays in formato binario **Excel 97–2003 (`.xls`) anche se rinominati `.csv`**, oltre a `.xlsx` e `.csv` standard.
     - Estrae automaticamente tutte le metriche biometriche (Peso, BMI, Grasso corporeo %, Grasso sottocutaneo %, Frequenza cardiaca, Grasso viscerale, Acqua %, Muscolo scheletrico %, Massa muscolare kg, Massa ossea kg, Proteine %, BMR kcal, Età corporea, Massa grassa kg, Contenuto d'acqua kg, ASMI, Punteggio corporeo, Peso target consigliato) e l'analisi segmentale (grasso e equilibrio muscolare di braccia, tronco, gambe).
     - Deduplicazione automatica tramite timestamp `measured_at` (re-importando un export aggiornato di Fitdays aggiunge solo le nuove misurazioni e aggiorna quelle esistenti senza duplicati).
     - Visualizzazione dell'ultima misurazione biometrica in card dedicata, grafico SVG dell'andamento del peso e storico consultabile delle pesate.
   - Tema (Sistema / Chiaro / Scuro), **Export/Import Backup JSON** completo (profilo + dati biometrici + piano alimentare + dispensa + pasti), stato PWA/offline e pulsante **Installa FitApp**.

---

## Decisioni Tecniche e Revisione Utente

> [!IMPORTANT]
> **Parsing client-side dei file Fitdays `.xls` senza backend**:
> Dall'analisi di `fitdays_parser.py`, i file prodotti da Fitdays sono workbook binari Excel 97–2003 (`.xls`, OLE2/BIFF8) anche quando portano estensione `.csv`. Per leggerli interamente nel browser **senza backend, senza build step e 100% offline**, includeremo una singola copia statica locale vendored di SheetJS (`js/vendor/xlsx.full.min.js`) precachata nel Service Worker. Il modulo `js/fitdays-parser.js` replicherà fedelmente la logica di pulizia numerica (`cleanNumeric`), parsing delle date (`parseFitdaysDate`) e mappatura delle intestazioni italiane di `fitdays_parser.py`.

> [!IMPORTANT]
> **Deploy sotto `/app/fitapp/` & Installabilità Mobile**:
> - `manifest.webmanifest` userà `id`, `start_url` e `scope` su `/app/fitapp/` con icone PNG (`192×192`, `512×512`, `512×512 maskable`) e `apple-touch-icon` (`180×180`) in stile **Matrix**.
> - `sw.js` sarà registrato con `scope: './'` e applicherà il precache Cache-First solo alle richieste **same-origin** (app shell + `xlsx.full.min.js` 100% offline), lasciando passare in rete le chiamate a `world.openfoodfacts.org` quando si cerca un nuovo alimento online.
> - In produzione su smartphone, l'installabilità PWA richiede **HTTPS** sul server finale.

> [!NOTE]
> **Coerenza dello storico pasti**: Quando registri un alimento della dispensa in un pasto, FitApp salva sia il riferimento (`foodId`) sia uno snapshot dei valori per 100g al momento della registrazione, così eventuali modifiche future in dispensa non alterano i giorni già trascorsi.

---

## Architettura Applicativa

```mermaid
flowchart TD
    Browser["Browser / PWA (/app/fitapp/)"] --> SW["sw.js (Same-Origin Cache-First)"]
    Browser --> App["js/app.js (Hash Router + Onboarding Nome + Install Prompt)"]
    App --> Home["js/ui/dashboard.js\nHeader con Nome Utente, Calorie, Macronutrienti & Scostamenti"]
    App --> Pantry["js/ui/pantry.js\nDispensa + Open Food Facts"]
    App --> Plan["js/ui/plan.js\nPiano Alimentare (Min / Target / Max)"]
    App --> History["js/ui/history.js\nStorico Giorni"]
    App --> Profile["js/ui/profile.js\nScheda Personale (Nome obbligatorio), Biometria Fitdays, Backup JSON, PWA"]
    Home --> MealModal["js/ui/meal-modal.js\nRegistrazione Pasti da Dispensa"]
    Pantry --> OFF["js/off-api.js\nOpen Food Facts API (solo online)"]
    Pantry --> Scanner["js/barcode-scanner.js\nScansione Fotocamera (BarcodeDetector + ZXing fallback)"]
    Profile --> Fitdays["js/fitdays-parser.js + js/vendor/xlsx.full.min.js\nParser Fitdays .xls/.csv/.xlsx (100% offline)"]
    Home & Pantry & Plan & History & Profile & MealModal --> DB["js/db.js\nIndexedDB (fitapp-db)"]
```

### Modello Dati (IndexedDB — `fitapp-db`, v1)

1. **Object Store `plan`** (record singolo `id: 'default'`):
   ```json
   {
     "id": "default",
     "calories": { "min": 1800, "target": 2000, "max": 2200, "unit": "kcal" },
     "nutrients": [
       { "key": "fat", "label": "Grassi", "unit": "g", "min": 50, "target": 65, "max": 80, "enabled": true },
       { "key": "saturatedFat", "label": "di cui acidi grassi saturi", "unit": "g", "subOf": "fat", "min": 0, "target": 15, "max": 22, "enabled": true },
       { "key": "carbs", "label": "Carboidrati", "unit": "g", "min": 180, "target": 220, "max": 260, "enabled": true },
       { "key": "sugars", "label": "di cui zuccheri", "unit": "g", "subOf": "carbs", "min": 0, "target": 30, "max": 50, "enabled": true },
       { "key": "fiber", "label": "Fibre", "unit": "g", "min": 25, "target": 30, "max": 45, "enabled": true },
       { "key": "protein", "label": "Proteine", "unit": "g", "min": 100, "target": 125, "max": 150, "enabled": true },
       { "key": "salt", "label": "Sale", "unit": "g", "min": 1, "target": 4, "max": 5, "enabled": true }
     ],
     "updatedAt": 1795612500000
   }
   ```

2. **Object Store `pantry`** (keyPath: `id`, indici `by_name`, `by_barcode`):
   ```json
   {
     "id": "uuid-v4",
     "name": "Fiocchi d'avena integrali",
     "brand": "Bio",
     "barcode": "8001234567890",
     "source": "openfoodfacts",
     "unit": "g",
     "servingLabel": "1 porzione",
     "servingSize": 50,
     "per100": {
       "calories": 370,
       "fat": 7,
       "saturatedFat": 1.3,
       "carbs": 59,
       "sugars": 1.1,
       "fiber": 10,
       "protein": 13.5,
       "salt": 0.01
     },
     "createdAt": 1795612500000,
     "updatedAt": 1795612500000
   }
   ```

3. **Object Store `meals`** (keyPath: `id`, indice `by_date`):
   ```json
   {
     "id": "uuid-v4",
     "date": "2026-11-26",
     "category": "breakfast",
     "time": "08:00",
     "notes": "",
     "items": [
       {
         "foodId": "uuid-v4",
         "name": "Fiocchi d'avena integrali",
         "unit": "g",
         "quantity": 60,
         "per100": {
           "calories": 370,
           "fat": 7,
           "saturatedFat": 1.3,
           "carbs": 59,
           "sugars": 1.1,
           "fiber": 10,
           "protein": 13.5,
           "salt": 0.01
         }
       }
     ],
     "createdAt": 1795612500000,
     "updatedAt": 1795612500000
   }
   ```

4. **Object Store `biometrics`** (keyPath: `measured_at` ISO string es. `"2024-03-30T08:01:00"`, indice `by_date`):
   ```json
   {
     "measured_at": "2024-03-30T08:01:00",
     "date": "2024-03-30",
     "source": "fitdays",
     "weight_kg": 66.65,
     "bmi": 21.8,
     "body_fat_pct": 14.5,
     "subcutaneous_fat_pct": 12.1,
     "heart_rate_bpm": 62,
     "visceral_fat": 6,
     "body_water_pct": 62.3,
     "skeletal_muscle_pct": 53.2,
     "muscle_mass_kg": 54.1,
     "bone_mass_kg": 2.9,
     "protein_pct": 19.4,
     "bmr_kcal": 1602,
     "body_age": 32,
     "fat_mass_kg": 9.66,
     "water_content_kg": 41.5,
     "asmi": 8.2,
     "body_score": 91,
     "target_weight_rec_kg": 67.0,
     "segmental_fat_right_arm": "...",
     "segmental_fat_left_arm": "...",
     "segmental_fat_trunk": "...",
     "segmental_fat_right_leg": "...",
     "segmental_fat_left_leg": "...",
     "segmental_muscle_right_arm": "...",
     "segmental_muscle_left_arm": "...",
     "segmental_muscle_trunk": "...",
     "segmental_muscle_right_leg": "...",
     "segmental_muscle_left_leg": "..."
   }
   ```

5. **Object Store `settings`** (keyPath: `key`):
   - `profile`: `{ "name": "Mario" }` (`name` obbligatorio, non vuoto)
   - `theme`: `'auto' | 'light' | 'dark'`

6. **Backup JSON (Export / Import)**:
   - Esporta e importa in un unico file `.json` versione 1: `plan`, `pantry`, `meals`, `biometrics` e `settings` (incluso `profile.name`), con validazione e modalità *Unisci (Merge)* o *Sostituisci (Replace)*.

---

## Modifiche Proposte

### 1. Core PWA, Installabilità Mobile, Offline & Icona Matrix

#### [NEW] [index.html](file:///g:/Il%20mio%20Drive/Progetti/FitApp/index.html)
- Shell HTML5 mobile-first con meta tag completi per Android e iOS (`manifest`, `apple-touch-icon`, `theme-color`, `apple-mobile-web-app-capable`, `viewport-fit=cover`).
- Bottom navigation bar a 5 voci compatte: **Oggi** (`#/`), **Dispensa** (`#/pantry`), **Piano** (`#/plan`), **Storico** (`#/history`), **Profilo** (`#/profile`), più FAB `+` per registrare rapidamente un pasto.

#### [NEW] [manifest.webmanifest](file:///g:/Il%20mio%20Drive/Progetti/FitApp/manifest.webmanifest)
- Configurato per `/app/fitapp/` con `display: "standalone"`, `start_url: "/app/fitapp/"`, `scope: "/app/fitapp/"`, `id: "/app/fitapp/"`, `background_color: "#050a05"`, `theme_color: "#0b1f12"`, e icone PNG `192×192`, `512×512` (`any` e `maskable`).

#### [NEW] [sw.js](file:///g:/Il%20mio%20Drive/Progetti/FitApp/sw.js)
- Service Worker con precache di tutti gli asset statici locali (`CACHE_NAME = 'fitapp-shell-v1'`), incluse le librerie locali `js/vendor/xlsx.full.min.js` e `js/vendor/zxing.min.js`.
- Strategia Cache-First **solo per richieste same-origin** con fallback su `./index.html` per le navigazioni offline; le chiamate esterne verso Open Food Facts passano direttamente in rete.

#### [NEW] [icons/](file:///g:/Il%20mio%20Drive/Progetti/FitApp/icons/)
- **Icona semplice ispirata a Matrix**: sfondo nero profondo (`#050a05`), sottili tracce verticali verdi stile "digital rain" (`#00ff41` con opacità degradante) e monogramma **"F"** geometrico nitido in verde neon.
- File generati: `icon.svg`, `icon-180.png` (iOS), `icon-192.png`, `icon-512.png`, `icon-512-maskable.png`.

---

### 2. Design System & Stili

#### [NEW] [css/styles.css](file:///g:/Il%20mio%20Drive/Progetti/FitApp/css/styles.css)
- Design pulito e leggibile con tema chiaro/scuro (accento verde smeraldo/Matrix), barre di stato a 3 fasce (`min`–`target`–`max`) con marcatori visivi per lo scostamento nutrizionale, card biometriche + grafico SVG andamento peso, layout mobile-first e modali bottom-sheet ergonomiche.

---

### 3. Logica Applicativa, Open Food Facts, Parser Fitdays & Persistenza

#### [NEW] [js/utils.js](file:///g:/Il%20mio%20Drive/Progetti/FitApp/js/utils.js)
- Helper date locali (`YYYY-MM-DD`, formattazione italiana), UUID, escape HTML, definizione dei 7 macronutrienti della tabella nutrizionale classica e funzioni di calcolo nutrizionale (totali per pasto, totali giornalieri, calcolo scostamento e stato rispetto a `min` / `target` / `max`).

#### [NEW] [js/db.js](file:///g:/Il%20mio%20Drive/Progetti/FitApp/js/db.js)
- Wrapper Promise per IndexedDB (`fitapp-db`) con CRUD per `plan`, `pantry`, `meals`, `biometrics`, `settings` (incluso `profile`), seed del piano alimentare standard al primo avvio, `upsertBiometrics(records)` con conteggio nuove/aggiornate, più `exportData()` e `importData(payload, mode)`.

#### [NEW] [js/off-api.js](file:///g:/Il%20mio%20Drive/Progetti/FitApp/js/off-api.js)
- Client leggero (native `fetch`) per **Open Food Facts**:
  - `searchProducts(query)`: ricerca per nome su `world.openfoodfacts.org` (preferenza Italia `lc=it`, `cc=it`) con normalizzazione dei campi della tabella nutrizionale per 100g (`energy-kcal_100g`, `fat_100g`, `saturated-fat_100g`, `carbohydrates_100g`, `sugars_100g`, `fiber_100g`, `proteins_100g`, `salt_100g`).
  - `fetchProductByBarcode(barcode)`: lookup diretto su `/api/v2/product/{barcode}.json`.
  - Gestione timeout e stato offline con messaggi chiari in italiano.

#### [NEW] [js/barcode-scanner.js](file:///g:/Il%20mio%20Drive/Progetti/FitApp/js/barcode-scanner.js) e [js/vendor/zxing.min.js](file:///g:/Il%20mio%20Drive/Progetti/FitApp/js/vendor/zxing.min.js)
- Scanner barcode cross-platform per fotocamera posteriore (`facingMode: 'environment'`, formati `EAN-13`, `EAN-8`, `UPC-A`, `UPC-E`, `Code 128`):
  - **Motore primario**: API nativa `window.BarcodeDetector` (veloce e integrata su Android Chrome/Edge).
  - **Fallback automatico**: copia locale statica di **ZXing** (`js/vendor/zxing.min.js`, precachata nel Service Worker) per garantire il funzionamento anche su **iOS Safari**, Firefox e browser desktop.
  - Modale con anteprima video, mirino di inquadratura, rilascio automatico della fotocamera (`track.stop()`) alla chiusura o al rilevamento, vibrazione tattile di conferma (`navigator.vibrate`) e gestione chiara dei permessi negati.

#### [NEW] [js/vendor/xlsx.full.min.js](file:///g:/Il%20mio%20Drive/Progetti/FitApp/js/vendor/xlsx.full.min.js) e [js/fitdays-parser.js](file:///g:/Il%20mio%20Drive/Progetti/FitApp/js/fitdays-parser.js)
- **Porting fedele di `fitdays_parser.py` in JavaScript ES Module** (100% client-side e offline):
  - Legge l'`ArrayBuffer` del file selezionato dall'utente tramite SheetJS (`XLSX.read(buffer, { type: 'array', raw: true })`), gestendo automaticamente Excel 97–2003 `.xls` (anche con estensione `.csv`), `.xlsx` e `.csv` testuali.
  - `cleanNumeric(val)`: estrae il numero decimale principale da stringhe tipo `'66.65 (57.3-77.5)kg'`, `'14.5%'`, `'1602.0kcal'`, `'8.2kg/m²'`, ignorando `'-'` / `'--'`.
  - `parseFitdaysDate(val)`: supporta `HH:MM DD/MM/YYYY`, `DD/MM/YYYY HH:MM(:SS)`, `YYYY-MM-DD HH:MM(:SS)`, `YYYY/MM/DD HH:MM`, `DD-MM-YYYY HH:MM`, estrazione regex e numeri seriali Excel.
  - Normalizzazione intestazioni (`toLowerCase().replace(/\s+/g, '_')`) e mapping di tutti i 18 campi numerici + 10 campi segmentali esattamente come in `fitdays_parser.py`.
  - Filtra righe senza data valida o con `weight_kg <= 0` e ordina cronologicamente.

#### [NEW] [js/app.js](file:///g:/Il%20mio%20Drive/Progetti/FitApp/js/app.js)
- Hash router (`#/`, `#/day/YYYY-MM-DD`, `#/pantry`, `#/plan`, `#/history`, `#/profile`).
- Verifica all'avvio della presenza del **Nome** nella scheda personale: se mancante, mostra una modale obbligatoria di benvenuto per inserirlo e salvarlo subito.
- Registrazione Service Worker (`./sw.js`, `scope: './'`), gestione stato online/offline, prompt di installazione PWA e tema.

#### [NEW] [js/ui/dashboard.js](file:///g:/Il%20mio%20Drive/Progetti/FitApp/js/ui/dashboard.js)
- **Pagina iniziale**:
  - **Parte alta dell'app**: intestazione personalizzata che mostra ben visibile il **Nome dell'utente** (es. `"Ciao, <Nome>"`) insieme alla navigazione data.
  - Card principale **Calorie Assorbite** (assunte / target, barra con marcatori `min` e `max`, badge scostamento es. `-240 kcal`, `In target`, `+120 kcal`).
  - Sezione **Macronutrienti** (solo i valori della tabella nutrizionale classica attivi nel piano — nessun micronutriente): valore assunto, target indicativo, range `min–max`, scostamento numerico (`+`/`-`) e stato cromatico (sotto soglia, ottimale, eccesso).
  - Sezione **Pasti di oggi** raggruppati per fascia (Colazione, Spuntino, Pranzo, Merenda, Cena) con dettaglio degli alimenti della dispensa, quantità, calorie e pulsanti modifica/elimina/aggiungi.

#### [NEW] [js/ui/meal-modal.js](file:///g:/Il%20mio%20Drive/Progetti/FitApp/js/ui/meal-modal.js)
- Modale di registrazione/modifica pasto:
  - Scelta fascia pasto, data, orario e note.
  - Ricerca e selezione di **uno o più alimenti dalla dispensa** con campo quantità (`g`/`ml` o selezione rapida della porzione standard) e anteprima in tempo reale di calorie e macronutrienti calcolati.
  - Scorciatoia diretta per creare un alimento in dispensa se la dispensa è vuota o manca un prodotto.

#### [NEW] [js/ui/pantry.js](file:///g:/Il%20mio%20Drive/Progetti/FitApp/js/ui/pantry.js)
- Elenco ricercabile degli alimenti in dispensa con riepilogo rapido per 100g.
- Scheda **Cerca su Open Food Facts** (per nome, codice a barre manuale o **pulsante Scansiona barcode da fotocamera**) con anteprima e importazione 1-click in dispensa.
- Form completo di creazione/modifica alimento con i campi della classica tabella nutrizionale per 100g/100ml (Energia kcal, Grassi, Grassi saturi, Carboidrati, Zuccheri, Fibre, Proteine, Sale) e porzione standard.

#### [NEW] [js/ui/plan.js](file:///g:/Il%20mio%20Drive/Progetti/FitApp/js/ui/plan.js)
- Editor del **Piano Alimentare Giornaliero**:
  - Impostazione **Fabbisogno calorico** (`min`, `indicativo`, `max` in `kcal`), mostrando come riferimento anche l'eventuale **BMR** rilevato dall'ultima importazione Fitdays.
  - Card/righe per i **macronutrienti della tabella nutrizionale** con toggle attivo/disattivo, modifica di `min`, `indicativo`, `max` e validazione (`min ≤ indicativo ≤ max`).

#### [NEW] [js/ui/history.js](file:///g:/Il%20mio%20Drive/Progetti/FitApp/js/ui/history.js)
- Riepilogo cronologico dei giorni registrati con calorie assorbite, scostamento dal fabbisogno e click per aprire il dettaglio di quel giorno nella pagina iniziale (`#/day/YYYY-MM-DD`).

#### [NEW] [js/ui/profile.js](file:///g:/Il%20mio%20Drive/Progetti/FitApp/js/ui/profile.js)
- **Scheda Personale**:
  - Campo **Nome** (**obbligatorio**, validazione non vuoto) con salvataggio immediato e aggiornamento istantaneo nell'intestazione della prima pagina.
  - Sezione **Dati Biometrici (Fitdays)**:
    - Pulsante **Importa file Fitdays** (accetta `.xls`, `.csv`, `.xlsx`) con feedback dettagliato (nuove / aggiornate / errori).
    - Card con ultima misurazione (Peso, BMI, Grasso corporeo %, Massa muscolare, Grasso viscerale, Acqua %, BMR, Età corporea, Punteggio corporeo, Peso target consigliato + sezione espandibile per gli altri parametri e analisi segmentale).
    - Grafico SVG dell'andamento peso + lista storica delle misurazioni con possibilità di eliminarne una o svuotare lo storico biometrico.
  - Tema (Sistema / Chiaro / Scuro).
  - **Export/Import Backup JSON** (profilo + biometria + piano + dispensa + pasti), reset dati con conferma.
  - Stato PWA/Service Worker, pulsante **Installa FitApp** (Android/Chrome) e istruzioni iOS.

---

### 4. Server di Test Locale & Script di Deploy Incrementale FTP/FTPS

#### [NEW] [dev-server.mjs](file:///g:/Il%20mio%20Drive/Progetti/FitApp/dev-server.mjs)
- Server HTTP statico locale (Node.js, zero dipendenze) che monta il progetto su `http://localhost:8080/app/fitapp/` senza URL rewrite SPA.

#### [NEW] [deploy_ftp.py](file:///g:/Il%20mio%20Drive/Progetti/FitApp/deploy_ftp.py)
- Script Python 3 (solo libreria standard `ftplib.FTP_TLS` / `ftplib.FTP`) che legge `ftp_config.json` (`host`, `port`, `username`, `password`, `remote_dir`, `use_ftps`, `passive_mode`, `timeout`).
- Rileva i file **creati o modificati** confrontando gli hash `SHA-256` con `.ftp_deploy_state.json`, crea automaticamente le directory remote mancanti ed esclude rigorosamente file locali/sensibili (`ftp_config.json`, `.ftp_deploy_state.json`, `deploy_ftp.py`, `dev-server.mjs`, `fitdays_parser.py`, `.gitignore`, `.gitattributes`, `README.md`, `implementation_plan.md`).
- Supporta `--dry-run`, `--force` e `--insecure`.

#### [NEW] [.gitignore](file:///g:/Il%20mio%20Drive/Progetti/FitApp/.gitignore) e [README.md](file:///g:/Il%20mio%20Drive/Progetti/FitApp/README.md)
- `.gitignore` protegge `ftp_config.json` e `.ftp_deploy_state.json`.
- `README.md` documenta test locale e deploy FTP.

---

## Piano di Verifica

### 1. Verifica Locale su `/app/fitapp/`
- Avviare `node dev-server.mjs` e aprire `http://localhost:8080/app/fitapp/`.
- Verificare assenza di errori console / 404, validità di `manifest.webmanifest`, icone Matrix e registrazione di `sw.js` con scope `/app/fitapp/`.

### 2. Verifica Funzionale End-to-End nel Browser
1. **Scheda Personale & Nome obbligatorio**: al primo avvio verificare la richiesta del nome obbligatorio e che il nome compaia nella parte alta della prima pagina; modificarlo in `#/profile` (verificando anche il blocco del salvataggio se vuoto) e controllare l'aggiornamento in home.
2. **Importazione Biometrica Fitdays (`#/profile`)**:
   - Generare un file di test Excel 97–2003 `.xls` (anche rinominato `.csv`) con intestazioni e formati reali di Fitdays (`08:01 30/03/2024`, `66.65 (57.3-77.5)kg`, `14.5%`, `1602.0kcal`, ecc.) e testare l'importazione lato client.
   - Verificare parsing di tutti i campi, visualizzazione ultima misurazione, grafico SVG andamento peso, deduplicazione alla seconda importazione e persistenza in IndexedDB.
3. **Piano Alimentare (`#/plan`)**: modificare fabbisogno calorico e `min`/`target`/`max` dei macronutrienti (verificando l'assenza di micronutrienti e la visualizzazione del riferimento BMR da Fitdays), salvare e ricaricare la pagina.
4. **Dispensa (`#/pantry`)**:
   - Aggiungere un alimento manualmente con i valori della tabella nutrizionale classica.
   - Eseguire una ricerca su **Open Food Facts** (per nome o codice a barre), importare un prodotto in dispensa e verificarne il salvataggio in IndexedDB.
5. **Registrazione Pasti**: registrare Colazione e Pranzo selezionando alimenti dalla dispensa con quantità specifiche (es. `60g`, `150g`) e verificare il calcolo automatico di calorie e macronutrienti.
6. **Pagina Iniziale (`#/`)**: verificare nome utente in alto, resoconto giornaliero con **soli macronutrienti** (nessun micronutriente), barre `min–target–max`, scostamenti numerici rispetto al piano alimentare e stato cromatico (sotto/in range/oltre).
7. **Backup & Offline**: testare Export/Import JSON (inclusi i dati biometrici) e verificare la cache del Service Worker.

### 3. Verifica Script Deploy FTP (`deploy_ftp.py`)
- Eseguire `python deploy_ftp.py --dry-run` verificando la lista file `NEW` (incluso `js/vendor/xlsx.full.min.js`) e l'esclusione di `ftp_config.json`, `fitdays_parser.py`, `implementation_plan.md` e degli script di sviluppo.
- Su tua conferma esplicita dopo la verifica locale, eseguire `python deploy_ftp.py` per caricare i file sul server FTP configurato.
