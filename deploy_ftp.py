#!/usr/bin/env python3
"""
Deploy incrementale FTP/FTPS per FitApp.
Legge ftp_config.json e carica sul server remoto solo i file creati o modificati
rispetto all'ultimo deploy salvato in .ftp_deploy_state.json.
"""

import argparse
import ftplib
import hashlib
import json
import posixpath
import ssl
import sys
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent
STATE_FILE = ROOT_DIR / ".ftp_deploy_state.json"

EXCLUDED_FILES = {
    "ftp_config.json",
    ".ftp_deploy_state.json",
    "deploy_ftp.py",
    "dev-server.mjs",
    "fitdays_parser.py",
    "implementation_plan.md",
    "README.md",
    ".gitignore",
    ".gitattributes",
}

EXCLUDED_DIRS = {
    ".git",
    "__pycache__",
    ".vscode",
    "node_modules",
}

EXCLUDED_EXTENSIONS = {
    ".csv",
    ".xls",
    ".xlsx",
    ".pyc",
    ".log",
}


class ReusedSessionFTP_TLS(ftplib.FTP_TLS):
    """FTP_TLS subclass supporting TLS session reuse on data connections."""

    def ntransfercmd(self, cmd, rest=None):
        conn, size = ftplib.FTP.ntransfercmd(self, cmd, rest)
        if self._prot_p:
            conn = self.context.wrap_socket(
                conn,
                server_hostname=self.host,
                session=self.sock.session,
            )
        return conn, size


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def collect_deployable_files() -> list[Path]:
    files = []
    for path in sorted(ROOT_DIR.rglob("*")):
        if not path.is_file():
            continue
        rel = path.relative_to(ROOT_DIR)
        parts = rel.parts
        if any(part in EXCLUDED_DIRS or part.startswith(".") for part in parts[:-1]):
            continue
        if rel.name.startswith(".") or rel.name in EXCLUDED_FILES:
            continue
        if len(parts) == 1 and rel.suffix.lower() in EXCLUDED_EXTENSIONS:
            continue
        files.append(path)
    return files


def load_state() -> dict:
    if not STATE_FILE.exists():
        return {}
    try:
        return json.loads(STATE_FILE.read_text(encoding="utf-8"))
    except Exception:
        return {}


def save_state(state: dict) -> None:
    STATE_FILE.write_text(json.dumps(state, indent=2, sort_keys=True), encoding="utf-8")


def ensure_remote_dir(ftp: ftplib.FTP, remote_path: str, created_cache: set[str]) -> None:
    norm = posixpath.normpath(remote_path)
    if norm in ("", ".", "/") or norm in created_cache:
        return
    parts = [p for p in norm.split("/") if p]
    current = "/" if norm.startswith("/") else ""
    for part in parts:
        current = posixpath.join(current, part) if current else part
        if current in created_cache:
            continue
        try:
            ftp.cwd(current)
        except ftplib.error_perm:
            ftp.mkd(current)
            ftp.cwd(current)
        created_cache.add(current)


def connect_ftp(cfg: dict, insecure: bool = False) -> ftplib.FTP:
    host = cfg["host"]
    port = int(cfg.get("port", 21))
    username = cfg["username"]
    password = cfg["password"]
    use_ftps = bool(cfg.get("use_ftps", True))
    passive_mode = bool(cfg.get("passive_mode", True))
    timeout = int(cfg.get("timeout", 30))

    if use_ftps:
        ctx = ssl.create_default_context()
        if insecure:
            ctx.check_hostname = False
            ctx.verify_mode = ssl.CERT_NONE
        ftp = ReusedSessionFTP_TLS(context=ctx)
        ftp.connect(host=host, port=port, timeout=timeout)
        ftp.login(user=username, passwd=password)
        ftp.prot_p()
    else:
        ftp = ftplib.FTP()
        ftp.connect(host=host, port=port, timeout=timeout)
        ftp.login(user=username, passwd=password)

    ftp.set_pasv(passive_mode)
    return ftp


def main() -> int:
    parser = argparse.ArgumentParser(description="Carica su FTP i file creati o modificati di FitApp.")
    parser.add_argument("--config", default=str(ROOT_DIR / "ftp_config.json"), help="Percorso a ftp_config.json")
    parser.add_argument("--dry-run", action="store_true", help="Mostra i file da caricare senza effettuare upload")
    parser.add_argument("--force", action="store_true", help="Carica tutti i file ignorando lo stato locale")
    parser.add_argument("--insecure", action="store_true", help="Disabilita la verifica del certificato SSL per FTPS")
    args = parser.parse_args()

    cfg_path = Path(args.config)
    if not cfg_path.exists():
        print(f"Errore: file di configurazione non trovato: {cfg_path}", file=sys.stderr)
        return 1

    cfg = json.loads(cfg_path.read_text(encoding="utf-8"))
    remote_root = cfg.get("remote_dir", "/public_html/app/fitapp").rstrip("/") or "/"

    state = {} if args.force else load_state()
    files = collect_deployable_files()

    to_upload = []
    skipped = []

    for path in files:
        rel_posix = path.relative_to(ROOT_DIR).as_posix()
        digest = sha256_file(path)
        prev = state.get(rel_posix)
        if prev is None:
            to_upload.append((path, rel_posix, digest, "NEW"))
        elif prev.get("sha256") != digest:
            to_upload.append((path, rel_posix, digest, "MODIFIED"))
        else:
            skipped.append(rel_posix)

    print(f"Destinazione FTP: {cfg['host']}:{cfg.get('port', 21)}{remote_root} (FTPS={cfg.get('use_ftps', True)})")
    print(f"File da caricare: {len(to_upload)} | Invariati: {len(skipped)}")

    for _, rel_posix, _, status in to_upload:
        print(f"  [{status}] {rel_posix}")

    if args.dry_run:
        print("\nModalita --dry-run attiva: nessun file caricato.")
        return 0

    if not to_upload:
        print("Nessun file nuovo o modificato da caricare.")
        return 0

    uploaded = 0
    errors = 0
    created_dirs: set[str] = set()
    ftp = None

    try:
        ftp = connect_ftp(cfg, insecure=args.insecure)
        ensure_remote_dir(ftp, remote_root, created_dirs)

        for path, rel_posix, digest, status in to_upload:
            remote_file = posixpath.join(remote_root, rel_posix)
            remote_parent = posixpath.dirname(remote_file)
            try:
                ensure_remote_dir(ftp, remote_parent, created_dirs)
                with path.open("rb") as f:
                    ftp.storbinary(f"STOR {remote_file}", f)
                state[rel_posix] = {
                    "sha256": digest,
                    "size": path.stat().st_size,
                }
                save_state(state)
                uploaded += 1
                print(f"  OK [{status}] -> {remote_file}")
            except Exception as exc:
                errors += 1
                print(f"  ERRORE [{rel_posix}]: {exc}", file=sys.stderr)
    finally:
        if ftp is not None:
            try:
                ftp.quit()
            except Exception:
                pass

    print(f"\nRiepilogo: Caricati={uploaded}, Saltati={len(skipped)}, Errori={errors}")
    return 0 if errors == 0 else 2


if __name__ == "__main__":
    raise SystemExit(main())
