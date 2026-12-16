# FitApp (PWA Diario Alimentare)

Progressive Web App 100% statica (Vanilla HTML, CSS, JavaScript ES Modules, zero build step) progettata per essere pubblicata al sottopercorso `/app/fitapp/`.

## Funzionalità principali
- **Pagina iniziale (`#/`)**: nome utente in alto, calorie assorbite, macronutrienti della classica tabella nutrizionale con scostamento dal piano (`min` / `indicativo` / `max`) e pasti del giorno.
- **Piano alimentare (`#/plan`)**: fabbisogno calorico e dosaggio giornaliero dei macronutrienti.
- **Dispensa (`#/pantry`)**: gestione alimenti offline + ricerca su **Open Food Facts** per nome, codice a barre o **scansione barcode da fotocamera** (Android + iOS).
- **Scheda personale (`#/profile`)**: nome obbligatorio, importazione dati biometrici da **Fitdays** (`.xls`/`.csv`/`.xlsx`), grafico andamento peso, backup Export/Import JSON e stato PWA.

## Test locale su `/app/fitapp/`
```powershell
node dev-server.mjs
```
Apri `http://localhost:8080/app/fitapp/`.

## Deploy incrementale FTP / FTPS
Lo script `deploy_ftp.py` legge `ftp_config.json` e carica solo i file creati o modificati (escludendo automaticamente `ftp_config.json`, script di sviluppo e file Fitdays locali):
```powershell
python deploy_ftp.py --dry-run
python deploy_ftp.py
```
Opzioni utili: `--force` (ricarica tutto), `--insecure` (se il server FTPS usa certificato autofirmato).
