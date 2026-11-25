# Piano di Implementazione — FitApp (PWA Piano Alimentare, Dispensa e Diario Pasti)

## Obiettivo

Creare **FitApp**, una Progressive Web App (PWA) 100% statica sviluppata in **Vanilla HTML, CSS e JavaScript (ES Modules)** senza alcun build step, installabile su dispositivi mobili (Android e iOS), funzionante **offline** e pronta per il deploy sul server statico al sottopercorso `/app/fitapp/` tramite lo script incrementale `deploy_ftp.py`.

### Macro Funzionalità

1. **Pagina Iniziale — Resoconto Giornaliero (`#/`)**:
   - Mostra quanto mangiato nella giornata (con navigazione data `<`, calendario, `Oggi`, `>`).
   - Riepilogo **calorie assorbite** rispetto al fabbisogno calorico del piano alimentare.
   - Riepilogo di **tutti i macronutrienti e micronutrienti** configurati nel piano (proteine, carboidrati, grassi, fibre, zuccheri, sodio, vitamine, minerali) con indicazione chiara di **assunto**, **target indicativo**, **range min–max** e **scostamento** (sotto il minimo / nel range / sopra il massimo).
   - Elenco dei pasti della giornata (Colazione, Spuntino, Pranzo, Merenda, Cena) con dettaglio degli alimenti consumati e accesso rapido alla registrazione di nuovi pasti.

2. **Gestione del Piano Alimentare (`#/plan`)**:
   - Definizione del **fabbisogno calorico giornaliero** (valore indicativo, minimo e massimo in `kcal`).
   - Definizione del dosaggio giornaliero di **macronutrienti e micronutrienti** (es. Proteine, Carboidrati, Zuccheri, Grassi, Grassi saturi, Fibre, Sodio/Sale, Vitamina C, Vitamina D, Calcio, Ferro — più possibilità di attivare/disattivare o aggiungere nutrienti personalizzati).
   - Per ogni voce: **quantità indicativa (target)**, **misura minima (`min`)** e **misura massima (`max`)** con unità di misura (`g`, `mg`, `µg`, `kcal`).

3. **Gestione della Dispensa (`#/pantry`) con Open Food Facts**:
   - Catalogo locale (IndexedDB) dei cibi disponibili con i relativi **valori nutrizionali per 100g / 100ml** e porzione standard opzionale (es. `1 vasetto = 125g`).
   - Creazione, modifica, ricerca locale ed eliminazione manuale degli alimenti.
   - **Integrazione Open Food Facts** (quando online): ricerca prodotti per **nome** o per **codice a barre (EAN)** tramite le API pubbliche di Open Food Facts (`world.openfoodfacts.org`), anteprima dei valori nutrizionali e salvataggio in 1 click nella dispensa locale (dopodiché l'alimento è usabile **100% offline**).

4. **Registrazione dei Pasti (`+ Registra pasto`)**:
   - Selezione data, fascia pasto (Colazione, Spuntino mattina, Pranzo, Merenda, Cena, Altro) e orario.
   - Selezione di uno o più **alimenti dalla dispensa** con indicazione della **quantità** (in `g`/`ml` oppure in multipli della porzione standard).
   - Calcolo automatico istantaneo di calorie e di tutti i macro/micronutrienti in proporzione alla quantità inserita.
   - Modifica ed eliminazione dei pasti registrati, più accesso allo **Storico (`#/history`)** per consultare i giorni passati.

---

## Decisioni Tecniche e Revisione Utente

> [!IMPORTANT]
> **Deploy sotto `/app/fitapp/` & Installabilità Mobile**:
> - `manifest.webmanifest` userà `id`, `start_url` e `scope` su `/app/fitapp/` con icone PNG (`192×192`, `512×512`, `512×512 maskable`) e `apple-touch-icon` (`180×180`) in stile **Matrix**.
> - `sw.js` sarà registrato con `scope: './'` e applicherà il precache Cache-First solo alle richieste **same-origin** (app shell 100% offline), lasciando passare in rete le chiamate a `world.openfoodfacts.org` quando si cerca un nuovo alimento online.
> - In produzione su smartphone, l'installabilità PWA richiede **HTTPS** sul server finale.

> [!NOTE]
> **Coerenza dello storico pasti**: Quando registri un alimento della dispensa in un pasto, FitApp salva sia il riferimento (`foodId`) sia uno snapshot dei valori per 100g al momento della registrazione, così eventuali modifiche future in dispensa non alterano i giorni già trascorsi.

---

## Architettura Applicativa

```mermaid
flowchart TD
    Browser["Browser / PWA (/app/fitapp/)"] --> SW["sw.js (Same-Origin Cache-First)"]
    Browser --> App["js/app.js (Hash Router + Install Prompt)"]
    App --> Home["js/ui/dashboard.js\nResoconto Giornaliero & Scostamenti"]
    App --> Pantry["js/ui/pantry.js\nDispensa + Open Food Facts"]
    App --> Plan["js/ui/plan.js\nPiano Alimentare (Min / Target / Max)"]
    App --> History["js/ui/history.js\nStorico Giorni"]
    App --> Settings["js/ui/settings.js\nBackup JSON, Tema, Stato PWA"]
    Home --> MealModal["js/ui/meal-modal.js\nRegistrazione Pasti da Dispensa"]
    Pantry --> OFF["js/off-api.js\nOpen Food Facts API (solo online)"]
    Home & Pantry & Plan & History & Settings & MealModal --> DB["js/db.js\nIndexedDB (fitapp-db)"]
```

### Modello Dati (IndexedDB — `fitapp-db`, v1)

1. **Object Store `plan`** (record singolo `id: 'default'`):
   ```json
   {
     "id": "default",
     "calories": { "min": 1800, "target": 2000, "max": 2200, "unit": "kcal" },
     "nutrients": [
       { "key": "protein", "label": "Proteine", "unit": "g", "group": "macro", "min": 100, "target": 125, "max": 150, "enabled": true },
       { "key": "carbs", "label": "Carboidrati", "unit": "g", "group": "macro", "min": 180, "target": 220, "max": 260, "enabled": true },
       { "key": "fat", "label": "Grassi", "unit": "g", "group": "macro", "min": 50, "target": 65, "max": 80, "enabled": true },
       { "key": "saturatedFat", "label": "Grassi saturi", "unit": "g", "group": "macro", "min": 0, "target": 15, "max": 22, "enabled": true },
       { "key": "sugars", "label": "Zuccheri", "unit": "g", "group": "macro", "min": 0, "target": 30, "max": 50, "enabled": true },
       { "key": "fiber", "label": "Fibre", "unit": "g", "group": "macro", "min": 25, "target": 30, "max": 45, "enabled": true },
       { "key": "sodium", "label": "Sodio", "unit": "mg", "group": "micro", "min": 500, "target": 1500, "max": 2300, "enabled": true },
       { "key": "vitaminC", "label": "Vitamina C", "unit": "mg", "group": "micro", "min": 75, "target": 90, "max": 2000, "enabled": true },
       { "key": "vitaminD", "label": "Vitamina D", "unit": "µg", "group": "micro", "min": 10, "target": 15, "max": 100, "enabled": true },
       { "key": "calcium", "label": "Calcio", "unit": "mg", "group": "micro", "min": 800, "target": 1000, "max": 2500, "enabled": true },
       { "key": "iron", "label": "Ferro", "unit": "mg", "group": "micro", "min": 8, "target": 14, "max": 45, "enabled": true }
     ],
     "updatedAt": 1795612500000
   }
   ```
   - L'utente può modificare `min`, `target`, `max`, attivare/disattivare qualsiasi nutriente e aggiungere nutrienti personalizzati (es. Vitamina B12, Magnesio, Potassio, Omega-3).

2. **Object Store `pantry`** (keyPath: `id`, indice `by_name`, `by_barcode`):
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
       "protein": 13.5,
       "carbs": 59,
       "fat": 7,
       "saturatedFat": 1.3,
       "sugars": 1.1,
       "fiber": 10,
       "sodium": 5,
       "vitaminC": 0,
       "vitaminD": 0,
       "calcium": 54,
       "iron": 4.7
     },
     "createdAt": 1795612500000,
     "updatedAt": 1795612500000
   }
   ```

3. **Object Store `meals`** (keyPath: `id`, indice `by_date`):
   ```json
   {
     "id": "uuid-v4",
     "date": "2026-11-25",
     "category": "breakfast",
     "time": "08:00",
     "notes": "",
     "items": [
       {
         "foodId": "uuid-v4",
         "name": "Fiocchi d'avena integrali",
         "unit": "g",
         "quantity": 60,
         "per100": { "calories": 370, "protein": 13.5, "carbs": 59, "fat": 7, "..." : 0 }
       }
     ],
     "createdAt": 1795612500000,
     "updatedAt": 1795612500000
   }
   ```

4. **Object Store `settings`** (keyPath: `key`):
   - `theme`: `'auto' | 'light' | 'dark'`

5. **Backup JSON (Export / Import)**:
   - Esporta e importa in un unico file `.json` versione 1: `plan`, `pantry`, `meals` e `settings`, con validazione e modalità *Unisci (Merge)* o *Sostituisci (Replace)*.

---

## Modifiche Proposte

### 1. Core PWA, Installabilità Mobile, Offline & Icona Matrix

#### [NEW] [index.html](file:///g:/Il%20mio%20Drive/Progetti/FitApp/index.html)
- Shell HTML5 mobile-first con meta tag completi per Android e iOS (`manifest`, `apple-touch-icon`, `theme-color`, `apple-mobile-web-app-capable`, `viewport-fit=cover`).
- Bottom navigation bar a 5 voci compatte: **Oggi** (`#/`), **Dispensa** (`#/pantry`), **Piano** (`#/plan`), **Storico** (`#/history`), **Altro** (`#/settings`), più FAB `+` per registrare rapidamente un pasto.

#### [NEW] [manifest.webmanifest](file:///g:/Il%20mio%20Drive/Progetti/FitApp/manifest.webmanifest)
- Configurato per `/app/fitapp/` con `display: "standalone"`, `start_url: "/app/fitapp/"`, `scope: "/app/fitapp/"`, `id: "/app/fitapp/"`, `background_color: "#050a05"`, `theme_color: "#0b1f12"`, e icone PNG `192×192`, `512×512` (`any` e `maskable`).

#### [NEW] [sw.js](file:///g:/Il%20mio%20Drive/Progetti/FitApp/sw.js)
- Service Worker con precache di tutti gli asset statici locali (`CACHE_NAME = 'fitapp-shell-v1'`).
- Strategia Cache-First **solo per richieste same-origin** con fallback su `./index.html` per le navigazioni offline; le chiamate esterne verso Open Food Facts passano direttamente in rete.

#### [NEW] [icons/](file:///g:/Il%20mio%20Drive/Progetti/FitApp/icons/)
- **Icona semplice ispirata a Matrix**: sfondo nero profondo (`#050a05`), sottili tracce verticali verdi stile "digital rain" (`#00ff41` con opacità degradante) e monogramma **"F"** geometrico nitido in verde neon.
- File generati: `icon.svg`, `icon-180.png` (iOS), `icon-192.png`, `icon-512.png`, `icon-512-maskable.png`.

---

### 2. Design System & Stili

#### [NEW] [css/styles.css](file:///g:/Il%20mio%20Drive/Progetti/FitApp/css/styles.css)
- Design pulito e leggibile con tema chiaro/scuro (accento verde smeraldo/Matrix), barre di stato a 3 fasce (`min`–`target`–`max`) con marcatori visivi per lo scostamento nutrizionale, card compatte mobile-first e modali bottom-sheet ergonomiche.

---

### 3. Logica Applicativa, Open Food Facts & Persistenza

#### [NEW] [js/utils.js](file:///g:/Il%20mio%20Drive/Progetti/FitApp/js/utils.js)
- Helper date locali (`YYYY-MM-DD`, formattazione italiana), UUID, escape HTML, definizione dei nutrienti predefiniti e funzioni di calcolo nutrizionale (totali per pasto, totali giornalieri, calcolo scostamento e stato rispetto a `min` / `target` / `max`).

#### [NEW] [js/db.js](file:///g:/Il%20mio%20Drive/Progetti/FitApp/js/db.js)
- Wrapper Promise per IndexedDB (`fitapp-db`) con CRUD per `plan`, `pantry`, `meals`, `settings`, seed opzionale del piano alimentare standard al primo avvio, più `exportData()` e `importData(payload, mode)`.

#### [NEW] [js/off-api.js](file:///g:/Il%20mio%20Drive/Progetti/FitApp/js/off-api.js)
- Client leggero (native `fetch`) per **Open Food Facts**:
  - `searchProducts(query)`: ricerca per nome su `world.openfoodfacts.org` (preferenza Italia `lc=it`, `cc=it`) con normalizzazione dei `nutriments` per 100g (kcal, proteine, carboidrati, zuccheri, grassi, grassi saturi, fibre, sodio in mg, vitamina C in mg, vitamina D in µg, calcio in mg, ferro in mg).
  - `fetchProductByBarcode(barcode)`: lookup diretto su `/api/v2/product/{barcode}.json`.
  - Gestione timeout e stato offline con messaggi chiari in italiano.

#### [NEW] [js/app.js](file:///g:/Il%20mio%20Drive/Progetti/FitApp/js/app.js)
- Hash router (`#/`, `#/day/YYYY-MM-DD`, `#/pantry`, `#/plan`, `#/history`, `#/settings`).
- Registrazione Service Worker (`./sw.js`, `scope: './'`), gestione stato online/offline, prompt di installazione PWA e tema.

#### [NEW] [js/ui/dashboard.js](file:///g:/Il%20mio%20Drive/Progetti/FitApp/js/ui/dashboard.js)
- **Pagina iniziale**:
  - Navigazione data e card principale **Calorie Assorbite** (assunte / target, barra con marcatori `min` e `max`, badge scostamento es. `-240 kcal`, `In target`, `+120 kcal`).
  - Sezione **Macronutrienti** e **Micronutrienti / Vitamine** del piano con: valore assunto, target indicativo, range `min–max`, scostamento numerico (`+`/`-`) e stato cromatico (sotto soglia, ottimale, eccesso).
  - Sezione **Pasti di oggi** raggruppati per fascia (Colazione, Spuntino, Pranzo, Merenda, Cena) con dettaglio degli alimenti della dispensa, quantità, calorie e pulsanti modifica/elimina/aggiungi.

#### [NEW] [js/ui/meal-modal.js](file:///g:/Il%20mio%20Drive/Progetti/FitApp/js/ui/meal-modal.js)
- Modale di registrazione/modifica pasto:
  - Scelta fascia pasto, data, orario e note.
  - Ricerca e selezione di **uno o più alimenti dalla dispensa** con campo quantità (`g`/`ml` o selezione rapida della porzione standard) e anteprima in tempo reale dei valori nutrizionali calcolati.
  - Scorciatoia diretta per creare un alimento in dispensa se la dispensa è vuota o manca un prodotto.

#### [NEW] [js/ui/pantry.js](file:///g:/Il%20mio%20Drive/Progetti/FitApp/js/ui/pantry.js)
- Elenco ricercabile degli alimenti in dispensa con riepilogo rapido per 100g.
- Scheda **Cerca su Open Food Facts** (per nome o codice a barre) con anteprima e importazione 1-click in dispensa.
- Form completo di creazione/modifica alimento (nome, marca, barcode, unità `g`/`ml`, porzione standard, valori nutrizionali per 100g per tutti i nutrienti attivi nel piano).

#### [NEW] [js/ui/plan.js](file:///g:/Il%20mio%20Drive/Progetti/FitApp/js/ui/plan.js)
- Editor del **Piano Alimentare Giornaliero**:
  - Impostazione **Fabbisogno calorico** (`min`, `indicativo`, `max` in `kcal`).
  - Tabella/card per tutti i **macro e micronutrienti** con toggle attivo/disattivo, modifica di `min`, `indicativo`, `max`, validazione (`min ≤ indicativo ≤ max`) e pulsante **+ Aggiungi nutriente personalizzato**.

#### [NEW] [js/ui/history.js](file:///g:/Il%20mio%20Drive/Progetti/FitApp/js/ui/history.js)
- Riepilogo cronologico dei giorni registrati con calorie assorbite, scostamento dal fabbisogno e click per aprire il dettaglio di quel giorno nella pagina iniziale (`#/day/YYYY-MM-DD`).

#### [NEW] [js/ui/settings.js](file:///g:/Il%20mio%20Drive/Progetti/FitApp/js/ui/settings.js)
- Tema (Sistema / Chiaro / Scuro), **Export/Import Backup JSON** (piano + dispensa + pasti), reset dati con conferma, stato PWA/Service Worker, pulsante **Installa FitApp** (Android/Chrome) e istruzioni iOS.

---

### 4. Server di Test Locale & Script di Deploy Incrementale FTP/FTPS

#### [NEW] [dev-server.mjs](file:///g:/Il%20mio%20Drive/Progetti/FitApp/dev-server.mjs)
- Server HTTP statico locale (Node.js, zero dipendenze) che monta il progetto su `http://localhost:8080/app/fitapp/` senza URL rewrite SPA.

#### [NEW] [deploy_ftp.py](file:///g:/Il%20mio%20Drive/Progetti/FitApp/deploy_ftp.py)
- Script Python 3 (solo libreria standard `ftplib.FTP_TLS` / `ftplib.FTP`) che legge `ftp_config.json` (`host`, `port`, `username`, `password`, `remote_dir`, `use_ftps`, `passive_mode`, `timeout`).
- Rileva i file **creati o modificati** confrontando gli hash `SHA-256` con `.ftp_deploy_state.json`, crea automaticamente le directory remote mancanti ed esclude rigorosamente file locali/sensibili (`ftp_config.json`, `.ftp_deploy_state.json`, `deploy_ftp.py`, `dev-server.mjs`, `.gitignore`, `README.md`, `implementation_plan.md`).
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
1. **Piano Alimentare (`#/plan`)**: modificare fabbisogno calorico e `min`/`target`/`max` di un macro e un micronutriente, salvare e ricaricare la pagina.
2. **Dispensa (`#/pantry`)**:
   - Aggiungere un alimento manualmente con valori nutrizionali.
   - Eseguire una ricerca su **Open Food Facts** (per nome o codice a barre), importare un prodotto in dispensa e verificarne il salvataggio in IndexedDB.
3. **Registrazione Pasti**: registrare Colazione e Pranzo selezionando alimenti dalla dispensa con quantità specifiche (es. `60g`, `150g`) e verificare il calcolo automatico di calorie e nutrienti.
4. **Pagina Iniziale (`#/`)**: verificare resoconto giornaliero, barre `min–target–max`, scostamenti numerici rispetto al piano alimentare e stato cromatico (sotto/in range/oltre).
5. **Backup & Offline**: testare Export/Import JSON e verificare la cache del Service Worker.

### 3. Verifica Script Deploy FTP (`deploy_ftp.py`)
- Eseguire `python deploy_ftp.py --dry-run` verificando la lista file `NEW` e l'esclusione di `ftp_config.json`, `implementation_plan.md` e degli script di sviluppo.
- Su tua conferma esplicita dopo la verifica locale, eseguire `python deploy_ftp.py` per caricare i file sul server FTP configurato.
