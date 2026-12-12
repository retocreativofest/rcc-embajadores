let html5QrInstance = null;

export function parseQrPayload(rawText) {
  const trimmed = String(rawText || '').trim();
  if (!trimmed) return null;

  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed);
      return parsed.code || parsed.qrCode || parsed.id || null;
    } catch {
      return trimmed;
    }
  }
  return trimmed;
}

export async function startQrCamera(containerId, onCodeScanned, onError) {
  if (typeof window.Html5Qrcode === 'undefined') {
    onError?.('La librería de escáner QR no cargó aún. Verifica tu conexión o usa el código manual.');
    return false;
  }

  try {
    if (html5QrInstance) {
      await stopQrCamera();
    }
    html5QrInstance = new window.Html5Qrcode(containerId);
    await html5QrInstance.start(
      { facingMode: 'environment' },
      { fps: 10, qrbox: { width: 220, height: 220 } },
      (decodedText) => {
        const code = parseQrPayload(decodedText);
        if (code) onCodeScanned(code);
      },
      () => {
        // Ignorar frames sin QR detectado
      }
    );
    return true;
  } catch (err) {
    onError?.(err?.message || 'No se pudo acceder a la cámara. Permite el acceso o usa el ingreso manual.');
    return false;
  }
}

export async function stopQrCamera() {
  if (!html5QrInstance) return;
  try {
    await html5QrInstance.stop();
    html5QrInstance.clear();
  } catch {
    // Ignorar si ya estaba detenido
  } finally {
    html5QrInstance = null;
  }
}

export function renderTicketQr(containerEl, registration) {
  containerEl.innerHTML = '';
  const payload = JSON.stringify({
    code: registration.qrCode,
    ticket: registration.ticketType,
    encounterId: registration.encounterId
  });

  if (typeof window.QRCode !== 'undefined') {
    new window.QRCode(containerEl, {
      text: payload,
      width: 170,
      height: 170,
      colorDark: '#0B0B0F',
      colorLight: '#FFFFFF'
    });
  } else {
    const fallback = document.createElement('div');
    fallback.textContent = registration.qrCode;
    fallback.style.padding = '24px';
    fallback.style.fontWeight = '800';
    containerEl.appendChild(fallback);
  }
}
