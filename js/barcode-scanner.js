import { loadScriptOnce } from './utils.js';

export function openBarcodeScanner(onDetected) {
  const modalRoot = document.getElementById('modal-root');
  if (!modalRoot) return;

  let stream = null;
  let rafId = null;
  let zxingReader = null;
  let closed = false;

  function cleanup() {
    closed = true;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    if (zxingReader) {
      try {
        zxingReader.reset();
      } catch (_) {}
      zxingReader = null;
    }
    if (stream) {
      stream.getTracks().forEach((t) => t.stop());
      stream = null;
    }
    modalRoot.classList.add('hidden');
    modalRoot.innerHTML = '';
  }

  modalRoot.innerHTML = `
    <div class="modal-sheet">
      <div class="modal-header">
        <h2>Scansiona codice a barre</h2>
        <button type="button" class="btn btn-ghost btn-sm" id="scanner-close-btn">Chiudi</button>
      </div>
      <div class="modal-body">
        <div class="scanner-box">
          <video id="scanner-video" class="scanner-video" playsinline muted autoplay></video>
          <div class="scanner-reticle">
            <div class="scanner-line"></div>
          </div>
        </div>
        <p class="muted" id="scanner-status" style="margin:10px 0 0; text-align:center;">
          Avvio fotocamera posteriore…
        </p>
      </div>
    </div>
  `;
  modalRoot.classList.remove('hidden');

  const videoEl = modalRoot.querySelector('#scanner-video');
  const statusEl = modalRoot.querySelector('#scanner-status');
  modalRoot.querySelector('#scanner-close-btn').addEventListener('click', cleanup);
  modalRoot.addEventListener('click', (e) => {
    if (e.target === modalRoot) cleanup();
  }, { once: true });

  function handleFound(rawCode) {
    if (closed) return;
    const code = String(rawCode || '').trim();
    if (!code) return;
    if (navigator.vibrate) {
      try { navigator.vibrate(80); } catch (_) {}
    }
    cleanup();
    onDetected(code);
  }

  async function start() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      statusEl.textContent = 'Fotocamera non supportata da questo browser o connessione non HTTPS.';
      return;
    }

    const useNative = 'BarcodeDetector' in window;

    if (useNative) {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });
        if (closed) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        videoEl.srcObject = stream;
        await videoEl.play();
        const detector = new window.BarcodeDetector({
          formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128'],
        });
        statusEl.textContent = 'Inquadra il codice a barre dentro il riquadro verde.';

        const tick = async () => {
          if (closed) return;
          if (videoEl.readyState >= 2) {
            try {
              const codes = await detector.detect(videoEl);
              if (codes && codes.length > 0 && codes[0].rawValue) {
                handleFound(codes[0].rawValue);
                return;
              }
            } catch (_) {}
          }
          rafId = requestAnimationFrame(tick);
        };
        rafId = requestAnimationFrame(tick);
        return;
      } catch (err) {
        // Fall through to ZXing or show permission error
        if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
          statusEl.textContent = 'Permesso fotocamera negato. Abilitalo dalle impostazioni del browser.';
          return;
        }
      }
    }

    // Fallback: vendored ZXing (iOS Safari, Firefox, desktop)
    try {
      statusEl.textContent = 'Caricamento scanner compatibile…';
      if (!window.ZXing) {
        await loadScriptOnce('./js/vendor/zxing.min.js');
      }
      if (closed) return;
      if (!window.ZXing || !window.ZXing.BrowserMultiFormatReader) {
        throw new Error('Scanner ZXing non disponibile');
      }
      zxingReader = new window.ZXing.BrowserMultiFormatReader();
      statusEl.textContent = 'Inquadra il codice a barre dentro il riquadro verde.';
      await zxingReader.decodeFromConstraints(
        { video: { facingMode: { ideal: 'environment' } }, audio: false },
        videoEl,
        (result) => {
          if (result && result.getText) {
            handleFound(result.getText());
          }
        }
      );
    } catch (err) {
      if (!closed) {
        statusEl.textContent =
          err.name === 'NotAllowedError'
            ? 'Permesso fotocamera negato. Abilitalo dalle impostazioni del browser.'
            : `Impossibile avviare la fotocamera: ${err.message || err}`;
      }
    }
  }

  start();
}
