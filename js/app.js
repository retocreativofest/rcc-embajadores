import { apiGet, apiPost, getAppsScriptUrl, setAppsScriptUrl, isCloudEnabled } from './api.js';
import { icon } from './icons.js';
import {
  OFFICIAL_REGIONS,
  LOCATION_CATALOG,
  VENEZUELA_BANKS,
  ENCOUNTER_STRUCTURE_120,
  MONTHLY_CURRICULUM,
  getEncounterResources,
  getRegionById,
  buildSedeName
} from './curriculum.js';
import {
  loadState,
  saveState,
  resetDemoState,
  COORDINATION_PIN,
  MIN_PARTICIPANTS,
  getCommissionRate,
  getMonthlyLocalRate,
  getProfileSedeName,
  isEncounterUnlocked,
  calculateEncounterFinance,
  calculateMonthlyTotals,
  get72hWindowStatus,
  getMinParticipantsAlert,
  getNextMonthDatesAlert,
  buildPersonalLink,
  formatDateES,
  formatTime12h
} from './store.js';
import { startQrCamera, stopQrCamera, scanQrFromFile, renderTicketQr } from './qr.js';
import {
  buildLocalReportHtml,
  downloadLocalReportPdf,
  printLocalReport
} from './pdf-report.js';

const AUTH_KEY = 'rcc_embajador_auth_v1';

let state = loadState();
let activeEncounterId = state.encounters[0]?.id || '';
let deferredInstallPrompt = null;
let cameraRunning = false;
let coordUnlocked = false;
let coordPin = '';

function escHtml(s) {
  return String(s || '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

async function syncEncounterToCloud(enc) {
  if (!isCloudEnabled() || !enc) return null;
  const auth = getAuth();
  try {
    return await apiPost({
      action: 'save_encounter',
      email: auth?.email || state.profile.email,
      clave: auth?.clave || '',
      encounter: enc
    });
  } catch {
    return null;
  }
}

function getAuth() {
  try {
    const raw = localStorage.getItem(AUTH_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function setAuth(auth) {
  localStorage.setItem(AUTH_KEY, JSON.stringify(auth));
}

function clearAuth() {
  localStorage.removeItem(AUTH_KEY);
}

function setAppUnlocked(unlocked) {
  const gate = document.getElementById('auth-gate');
  if (gate) {
    gate.classList.toggle('hidden', unlocked);
    gate.style.display = unlocked ? 'none' : 'flex';
  }
  document.getElementById('app-header')?.classList.toggle('hidden', !unlocked);
  document.getElementById('app-main')?.classList.toggle('hidden', !unlocked);
  document.getElementById('app-nav')?.classList.toggle('hidden', !unlocked);
}

let lastSyncAt = 0;

function normalizeEncounterId(raw) {
  if (raw instanceof Date && !isNaN(raw.getTime())) {
    const y = raw.getFullYear();
    const m = String(raw.getMonth() + 1).padStart(2, '0');
    const d = String(raw.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  const s = String(raw || '').trim();
  if (!s) return '';
  const isoMatch = s.match(/(\d{4}-\d{2}-\d{2})/);
  if (isoMatch) return isoMatch[1];
  const parsed = new Date(s);
  if (!isNaN(parsed.getTime()) && /[A-Za-z]{3}\s+\d{1,2}\s+\d{4}/.test(s)) {
    const y = parsed.getFullYear();
    const m = String(parsed.getMonth() + 1).padStart(2, '0');
    const d = String(parsed.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  return s;
}

function renderParticipantsListInto(containerEl, regs) {
  if (!containerEl) return;
  containerEl.innerHTML = '';
  if (!regs.length) {
    containerEl.innerHTML = '<p class="muted-text">Aún no hay inscritos verificados en este encuentro. Comparte tu link personalizado.</p>';
    return;
  }
  const monthlyRateLbl = `$${getMonthlyLocalRate(state.profile) === 2.5 ? '2.50' : '2'} local`;
  for (const reg of regs) {
    const item = document.createElement('div');
    item.className = 'list-item';
    const ticketLabel = reg.ticketType === 'un_encuentro' ? 'Un encuentro ($5 local)' : `Pase mensual (${monthlyRateLbl})`;
    item.innerHTML = `
      <div>
        <div class="list-item__title">${escHtml(reg.name)}</div>
        <div class="list-item__sub">${ticketLabel} · Código QR: <strong>${escHtml(reg.qrCode)}</strong></div>
      </div>
      <div class="list-item__right">
        <span class="status-pill ${reg.scanned ? 'status-pill--active' : 'status-pill--warn'}">
          ${reg.scanned ? 'QR Escaneado' : 'Por escanear'}
        </span>
      </div>
    `;
    containerEl.appendChild(item);
  }
}

async function authenticateAndSync(email, clave) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanClave = String(clave || '').trim();
  const errEl = document.getElementById('auth-error');
  const btnEl = document.getElementById('auth-submit');

  if (!cleanEmail || !cleanClave) {
    if (errEl) errEl.textContent = 'Ingresa tu correo y clave de acceso.';
    setAppUnlocked(false);
    return false;
  }

  if (btnEl) {
    btnEl.disabled = true;
    btnEl.textContent = 'Verificando...';
  }
  if (errEl) errEl.textContent = '';

  try {
    const res = await apiGet({ action: 'ambassador_data', email: cleanEmail, clave: cleanClave });
    if (!res || !res.ok) {
      clearAuth();
      setAppUnlocked(false);
      if (errEl) errEl.textContent = (res && res.error) || 'Acceso denegado. Verifica tu correo y clave.';
      return false;
    }

    setAuth({ email: cleanEmail, clave: cleanClave });

    if (res.profile) {
      const p = res.profile;
      state.profile = {
        ...state.profile,
        name: p.nombre || state.profile.name,
        email: cleanEmail,
        regionId: p.region_id || state.profile.regionId,
        city: p.ciudad || state.profile.city,
        zone: p.zona || state.profile.zone,
        sedeAdjective: p.adjetivo_sede || state.profile.sedeAdjective,
        defaultVenue: p.local_nombre || state.profile.defaultVenue,
        defaultAddress: p.local_direccion || state.profile.defaultAddress,
        defaultTimeStart: p.hora_inicio || state.profile.defaultTimeStart,
        defaultTimeEnd: p.hora_fin || state.profile.defaultTimeEnd,
        pagoMovil: {
          bank: p.pm_banco || state.profile.pagoMovil?.bank || '',
          idNumber: p.pm_cedula || state.profile.pagoMovil?.idNumber || '',
          phone: p.pm_telefono || state.profile.pagoMovil?.phone || '',
          holder: p.pm_titular || state.profile.pagoMovil?.holder || ''
        },
        isRegional: Boolean(p.es_regional_40 === true || String(p.es_regional_40).toLowerCase() === 'true'),
        registered: true
      };
    } else {
      state.profile.email = cleanEmail;
    }

    if (res.config) {
      state.profile.ticketPrices = {
        un_encuentro: Number(res.config.precio_un_encuentro || state.profile.ticketPrices.un_encuentro || 15),
        pase_mensual: Number(res.config.precio_pase_mensual || state.profile.ticketPrices.pase_mensual || 10)
      };
    }

    if (Array.isArray(res.encounters) && res.encounters.length > 0) {
      const localMap = new Map(state.encounters.map((e) => [e.id, e]));
      const remoteIds = new Set();
      const mergedEncs = res.encounters.map((r) => {
        const id = String(r.id || '').trim();
        remoteIds.add(id);
        const loc = localMap.get(id) || {};
        const dateVal = r.fecha instanceof Date
          ? r.fecha.toISOString().slice(0, 10)
          : String(r.fecha || loc.date || '').slice(0, 10);
        return {
          ...loc,
          id,
          title: r.titulo || loc.title || 'Encuentro',
          monthKey: r.mes_key || loc.monthKey || 'ene',
          sessionIndex: Number(r.sesion_idx ?? loc.sessionIndex ?? 0),
          date: dateVal,
          timeStart: String(r.hora_inicio || loc.timeStart || '17:30').slice(0, 5),
          timeEnd: String(r.hora_fin || loc.timeEnd || '19:30').slice(0, 5),
          venue: r.local || loc.venue || state.profile.defaultVenue,
          address: r.direccion || loc.address || state.profile.defaultAddress,
          managerName: r.encargado || loc.managerName || '',
          observations: r.observaciones || loc.observations || '',
          conformity: r.conformidad || loc.conformity || 'conforme',
          practicesReady: Boolean(r.practicas_listas === true || String(r.practicas_listas).toLowerCase() === 'true' || loc.practicesReady),
          localReportDelivered: Boolean(r.informe_local_entregado === true || String(r.informe_local_entregado).toLowerCase() === 'true' || loc.localReportDelivered),
          reportSubmitted: Boolean(r.reporte_coord_enviado === true || String(r.reporte_coord_enviado).toLowerCase() === 'true' || loc.reportSubmitted),
          reportSubmittedAt: r.reporte_coord_en || loc.reportSubmittedAt || null,
          reportPhotoDataUrl: r.foto_reporte_url || loc.reportPhotoDataUrl || null,
          localPayment: {
            status: r.pago_lj_estado || loc.localPayment?.status || 'pending',
            date: r.pago_lj_fecha || loc.localPayment?.date || '',
            method: r.pago_lj_metodo || loc.localPayment?.method || '',
            reference: r.pago_lj_ref || loc.localPayment?.reference || ''
          }
        };
      });
      const localOnly = state.encounters.filter((e) => !remoteIds.has(e.id));
      state.encounters = [...mergedEncs, ...localOnly];
    }

    if (Array.isArray(res.registrations)) {
      const localScanned = new Map(
        state.registrations
          .filter((r) => r.scanned)
          .map((r) => [`${r.encounterId}|${String(r.qrCode || '').toUpperCase()}`, r.scannedAt || new Date().toISOString()])
      );
      state.registrations = res.registrations.map((r) => {
        const encId = normalizeEncounterId(r.encuentro_id);
        const qr = String(r.codigo_qr || '').trim().toUpperCase();
        const key = `${encId}|${qr}`;
        const wasLocalScanned = localScanned.has(key);
        const remoteScanned = r.escaneado === true || String(r.escaneado || '').toLowerCase() === 'true';
        return {
          id: r.id || `reg-${encId}-${qr}`,
          encounterId: encId,
          name: r.nombre || 'Participante',
          contact: r.contacto || '',
          ticketType: r.tipo_ticket || 'un_encuentro',
          qrCode: qr,
          confirmedAt: r.confirmado_en || new Date().toISOString(),
          scanned: Boolean(remoteScanned || wasLocalScanned),
          scannedAt: r.escaneado_en || localScanned.get(key) || null
        };
      });
    }

    lastSyncAt = Date.now();
    saveState(state);
    setAppUnlocked(true);
    if (!state.profile.name || !state.profile.pagoMovil?.phone) {
      switchView('settings');
    } else {
      renderAll();
    }
    return true;
  } catch {
    if (errEl) errEl.textContent = 'No se pudo conectar con el servidor. Intenta de nuevo.';
    setAppUnlocked(false);
    return false;
  } finally {
    if (btnEl) {
      btnEl.disabled = false;
      btnEl.textContent = 'Ingresar';
    }
  }
}

let isFirstAccessMode = false;

function setFirstAccessMode(enabled) {
  isFirstAccessMode = enabled;
  document.getElementById('auth-clave-confirm-wrap')?.classList.toggle('hidden', !enabled);
  const lbl = document.getElementById('auth-clave-label');
  if (lbl) lbl.textContent = enabled ? 'Crea tu clave personal (mín. 6 caracteres)' : 'Clave de acceso';
  const btn = document.getElementById('auth-submit');
  if (btn) btn.textContent = enabled ? 'Crear clave y continuar' : 'Ingresar';
  const toggleBtn = document.getElementById('btn-toggle-first-access');
  if (toggleBtn) toggleBtn.textContent = enabled ? 'Ya tengo clave · Volver a ingresar' : '¿Primera vez? Crea tu clave y activa tu cuenta';
  const errEl = document.getElementById('auth-error');
  if (errEl) errEl.textContent = '';
}

document.getElementById('btn-toggle-first-access')?.addEventListener('click', () => {
  setFirstAccessMode(!isFirstAccessMode);
});

document.getElementById('auth-form')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = document.getElementById('auth-email').value.trim().toLowerCase();
  const clave = document.getElementById('auth-clave').value.trim();
  const errEl = document.getElementById('auth-error');
  const btnEl = document.getElementById('auth-submit');

  if (isFirstAccessMode) {
    const confirmVal = (document.getElementById('auth-clave-confirm')?.value || '').trim();
    if (clave.length < 6) {
      if (errEl) errEl.textContent = 'Tu clave debe tener al menos 6 caracteres.';
      return;
    }
    if (clave !== confirmVal) {
      if (errEl) errEl.textContent = 'Las claves no coinciden.';
      return;
    }
    if (btnEl) { btnEl.disabled = true; btnEl.textContent = 'Activando cuenta...'; }
    if (errEl) errEl.textContent = '';
    try {
      const res = await apiPost({ action: 'setup_ambassador_password', email, clave });
      if (!res || !res.ok) {
        if (errEl) errEl.textContent = (res && res.error) || 'No se pudo activar la cuenta.';
        return;
      }
      setFirstAccessMode(false);
      await authenticateAndSync(email, clave);
    } catch {
      if (errEl) errEl.textContent = 'Error de conexión al activar tu cuenta.';
    } finally {
      if (btnEl) { btnEl.disabled = false; btnEl.textContent = isFirstAccessMode ? 'Crear clave y continuar' : 'Ingresar'; }
    }
    return;
  }

  await authenticateAndSync(email, clave);
});

const authFormEl = document.getElementById('auth-form');
const forgotFormEl = document.getElementById('forgot-form');
const forgotStep2El = document.getElementById('forgot-step2');
const forgotStatusEl = document.getElementById('forgot-status');

function showForgotMode(enabled) {
  authFormEl?.classList.toggle('hidden', enabled);
  forgotFormEl?.classList.toggle('hidden', !enabled);
  if (forgotStatusEl) { forgotStatusEl.textContent = ''; forgotStatusEl.style.color = ''; }
  if (enabled) {
    const authEmail = (document.getElementById('auth-email')?.value || '').trim();
    const forgotEmail = document.getElementById('forgot-email');
    if (forgotEmail && authEmail && !forgotEmail.value) forgotEmail.value = authEmail;
    forgotStep2El?.classList.add('hidden');
  }
}

document.getElementById('btn-toggle-forgot')?.addEventListener('click', () => showForgotMode(true));
document.getElementById('btn-forgot-back')?.addEventListener('click', () => showForgotMode(false));
document.getElementById('btn-have-reset-code')?.addEventListener('click', () => {
  forgotStep2El?.classList.remove('hidden');
  document.getElementById('forgot-code')?.focus();
});

document.getElementById('btn-send-reset-code')?.addEventListener('click', async () => {
  const email = (document.getElementById('forgot-email')?.value || '').trim().toLowerCase();
  const btn = document.getElementById('btn-send-reset-code');
  if (!email || !email.includes('@')) {
    if (forgotStatusEl) { forgotStatusEl.style.color = 'var(--danger,#DC2626)'; forgotStatusEl.textContent = 'Escribe tu correo electrónico registrado.'; }
    return;
  }
  if (btn) { btn.disabled = true; btn.textContent = 'Enviando...'; }
  if (forgotStatusEl) { forgotStatusEl.style.color = ''; forgotStatusEl.textContent = 'Enviando código de verificación...'; }
  try {
    const res = await apiPost({ action: 'request_password_reset', email });
    if (res && res.ok) {
      if (forgotStatusEl) { forgotStatusEl.style.color = '#15803D'; forgotStatusEl.textContent = res.message || 'Te enviamos un código de 6 dígitos a tu correo.'; }
      forgotStep2El?.classList.remove('hidden');
      document.getElementById('forgot-code')?.focus();
    } else {
      if (forgotStatusEl) { forgotStatusEl.style.color = 'var(--danger,#DC2626)'; forgotStatusEl.textContent = (res && res.error) || 'No se pudo enviar el código.'; }
    }
  } catch {
    if (forgotStatusEl) { forgotStatusEl.style.color = 'var(--danger,#DC2626)'; forgotStatusEl.textContent = 'Error de conexión al enviar el código.'; }
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = 'Enviar código al correo'; }
  }
});

forgotFormEl?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = (document.getElementById('forgot-email')?.value || '').trim().toLowerCase();
  const code = (document.getElementById('forgot-code')?.value || '').trim();
  const clave = (document.getElementById('forgot-clave')?.value || '').trim();
  const confirmVal = (document.getElementById('forgot-clave-confirm')?.value || '').trim();
  const btn = document.getElementById('btn-confirm-reset');

  if (!email || !code) {
    if (forgotStatusEl) { forgotStatusEl.style.color = 'var(--danger,#DC2626)'; forgotStatusEl.textContent = 'Ingresa tu correo y el código de 6 dígitos.'; }
    return;
  }
  if (clave.length < 6) {
    if (forgotStatusEl) { forgotStatusEl.style.color = 'var(--danger,#DC2626)'; forgotStatusEl.textContent = 'Tu nueva clave debe tener al menos 6 caracteres.'; }
    return;
  }
  if (clave !== confirmVal) {
    if (forgotStatusEl) { forgotStatusEl.style.color = 'var(--danger,#DC2626)'; forgotStatusEl.textContent = 'Las claves no coinciden.'; }
    return;
  }
  if (btn) { btn.disabled = true; btn.textContent = 'Guardando...'; }
  if (forgotStatusEl) { forgotStatusEl.style.color = ''; forgotStatusEl.textContent = 'Actualizando tu clave...'; }
  try {
    const res = await apiPost({ action: 'confirm_password_reset', email, code, clave });
    if (!res || !res.ok) {
      if (forgotStatusEl) { forgotStatusEl.style.color = 'var(--danger,#DC2626)'; forgotStatusEl.textContent = (res && res.error) || 'No se pudo cambiar la clave.'; }
      return;
    }
    showForgotMode(false);
    const emailInp = document.getElementById('auth-email');
    const claveInp = document.getElementById('auth-clave');
    if (emailInp) emailInp.value = email;
    if (claveInp) claveInp.value = clave;
    await authenticateAndSync(email, clave);
  } catch {
    if (forgotStatusEl) { forgotStatusEl.style.color = 'var(--danger,#DC2626)'; forgotStatusEl.textContent = 'Error de conexión al guardar la nueva clave.'; }
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = 'Guardar nueva clave e ingresar'; }
  }
});

document.getElementById('btn-logout')?.addEventListener('click', () => {
  clearAuth();
  localStorage.removeItem('rcc_embajadores_state_v5');
  state = loadState();
  const claveInp = document.getElementById('auth-clave');
  if (claveInp) claveInp.value = '';
  const errEl = document.getElementById('auth-error');
  if (errEl) errEl.textContent = '';
  setAppUnlocked(false);
});

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredInstallPrompt = e;
  document.getElementById('install-banner').classList.remove('hidden');
});

document.getElementById('btn-install-pwa').addEventListener('click', async () => {
  if (deferredInstallPrompt) {
    deferredInstallPrompt.prompt();
    await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
    document.getElementById('install-banner').classList.add('hidden');
  } else {
    switchView('settings');
  }
});

document.getElementById('btn-dismiss-install').addEventListener('click', () => {
  document.getElementById('install-banner').classList.add('hidden');
});

document.getElementById('btn-open-install-help').addEventListener('click', async () => {
  if (deferredInstallPrompt) {
    deferredInstallPrompt.prompt();
    await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
  } else {
    switchView('settings');
  }
});

function switchView(viewName) {
  if (viewName !== 'scanner' && cameraRunning) {
    stopQrCamera();
    cameraRunning = false;
    toggleCameraButtons(false);
  }

  document.querySelectorAll('.view').forEach((v) => v.classList.remove('active'));
  document.getElementById(`view-${viewName}`)?.classList.add('active');

  document.querySelectorAll('.nav-item').forEach((b) => {
    b.classList.toggle('active', b.dataset.nav === viewName);
  });

  renderAll();
}

document.querySelectorAll('[data-nav]').forEach((el) => {
  el.addEventListener('click', () => switchView(el.dataset.nav));
});

function renderAll() {
  ensureValidEncounterId();
  renderHeader();
  renderDashboard();
  renderEncounterSelects();
  renderLinkAndRegistrations();
  renderScannerView();
  renderReportsView();
  renderSettingsView();
}

function ensureValidEncounterId() {
  if (!state.encounters.some((e) => e.id === activeEncounterId)) {
    activeEncounterId = state.encounters[0]?.id || '';
  }
}

function getEncounter(id = activeEncounterId) {
  return state.encounters.find((e) => e.id === id) || state.encounters[0];
}

function renderHeader() {
  const ratePct = Math.round(getCommissionRate(state.profile) * 100);
  const roleLabel = state.profile.isRegional
    ? `${ratePct}% Embajador Regional`
    : `${ratePct}% Embajador`;
  document.getElementById('header-role-pill').textContent = roleLabel;

  const region = getRegionById(state.profile.regionId);
  const sedeName = getProfileSedeName(state.profile);
  const sedePill = document.getElementById('header-sede-pill');
  sedePill.textContent = sedeName;
  sedePill.style.background = region.hex;
  sedePill.style.color = region.textColor;

  document.getElementById('app-header').style.borderBottomColor = region.hex;
}

function renderQuorumAlertBanner(containerId, encounter) {
  const el = document.getElementById(containerId);
  if (!encounter) {
    el.classList.add('hidden');
    return;
  }
  const alertInfo = getMinParticipantsAlert(state, encounter);
  if (alertInfo.level === 'none' || alertInfo.level === 'info') {
    el.classList.add('hidden');
    return;
  }

  const iconName = alertInfo.level === 'ok' ? 'checkCircle' : 'alert';
  el.className = `quorum-alert quorum-alert--${alertInfo.level}`;
  el.innerHTML = `
    <div class="quorum-alert__top">
      <div class="quorum-alert__title svg-inline">${icon(iconName, 16)} <span>${alertInfo.title}</span></div>
      <span class="status-pill ${alertInfo.level === 'ok' ? 'status-pill--active' : 'status-pill--warn'}">${alertInfo.pill}</span>
    </div>
    <p class="muted-text" style="color: inherit;">${alertInfo.desc}</p>
    ${alertInfo.level !== 'ok' ? `
      <div class="card__actions">
        <button class="btn btn--yellow btn--sm" type="button" data-quorum-wa="${encounter.id}">${icon('share', 14)} Enviar link por WhatsApp</button>
        <button class="btn btn--outline btn--sm" type="button" data-quorum-copy="${encounter.id}">${icon('copy', 14)} Copiar link</button>
      </div>
    ` : ''}
  `;

  el.querySelector('[data-quorum-wa]')?.addEventListener('click', () => shareWhatsAppForEncounter(encounter));
  el.querySelector('[data-quorum-copy]')?.addEventListener('click', () => copyLinkForEncounter(encounter));
}

function renderClassGuide(containerId, encounter) {
  const el = document.getElementById(containerId);
  const month = MONTHLY_CURRICULUM[encounter.monthKey || 'jul'] || MONTHLY_CURRICULUM.jul;
  const session = month.sessions[encounter.sessionIndex || 0] || month.sessions[0];
  const res = getEncounterResources(encounter.monthKey || 'jul', encounter.sessionIndex || 0);

  let downloadsHtml = '';
  if (res && encounter.date) {
    const startIso = `${encounter.date}T${encounter.timeStart || '10:00'}:00-04:00`;
    const diffMs = new Date(startIso).getTime() - Date.now();
    const diffDays = Math.ceil(diffMs / 86400000);
    if (diffDays <= 7 && diffDays >= -1) {
      downloadsHtml = `
        <div style="margin-top:12px;padding:12px;border-radius:12px;background:#FFF7CC;border:2px solid #0B0B0F;box-shadow:3px 3px 0 #0B0B0F;">
          <div style="font-weight:800;font-size:13px;color:#0B0B0F;margin-bottom:8px;">Material del encuentro listo (disponible 7 días antes)</div>
          <div style="display:flex;flex-wrap:wrap;gap:8px;">
            ${res.guide ? `<a class="btn btn--yellow btn--sm" href="${res.guide}" target="_blank" rel="noopener noreferrer" style="text-decoration:none;">Descargar guía del embajador (PDF)</a>` : ''}
            ${res.slides ? `<a class="btn btn--outline btn--sm" href="${res.slides}" target="_blank" rel="noopener noreferrer" style="text-decoration:none;background:#FFFFFF;">Descargar diapositivas TV/proyector (PDF)</a>` : ''}
          </div>
        </div>
      `;
    } else if (diffDays > 7) {
      downloadsHtml = `
        <div style="margin-top:10px;padding:8px 12px;border-radius:10px;background:#F2EAFA;border:1.5px dashed #AA57F7;font-size:12.5px;color:#3A2557;font-weight:600;">
          La guía del embajador y las diapositivas de este encuentro se habilitan automáticamente 7 días antes de la fecha (faltan ${diffDays} días).
        </div>
      `;
    }
  }

  el.innerHTML = `
    <div class="svg-inline">${icon('palette', 15)} <strong>Guía de clase (${month.month} · ${session.code}): ${month.theme}</strong></div>
    <div><strong>Materiales:</strong> ${month.materials}</div>
    <div><strong>Práctica guiada:</strong> ${session.guided}</div>
    <div><strong>Reto contrareloj:</strong> ${session.challenge}</div>
    ${downloadsHtml}
    <div class="guide-steps-120">
      <strong class="svg-inline">${icon('clock', 13)} Estructura del encuentro (120 min):</strong>
      ${ENCOUNTER_STRUCTURE_120.map((b) => `<span>• <strong>${b.block}:</strong> ${b.activity}</span>`).join('')}
    </div>
  `;
}

function renderPractice72hAlert(encounter) {
  const el = document.getElementById('dashboard-practice-alert');
  if (!encounter) {
    el.classList.add('hidden');
    return;
  }
  const win = get72hWindowStatus(encounter);
  if (win.status !== 'active_72h') {
    el.classList.add('hidden');
    return;
  }

  const isReady = Boolean(encounter.practicesReady);
  const hrs = Math.max(0, Math.round(win.hoursLeft));
  const month = MONTHLY_CURRICULUM[encounter.monthKey || 'jun'] || MONTHLY_CURRICULUM.jun;
  const session = month.sessions[encounter.sessionIndex || 0] || month.sessions[0];

  el.className = `quorum-alert ${isReady ? 'quorum-alert--ok' : 'quorum-alert--info'}`;
  el.style.background = isReady ? '#DCFCE7' : '#E9DDF5';
  el.style.borderColor = isReady ? '#16A34A' : '#6B3FA0';

  el.innerHTML = `
    <div class="quorum-alert__top">
      <div class="quorum-alert__title svg-inline">
        ${icon(isReady ? 'checkCircle' : 'palette', 16)}
        <span>${isReady ? 'Prácticas previas listas para el encuentro' : 'Prepara tus prácticas para llevarlas terminadas'}</span>
      </div>
      <span class="status-pill ${isReady ? 'status-pill--active' : 'status-pill--done'}">${isReady ? 'Listas' : `Faltan ${hrs}h`}</span>
    </div>
    <p class="muted-text" style="color: inherit;">
      ${isReady
        ? 'Confirmaste que ya realizaste tus prácticas de ejemplo para llevarlas terminadas a la sesión.'
        : `Faltan ${hrs} horas para tu encuentro (${month.month} · ${session.code}). Realiza con anticipación la Práctica Guiada y el Reto contrareloj para llevar tus muestras terminadas.`}
    </p>
    <div class="card__actions">
      <button id="btn-toggle-practice-ready" class="btn ${isReady ? 'btn--outline' : 'btn--yellow'} btn--sm" type="button">
        ${isReady ? 'Desmarcar' : 'Marcar prácticas como terminadas'}
      </button>
    </div>
  `;

  el.querySelector('#btn-toggle-practice-ready').addEventListener('click', () => {
    encounter.practicesReady = !encounter.practicesReady;
    saveState(state);
    syncEncounterToCloud(encounter);
    renderPractice72hAlert(encounter);
  });
}

function renderNextMonthDatesAlert() {
  const el = document.getElementById('dashboard-monthly-dates-alert');
  const info = getNextMonthDatesAlert(state);
  if (!info.show) {
    el.classList.add('hidden');
    return;
  }

  el.className = 'quorum-alert quorum-alert--warn';
  el.innerHTML = `
    <div class="quorum-alert__top">
      <div class="quorum-alert__title svg-inline">
        ${icon('calendar', 16)}
        <span>Confirma las 3 fechas de ${info.nextMonthName}</span>
      </div>
      <span class="status-pill status-pill--warn">Día 10 · ${info.loadedCount}/3</span>
    </div>
    <p class="muted-text" style="color: inherit;">
      Desde el día 10 de cada mes debes confirmar las 3 nuevas fechas del siguiente mes (${info.nextMonthName}). Te faltan ${info.missing} por cargar.
    </p>
    <div class="card__actions">
      <button id="btn-open-next-month-modal" class="btn btn--yellow btn--sm" type="button">
        + Programar fecha de ${info.nextMonthName}
      </button>
    </div>
  `;

  el.querySelector('#btn-open-next-month-modal').addEventListener('click', () => {
    document.getElementById('btn-new-encounter').click();
  });
}

function renderDashboard() {
  const monthly = calculateMonthlyTotals(state);
  const ratePct = Math.round(getCommissionRate(state.profile) * 100);

  document.getElementById('monthly-usd').textContent = `$${monthly.availableUsd.toFixed(2)}`;
  document.getElementById('commission-rate-label').textContent = `${ratePct}%`;

  const blockedBox = document.getElementById('blocked-funds-box');
  if (monthly.blockedUsd > 0) {
    blockedBox.classList.remove('hidden');
    document.getElementById('blocked-usd').textContent = `$${monthly.blockedUsd.toFixed(2)}`;
  } else {
    blockedBox.classList.add('hidden');
  }

  document.getElementById('stat-qr-month').textContent = monthly.totalQr;
  document.getElementById('stat-encounters-month').textContent = monthly.encountersWithAttendance;
  document.getElementById('stat-local-month').textContent = `$${monthly.totalLocalUsd.toFixed(2)}`;

  const pm = state.profile.pagoMovil || {};
  const pmComplete = Boolean(pm.bank && pm.idNumber && pm.phone);
  document.getElementById('dashboard-pm-card').innerHTML = `
    <div class="card__header" style="align-items:center;">
      <div class="svg-inline">${icon('smartphone', 16)} <strong>Pago Móvil para tus cobros</strong></div>
      <span class="status-pill ${pmComplete ? 'status-pill--active' : 'status-pill--warn'}">${pmComplete ? 'Listo para cobro' : 'Incompleto'}</span>
    </div>
    <div class="muted-text">
      ${pmComplete ? `${pm.bank} · ${pm.idNumber} · ${pm.phone}${pm.holder ? ` · ${pm.holder}` : ''}` : 'Completa tus datos de Pago Móvil en la pestaña Cuenta.'}
    </div>
  `;

  const upcoming = [...state.encounters].sort((a, b) => a.date.localeCompare(b.date));
  const next = upcoming.find((e) => get72hWindowStatus(e).status !== 'finished') || upcoming[upcoming.length - 1];

  renderQuorumAlertBanner('dashboard-quorum-alert', next);
  renderPractice72hAlert(next);
  renderNextMonthDatesAlert();

  if (next) {
    const fin = calculateEncounterFinance(state, next.id);
    const win = get72hWindowStatus(next);
    const qAlert = getMinParticipantsAlert(state, next);

    document.getElementById('next-encounter-title').textContent = next.title;
    const badge = document.getElementById('window-72h-badge');
    badge.textContent = win.label;
    badge.className = `status-pill ${win.pillClass}`;

    document.getElementById('next-encounter-meta').innerHTML = `
      <span class="svg-inline">${icon('calendar', 14)} ${formatDateES(next.date)}</span>
      <span class="svg-inline">${icon('clock', 14)} ${formatTime12h(next.timeStart)} - ${formatTime12h(next.timeEnd)}</span>
      <span class="svg-inline">${icon('mapPin', 14)} ${next.venue}${next.address ? ` (${next.address})` : ''}</span>
    `;

    document.getElementById('next-quorum-label').textContent = `${qAlert.confirmed} de ${MIN_PARTICIPANTS} participantes mínimos`;
    document.getElementById('next-quorum-missing').textContent = qAlert.missing === 0 ? 'Meta cumplida' : `Faltan ${qAlert.missing}`;
    const fill = document.getElementById('next-quorum-fill');
    fill.style.width = `${qAlert.pct}%`;
    fill.style.background = qAlert.missing === 0 ? '#16A34A' : (qAlert.level === 'urgent' ? '#F0479B' : '#F59E0B');

    document.getElementById('next-confirmed-count').textContent = fin.totalConfirmed;
    document.getElementById('next-72h-countdown').textContent = '(verificados en tiempo real)';
    document.getElementById('next-scanned-count').textContent = fin.totalScanned;

    const nextRegs = state.registrations.filter((r) => r.encounterId === next.id || r.encounterId === next.date);
    renderParticipantsListInto(document.getElementById('next-participants-list'), nextRegs);

    renderClassGuide('next-class-guide', next);
  }

  const listEl = document.getElementById('encounters-list');
  listEl.innerHTML = '';
  const sorted = [...state.encounters].sort((a, b) => b.date.localeCompare(a.date));

  for (const enc of sorted) {
    const fin = calculateEncounterFinance(state, enc.id);
    const unlocked = isEncounterUnlocked(enc);
    const payStatus = enc.localPayment?.status === 'synced' ? 'Pago L/J sincronizado' : 'Pago L/J pendiente';

    const item = document.createElement('div');
    item.className = 'list-item';
    item.innerHTML = `
      <div>
        <div class="list-item__title">${enc.title}</div>
        <div class="list-item__sub">
          ${formatDateES(enc.date)} · ${enc.venue} · ${fin.totalScanned}/${fin.totalConfirmed} QR escaneados
        </div>
        <div class="list-item__sub">
          Local: $${fin.localPayTotal.toFixed(2)} (${payStatus})
        </div>
        <div class="badge-row">
          <span class="status-pill ${enc.localReportDelivered ? 'status-pill--active' : 'status-pill--warn'}">
            Local: ${enc.localReportDelivered ? 'Entregado' : 'Pendiente'}
          </span>
          <span class="status-pill ${enc.reportSubmitted ? 'status-pill--active' : 'status-pill--warn'}">
            Coordinación: ${enc.reportSubmitted ? 'Enviado' : 'Pendiente'}
          </span>
        </div>
      </div>
      <div class="list-item__right">
        <span class="money-tag svg-inline" style="color: ${unlocked ? 'var(--success)' : '#B45309'};">
          ${unlocked ? icon('unlock', 14) : icon('lock', 14)}
          +$${fin.ambassadorUsd.toFixed(2)}
        </span>
        <span class="list-item__sub">${unlocked ? 'Liberado' : 'Bloqueado'}</span>
        <button class="btn btn--outline btn--sm" type="button">Gestionar</button>
      </div>
    `;
    item.querySelector('button').addEventListener('click', () => {
      activeEncounterId = enc.id;
      switchView('reports');
    });
    listEl.appendChild(item);
  }
}

function renderEncounterSelects() {
  const selects = [
    document.getElementById('filter-encounter-select'),
    document.getElementById('scanner-encounter-select'),
    document.getElementById('report-encounter-select'),
    document.getElementById('coord-encounter-select')
  ];

  const sorted = [...state.encounters].sort((a, b) => b.date.localeCompare(a.date));
  for (const sel of selects) {
    if (!sel) continue;
    sel.innerHTML = '';
    for (const enc of sorted) {
      const opt = document.createElement('option');
      opt.value = enc.id;
      opt.textContent = `${formatDateES(enc.date)} · ${enc.venue}`;
      opt.selected = enc.id === activeEncounterId;
      sel.appendChild(opt);
    }
  }
}

function onEncounterSelectChange(e) {
  activeEncounterId = e.target.value;
  renderAll();
}
document.getElementById('filter-encounter-select').addEventListener('change', onEncounterSelectChange);
document.getElementById('scanner-encounter-select').addEventListener('change', onEncounterSelectChange);
document.getElementById('report-encounter-select').addEventListener('change', onEncounterSelectChange);

function renderLinkAndRegistrations() {
  const enc = getEncounter();
  if (!enc) return;

  renderQuorumAlertBanner('link-quorum-alert', enc);
  document.getElementById('link-sede-label').textContent = getProfileSedeName(state.profile);

  const link = buildPersonalLink(state.profile, enc.id);
  document.getElementById('personal-link-input').value = link;

  const win = get72hWindowStatus(enc);
  const notice = document.getElementById('window-72h-notice');
  const listEl = document.getElementById('registrations-list');
  listEl.innerHTML = '';

  const regs = state.registrations.filter((r) => r.encounterId === enc.id || r.encounterId === enc.date);

  notice.innerHTML = `<strong>Inscritos verificados en tiempo real:</strong> Mostrando ${regs.length} participante(s) confirmado(s). Mínimo requerido: ${MIN_PARTICIPANTS}. Solo suman a tu pago USD al escanear su QR presencialmente.`;

  renderParticipantsListInto(listEl, regs);
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  const auth = getAuth();
  if (!auth || !auth.email || !auth.clave) return;
  if (Date.now() - lastSyncAt > 30000) {
    authenticateAndSync(auth.email, auth.clave).catch(() => {});
  }
});

async function copyLinkForEncounter(enc) {
  const link = buildPersonalLink(state.profile, enc?.id);
  try {
    await navigator.clipboard.writeText(link);
  } catch {}
}

function shareWhatsAppForEncounter(enc) {
  const link = buildPersonalLink(state.profile, enc?.id);
  const sede = getProfileSedeName(state.profile);
  const text = `Hola, te invito al encuentro "${enc?.title}" de nuestra sede ${sede} en ${enc?.venue} (${enc?.address || ''}) el ${formatDateES(enc?.date)} a las ${formatTime12h(enc?.timeStart)}. Inscríbete aquí para recibir tu QR: ${link}`;
  window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
}

document.getElementById('btn-copy-link').addEventListener('click', async () => {
  const input = document.getElementById('personal-link-input');
  await copyLinkForEncounter(getEncounter());
  document.getElementById('btn-copy-link').textContent = 'Copiado';
  setTimeout(() => {
    document.getElementById('btn-copy-link').textContent = 'Copiar';
  }, 1800);
  input.select();
});

document.getElementById('btn-share-whatsapp').addEventListener('click', () => {
  shareWhatsAppForEncounter(getEncounter());
});

function toggleCameraButtons(running) {
  document.getElementById('btn-start-camera').classList.toggle('hidden', running);
  document.getElementById('btn-stop-camera').classList.toggle('hidden', !running);
}

document.getElementById('btn-start-camera').addEventListener('click', async () => {
  const ok = await startQrCamera(
    'qr-reader',
    (code) => handleQrValidation(code),
    (errMsg) => showScanResult(errMsg, false)
  );
  if (ok) {
    cameraRunning = true;
    toggleCameraButtons(true);
  }
});

document.getElementById('btn-stop-camera').addEventListener('click', async () => {
  await stopQrCamera();
  cameraRunning = false;
  toggleCameraButtons(false);
});

document.getElementById('btn-scan-image')?.addEventListener('click', () => {
  document.getElementById('qr-image-input')?.click();
});

document.getElementById('qr-image-input')?.addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  e.target.value = '';
  if (!file) return;
  try {
    const code = await scanQrFromFile(file);
    handleQrValidation(code);
  } catch {
    showScanResult('No se detectó un QR válido en esa imagen. Prueba con una captura más nítida o usa el código manual.', false);
  }
});

document.getElementById('manual-qr-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const input = document.getElementById('manual-qr-input');
  handleQrValidation(input.value);
  input.value = '';
});

document.getElementById('btn-scanner-sync')?.addEventListener('click', async () => {
  const btn = document.getElementById('btn-scanner-sync');
  const auth = getAuth();
  if (!auth || !auth.email || !auth.clave) return;
  if (btn) { btn.disabled = true; btn.textContent = 'Actualizando...'; }
  await authenticateAndSync(auth.email, auth.clave);
  if (btn) { btn.disabled = false; btn.textContent = 'Actualizar'; }
});

function showScanResult(msg, ok) {
  const el = document.getElementById('scan-result-banner');
  el.textContent = msg;
  el.className = `scan-result ${ok ? 'scan-result--ok' : 'scan-result--err'}`;
  el.classList.remove('hidden');
}

async function handleQrValidation(rawCode) {
  const code = String(rawCode || '').trim().toUpperCase();
  let enc = getEncounter();
  if (!enc) return;

  let reg = state.registrations.find(
    (r) => r.encounterId === enc.id && r.qrCode.toUpperCase() === code
  );

  if (!reg && isCloudEnabled()) {
    const auth = getAuth();
    if (auth && auth.email && auth.clave) {
      showScanResult('Consultando inscripciones recientes...', true);
      await authenticateAndSync(auth.email, auth.clave);
      enc = getEncounter();
      reg = state.registrations.find(
        (r) => r.encounterId === enc?.id && r.qrCode.toUpperCase() === code
      );
    }
  }

  if (!reg) {
    showScanResult(`Código "${code}" no encontrado para este encuentro.`, false);
    return;
  }
  if (reg.scanned) {
    showScanResult(`El QR ${reg.qrCode} (${reg.name}) ya fue escaneado anteriormente.`, false);
    return;
  }

  reg.scanned = true;
  reg.scannedAt = new Date().toISOString();
  saveState(state);

  if (isCloudEnabled()) {
    const auth = getAuth();
    apiPost({
      action: 'scan_qr',
      encounterId: enc.id,
      qrCode: reg.qrCode,
      email: auth?.email || state.profile.email,
      clave: auth?.clave || ''
    }).catch(() => {});
  }

  const fin = calculateEncounterFinance(state, enc.id);
  const monthlyRateLbl = `$${fin.monthlyLocalRate === 2.5 ? '2.50' : '2'} local`;
  const ticketLabel = reg.ticketType === 'un_encuentro' ? 'Un encuentro ($5 local)' : `Pase mensual (${monthlyRateLbl})`;
  showScanResult(
    `Asistencia confirmada: ${reg.name} (${ticketLabel}). Acumulado del encuentro: $${fin.ambassadorUsd.toFixed(2)} USD (se libera al enviar ambos reportes).`,
    true
  );
  renderAll();
}

function renderScannerView() {
  const enc = getEncounter();
  if (!enc) return;
  const fin = calculateEncounterFinance(state, enc.id);

  document.getElementById('scanner-live-tally').innerHTML = `
    <div class="tally-item">
      <strong>${fin.singleScanned}</strong>
      <span>Un encuentro ($5)</span>
    </div>
    <div class="tally-item">
      <strong>${fin.monthlyScanned}</strong>
      <span>Pase mensual ($2)</span>
    </div>
    <div class="tally-item">
      <strong>$${fin.ambassadorUsd.toFixed(2)}</strong>
      <span>Tu pago USD</span>
    </div>
  `;

  const pending = state.registrations.filter((r) => r.encounterId === enc.id && !r.scanned);
  const quickEl = document.getElementById('quick-demo-qrs');
  quickEl.innerHTML = '';
  if (pending.length > 0) {
    const label = document.createElement('span');
    label.className = 'muted-text';
    label.style.width = '100%';
    label.textContent = 'QR pendientes por escanear en este encuentro (toca para simular escaneo):';
    quickEl.appendChild(label);

    for (const r of pending) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn--outline btn--sm';
      btn.innerHTML = `${icon('qr', 14)} ${r.qrCode} · ${r.name}`;
      btn.addEventListener('click', () => handleQrValidation(r.qrCode));
      quickEl.appendChild(btn);
    }
  }
}

function renderReportsView() {
  const enc = getEncounter();
  if (!enc) return;
  const fin = calculateEncounterFinance(state, enc.id);

  const pay = enc.localPayment || {};
  const isSynced = pay.status === 'synced';
  const payPill = document.getElementById('report-pay-pill');
  payPill.textContent = isSynced ? 'Sincronizado' : 'Pendiente L/J';
  payPill.className = `status-pill ${isSynced ? 'status-pill--active' : 'status-pill--warn'}`;
  document.getElementById('report-pay-date').textContent = isSynced ? pay.date : 'Por confirmar';
  document.getElementById('report-pay-method').textContent = isSynced ? pay.method : '—';
  document.getElementById('report-pay-ref').textContent = isSynced ? pay.reference : '—';

  const localPill = document.getElementById('report-local-status-pill');
  localPill.textContent = enc.localReportDelivered ? 'Entregado' : 'Pendiente';
  localPill.className = `status-pill ${enc.localReportDelivered ? 'status-pill--active' : 'status-pill--warn'}`;

  document.getElementById('rep-manager-name').value = enc.managerName || '';
  document.getElementById('rep-conformity').value = enc.conformity || 'conforme';
  document.getElementById('rep-observations').value = enc.observations || '';

  const previewEl = document.getElementById('rep-photo-preview');
  if (enc.reportPhotoDataUrl) {
    previewEl.innerHTML = `<img src="${enc.reportPhotoDataUrl}" alt="Foto adjunta al reporte" />`;
    previewEl.classList.remove('hidden');
  } else {
    previewEl.innerHTML = '';
    previewEl.classList.add('hidden');
  }

  const ratePct = Math.round(fin.rate * 100);
  const unlocked = isEncounterUnlocked(enc);
  document.getElementById('rep-finance-summary').innerHTML = `
    <div><strong>QR escaneados:</strong> ${fin.totalScanned}</div>
    <div><strong>Consumo local:</strong> $${fin.localPayTotal.toFixed(2)}</div>
    <div><strong>Neto tras local:</strong> $${fin.netAfterLocal.toFixed(2)}</div>
    <div><strong>Tu pago (${ratePct}%):</strong> $${fin.ambassadorUsd.toFixed(2)} USD (${unlocked ? 'Liberado' : 'Bloqueado'})</div>
  `;

  const statusEl = document.getElementById('coord-report-status');
  statusEl.textContent = enc.reportSubmitted
    ? `Reporte subido a coordinación el ${new Date(enc.reportSubmittedAt).toLocaleString('es')}`
    : '';
}

function syncReportInputsToEncounter() {
  const enc = getEncounter();
  if (!enc) return null;
  enc.managerName = document.getElementById('rep-manager-name').value.trim();
  enc.conformity = document.getElementById('rep-conformity').value;
  enc.observations = document.getElementById('rep-observations').value.trim();
  saveState(state);
  return enc;
}

document.getElementById('rep-photo-input').addEventListener('change', (e) => {
  const file = e.target.files?.[0];
  const enc = getEncounter();
  if (!file || !enc) return;
  const reader = new FileReader();
  reader.onload = () => {
    enc.reportPhotoDataUrl = reader.result;
    saveState(state);
    renderReportsView();
  };
  reader.readAsDataURL(file);
});

document.getElementById('coordination-report-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const enc = syncReportInputsToEncounter();
  if (!enc) return;
  enc.reportSubmitted = true;
  enc.reportSubmittedAt = new Date().toISOString();
  saveState(state);
  const cloudRes = await syncEncounterToCloud(enc);
  if (cloudRes?.photoUrl) {
    enc.reportPhotoDataUrl = cloudRes.photoUrl;
    saveState(state);
  }
  renderAll();
  alert(
    enc.localReportDelivered
      ? 'Reporte enviado a Coordinación. Tus fondos de este encuentro ya fueron liberados.'
      : 'Reporte enviado a Coordinación. Descarga/entrega también el PDF del local para liberar los fondos.'
  );
});

document.getElementById('btn-send-coord-email').addEventListener('click', () => {
  const enc = syncReportInputsToEncounter();
  if (!enc) return;
  const fin = calculateEncounterFinance(state, enc.id);
  const sede = getProfileSedeName(state.profile);
  const pm = state.profile.pagoMovil || {};
  const subject = `Informe Encuentro ${formatDateES(enc.date)} - ${sede} (${enc.venue})`;
  const body = [
    `REPORTE PARA COORDINACIÓN - RETO CREATIVO CLUB`,
    `Embajador: ${state.profile.name} (${Math.round(fin.rate * 100)}%) · Sede: ${sede}`,
    `Ubicación: ${state.profile.city || ''} - ${state.profile.zone || ''}`,
    `Pago Móvil Embajador: ${pm.bank || ''} | ${pm.idNumber || ''} | ${pm.phone || ''}`,
    `Fecha: ${formatDateES(enc.date)} (${formatTime12h(enc.timeStart)} a ${formatTime12h(enc.timeEnd)})`,
    `Local aliado: ${enc.venue} | Encargado: ${enc.managerName || 'N/A'}`,
    ``,
    `ASISTENCIA (SOLO QR ESCANEADOS):`,
    `- Un encuentro ($5 local): ${fin.singleScanned} -> $${fin.singleLocalTotal.toFixed(2)}`,
    `- Pase mensual ($${fin.monthlyLocalRate === 2.5 ? '2.50' : '2'} local): ${fin.monthlyScanned} -> $${fin.monthlyLocalTotal.toFixed(2)}`,
    `- Total QR escaneados: ${fin.totalScanned}`,
    `- Pago del Club al local: $${fin.localPayTotal.toFixed(2)}`,
    `- Pago Embajador (${Math.round(fin.rate * 100)}% neto): $${fin.ambassadorUsd.toFixed(2)} USD`,
    ``,
    `Conformidad del local: ${enc.conformity === 'conforme' ? 'Conforme' : 'Con observaciones'}`,
    `Observaciones: ${enc.observations || 'Ninguna'}`
  ].join('\n');

  window.location.href = `mailto:retocreativoclub@gmail.com?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
});

function markLocalReportDelivered(enc) {
  enc.localReportDelivered = true;
  saveState(state);
  syncEncounterToCloud(enc);
  renderAll();
}

document.getElementById('btn-preview-pdf').addEventListener('click', () => {
  const enc = syncReportInputsToEncounter();
  if (!enc) return;
  document.getElementById('pdf-render-target').innerHTML = buildLocalReportHtml(state, enc);
  document.getElementById('dialog-pdf-preview').showModal();
});
document.getElementById('btn-close-pdf-preview').addEventListener('click', () => {
  document.getElementById('dialog-pdf-preview').close();
});
document.getElementById('btn-download-pdf').addEventListener('click', async () => {
  const enc = syncReportInputsToEncounter();
  if (!enc) return;
  markLocalReportDelivered(enc);
  await downloadLocalReportPdf(state, enc);
});
document.getElementById('btn-modal-download-pdf').addEventListener('click', async () => {
  const enc = syncReportInputsToEncounter();
  if (!enc) return;
  markLocalReportDelivered(enc);
  await downloadLocalReportPdf(state, enc);
});
document.getElementById('btn-print-pdf').addEventListener('click', () => {
  const enc = syncReportInputsToEncounter();
  if (!enc) return;
  markLocalReportDelivered(enc);
  printLocalReport(state, enc);
});

function populateRegionDropdown(selectedRegionId) {
  const sel = document.getElementById('set-region-select');
  sel.innerHTML = '';
  for (const r of OFFICIAL_REGIONS) {
    const opt = document.createElement('option');
    opt.value = r.id;
    opt.textContent = `${r.label} (${r.states})`;
    opt.selected = r.id === selectedRegionId;
    sel.appendChild(opt);
  }
}

function populateCityDropdown(regionId, selectedCity) {
  const cities = LOCATION_CATALOG[regionId] || LOCATION_CATALOG.fucsia;
  const sel = document.getElementById('set-city-select');
  sel.innerHTML = '';
  const cityNames = Object.keys(cities);
  for (const c of cityNames) {
    const opt = document.createElement('option');
    opt.value = c;
    opt.textContent = c;
    opt.selected = c === selectedCity;
    sel.appendChild(opt);
  }
  const activeCity = sel.value || cityNames[0];
  populateZoneDropdown(regionId, activeCity, state.profile.zone);
}

function populateZoneDropdown(regionId, cityName, selectedZone) {
  const zones = (LOCATION_CATALOG[regionId] && LOCATION_CATALOG[regionId][cityName]) || [];
  const sel = document.getElementById('set-zone-select');
  sel.innerHTML = '';
  for (const z of zones) {
    const opt = document.createElement('option');
    opt.value = z;
    opt.textContent = z;
    opt.selected = z === selectedZone;
    sel.appendChild(opt);
  }
}

function populateBanksDropdown(selectedBank) {
  const sel = document.getElementById('set-pm-bank');
  sel.innerHTML = '';
  for (const b of VENEZUELA_BANKS) {
    const opt = document.createElement('option');
    opt.value = b;
    opt.textContent = b;
    opt.selected = b === selectedBank;
    sel.appendChild(opt);
  }
}

function updateSedePreviewBox() {
  const regionId = document.getElementById('set-region-select').value || state.profile.regionId;
  const region = getRegionById(regionId);
  const adj = document.getElementById('set-adjective').value.trim();
  const full = buildSedeName(regionId, adj);

  document.getElementById('settings-region-states').textContent = `${region.label}: ${region.states}`;
  document.getElementById('set-sede-preview').textContent = full;
  const badge = document.getElementById('set-sede-badge');
  badge.textContent = full;
  badge.style.background = region.hex;
  badge.style.color = region.textColor;
}

document.getElementById('set-region-select').addEventListener('change', (e) => {
  const regionId = e.target.value;
  populateCityDropdown(regionId, '');
  updateSedePreviewBox();
});
document.getElementById('set-city-select').addEventListener('change', (e) => {
  const regionId = document.getElementById('set-region-select').value;
  populateZoneDropdown(regionId, e.target.value, '');
});
document.getElementById('set-adjective').addEventListener('input', updateSedePreviewBox);

function renderSettingsView() {
  const regionId = state.profile.regionId || 'fucsia';
  document.getElementById('set-name').value = state.profile.name || '';
  document.getElementById('set-email').value = state.profile.email || '';
  populateRegionDropdown(regionId);
  populateCityDropdown(regionId, state.profile.city || 'Caracas');
  populateZoneDropdown(regionId, document.getElementById('set-city-select').value, state.profile.zone || 'Chacao');

  document.getElementById('set-adjective').value = state.profile.sedeAdjective || '';
  document.getElementById('set-venue').value = state.profile.defaultVenue || '';
  document.getElementById('set-address').value = state.profile.defaultAddress || '';
  document.getElementById('set-time-start').value = state.profile.defaultTimeStart || '17:30';
  document.getElementById('set-time-end').value = state.profile.defaultTimeEnd || '19:30';

  const pm = state.profile.pagoMovil || {};
  populateBanksDropdown(pm.bank || VENEZUELA_BANKS[0]);
  document.getElementById('set-pm-id').value = pm.idNumber || '';
  document.getElementById('set-pm-phone').value = pm.phone || '';
  document.getElementById('set-pm-holder').value = pm.holder || '';

  const rif = state.profile.rifFile || {};
  const rifPill = document.getElementById('set-rif-pill');
  const rifNameEl = document.getElementById('set-rif-filename');
  if (rif.name) {
    rifPill.textContent = 'Cargado';
    rifPill.className = 'status-pill status-pill--active';
    rifNameEl.textContent = `Archivo adjunto: ${rif.name}`;
  } else {
    rifPill.textContent = 'Pendiente';
    rifPill.className = 'status-pill status-pill--warn';
    rifNameEl.textContent = 'Aún no has subido tu RIF actualizado.';
  }

  document.getElementById('set-role-label').textContent = state.profile.isRegional
    ? 'Embajador Regional (40% del neto)'
    : 'Embajador (35% del neto)';

  updateSedePreviewBox();
}

document.getElementById('set-rif-input').addEventListener('change', (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    state.profile.rifFile = {
      name: file.name,
      dataUrl: reader.result,
      uploadedAt: new Date().toISOString()
    };
    saveState(state);
    renderSettingsView();
  };
  reader.readAsDataURL(file);
});

document.getElementById('settings-form').addEventListener('submit', (e) => {
  e.preventDefault();
  state.profile.name = document.getElementById('set-name').value.trim();
  state.profile.email = document.getElementById('set-email').value.trim();
  state.profile.regionId = document.getElementById('set-region-select').value;
  state.profile.city = document.getElementById('set-city-select').value;
  state.profile.zone = document.getElementById('set-zone-select').value;
  state.profile.sedeAdjective = document.getElementById('set-adjective').value.trim();
  state.profile.defaultVenue = document.getElementById('set-venue').value.trim();
  state.profile.defaultAddress = document.getElementById('set-address').value.trim();
  state.profile.defaultTimeStart = document.getElementById('set-time-start').value;
  state.profile.defaultTimeEnd = document.getElementById('set-time-end').value;
  state.profile.pagoMovil = {
    bank: document.getElementById('set-pm-bank').value,
    idNumber: document.getElementById('set-pm-id').value.trim(),
    phone: document.getElementById('set-pm-phone').value.trim(),
    holder: document.getElementById('set-pm-holder').value.trim()
  };
  state.profile.registered = true;
  saveState(state);
  if (isCloudEnabled()) {
    const auth = getAuth();
    apiPost({
      action: 'save_profile',
      clave: auth?.clave || '',
      profile: {
        ...state.profile,
        rifName: state.profile.rifFile?.name || '',
        rifDataUrl: state.profile.rifFile?.dataUrl || ''
      }
    }).catch(() => {});
  }
  renderAll();
  alert(`Cuenta, sede "${getProfileSedeName(state.profile)}" (${state.profile.city} - ${state.profile.zone}) y Pago Móvil guardados.`);
});

document.getElementById('btn-reset-demo').addEventListener('click', () => {
  if (confirm('¿Restaurar los datos iniciales de la sede?')) {
    state = resetDemoState();
    activeEncounterId = state.encounters[0]?.id || '';
    const auth = getAuth();
    if (auth) authenticateAndSync(auth.email, auth.clave);
    else renderAll();
  }
});

function openCoordinationModal() {
  document.getElementById('coord-pin-error').textContent = '';
  document.getElementById('coord-pin-form').classList.toggle('hidden', coordUnlocked);
  document.getElementById('coord-controls').classList.toggle('hidden', !coordUnlocked);
  if (coordUnlocked) {
    syncCoordPanelFields();
    loadPendingVentas();
    loadAuthorizedAmbassadors();
  }
  document.getElementById('dialog-coordination').showModal();
}

function syncCoordPanelFields() {
  document.getElementById('coord-role-select').value = state.profile.isRegional ? 'regional' : 'standard';
  document.getElementById('coord-price-single').value = state.profile.ticketPrices.un_encuentro;
  document.getElementById('coord-price-monthly').value = state.profile.ticketPrices.pase_mensual;
  document.getElementById('coord-api-url').value = getAppsScriptUrl();
  document.getElementById('coord-api-status').textContent = isCloudEnabled() ? 'Conectado a Apps Script' : 'Modo local (sin URL aún)';
  const sel = document.getElementById('coord-encounter-select');
  const enc = getEncounter(sel.value) || getEncounter();
  if (enc) {
    document.getElementById('coord-pay-date').value = enc.localPayment?.date || '';
    document.getElementById('coord-pay-method').value = enc.localPayment?.method || '';
    document.getElementById('coord-pay-ref').value = enc.localPayment?.reference || '';
  }
}

const coordHeaderBtn = document.getElementById('btn-open-coord-panel');
if (coordHeaderBtn) {
  if (new URLSearchParams(window.location.search).get('coord') === '1') {
    coordHeaderBtn.classList.remove('hidden');
  }
  coordHeaderBtn.addEventListener('click', openCoordinationModal);
}
document.getElementById('btn-settings-coord').addEventListener('click', openCoordinationModal);
document.getElementById('btn-close-coord').addEventListener('click', () => {
  document.getElementById('dialog-coordination').close();
});

document.getElementById('coord-pin-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const pin = document.getElementById('coord-pin-input').value.trim();
  if (pin !== COORDINATION_PIN) {
    document.getElementById('coord-pin-error').textContent = 'PIN incorrecto. (Usa 2026 en modo demo)';
    return;
  }
  coordPin = pin;
  coordUnlocked = true;
  document.getElementById('coord-pin-input').value = '';
  document.getElementById('coord-pin-form').classList.add('hidden');
  document.getElementById('coord-controls').classList.remove('hidden');
  syncCoordPanelFields();
  loadPendingVentas();
  loadAuthorizedAmbassadors();
});

async function loadAuthorizedAmbassadors() {
  const listEl = document.getElementById('coord-ambassadors-list');
  if (!listEl) return;
  if (!isCloudEnabled() || !coordPin) {
    listEl.innerHTML = '<p class="muted-text">Conecta Google Apps Script para ver los embajadores autorizados.</p>';
    return;
  }
  listEl.innerHTML = '<p class="muted-text">Consultando embajadores…</p>';
  try {
    const res = await apiGet({ action: 'list_ambassadors', pin: coordPin });
    if (!res || !res.ok) {
      listEl.innerHTML = `<p class="muted-text">${escHtml(res?.error || 'No se pudo cargar la lista.')}</p>`;
      return;
    }
    const list = res.ambassadors || [];
    if (!list.length) {
      listEl.innerHTML = '<p class="muted-text">Aún no hay embajadores autorizados en la hoja.</p>';
      return;
    }
    listEl.innerHTML = '';
    for (const a of list) {
      const row = document.createElement('div');
      row.className = 'venta-item';
      row.innerHTML = `
        <div class="venta-item__top">
          <span>${escHtml(a.nombre || a.email)}</span>
          <span class="status-pill ${a.tiene_clave ? 'status-pill--active' : 'status-pill--warn'}">${a.tiene_clave ? 'Clave activa' : 'Sin clave'}</span>
        </div>
        <div class="venta-item__meta">${escHtml(a.email)} · Región ${escHtml(a.region_id || 'fucsia')}${a.es_regional_40 ? ' · Regional 40%' : ''}</div>
        ${a.tiene_clave ? `<div class="venta-item__actions"><button type="button" class="btn btn--outline btn--sm" data-reset-pass="${escHtml(a.email)}">Reset clave</button></div>` : ''}
      `;
      row.querySelector('[data-reset-pass]')?.addEventListener('click', async (ev) => {
        const email = ev.currentTarget.getAttribute('data-reset-pass');
        if (!confirm(`¿Limpiar la clave de ${email} para que cree una nueva desde "¿Primera vez?"?`)) return;
        const btn = ev.currentTarget;
        btn.disabled = true;
        try {
          const r = await apiPost({ action: 'reset_ambassador_password', pin: coordPin, email });
          if (r && r.ok) {
            await loadAuthorizedAmbassadors();
            alert('Clave reiniciada. El embajador ya puede crear una nueva desde "¿Primera vez?".');
          } else {
            alert(r?.error || 'No se pudo reiniciar la clave.');
            btn.disabled = false;
          }
        } catch {
          alert('Error de conexión.');
          btn.disabled = false;
        }
      });
      listEl.appendChild(row);
    }
  } catch {
    listEl.innerHTML = '<p class="muted-text">Error de conexión al consultar Embajadores.</p>';
  }
}

document.getElementById('btn-refresh-ambassadors')?.addEventListener('click', loadAuthorizedAmbassadors);

document.getElementById('coord-ambassador-form')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!isCloudEnabled() || !coordPin) {
    alert('Conecta Google Apps Script primero.');
    return;
  }
  const email = document.getElementById('coord-amb-email').value.trim().toLowerCase();
  const claveAcceso = (document.getElementById('coord-amb-clave')?.value || '').trim();
  try {
    const res = await apiPost({
      action: 'upsert_ambassador',
      pin: coordPin,
      email,
      claveAcceso
    });
    if (res && res.ok) {
      document.getElementById('coord-ambassador-form').reset();
      await loadAuthorizedAmbassadors();
      alert(res.created ? 'Embajador autorizado. Ya puede entrar y crear su clave.' : 'Embajador actualizado.');
    } else {
      alert(res?.error || 'No se pudo guardar el embajador.');
    }
  } catch {
    alert('Error de conexión al guardar el embajador.');
  }
});

async function loadPendingVentas() {
  const listEl = document.getElementById('coord-ventas-list');
  if (!listEl) return;
  if (!isCloudEnabled() || !coordPin) {
    listEl.innerHTML = '<p class="muted-text">Conecta Google Apps Script para consultar los pagos pendientes.</p>';
    return;
  }
  listEl.innerHTML = '<p class="muted-text">Consultando pagos pendientes…</p>';
  try {
    const res = await apiGet({ action: 'ventas_pendientes', pin: coordPin });
    if (!res || !res.ok) {
      listEl.innerHTML = `<p class="muted-text">${escHtml(res?.error || 'No se pudieron cargar los pagos.')}</p>`;
      return;
    }
    const ventas = res.ventas || [];
    if (!ventas.length) {
      listEl.innerHTML = '<p class="muted-text">No hay pagos pendientes por verificar en este momento.</p>';
      return;
    }
    listEl.innerHTML = '';
    for (const v of ventas) {
      const card = document.createElement('div');
      card.className = 'venta-item';
      const ticketLbl = v.tipo_ticket === 'pase_mensual' ? 'Pase mensual ($30)' : 'Una sesión ($15)';
      card.innerHTML = `
        <div class="venta-item__top">
          <span>${escHtml(v.nombre)} · ${escHtml(v.codigo_qr || v.venta_id)}</span>
          <span class="status-pill status-pill--warn">*${escHtml(v.referencia_4 || '—')}</span>
        </div>
        <div class="venta-item__meta">
          ${escHtml(ticketLbl)} · Fechas: ${escHtml(v.encuentro_ids)}<br>
          ${escHtml(v.metodo_pago)} · $${escHtml(v.monto_usd)} USD${v.monto_bs ? ` (Bs. ${escHtml(v.monto_bs)})` : ''}${v.fecha_pago ? ` · Fecha pago: ${escHtml(v.fecha_pago)}` : ''}<br>
          ${escHtml(v.correo)} · ${escHtml(v.whatsapp)}
        </div>
        <div class="venta-item__actions">
          <button type="button" class="btn btn--primary btn--sm" data-approve="${escHtml(v.venta_id)}">Aprobar y emitir QR</button>
          <button type="button" class="btn btn--outline btn--sm" data-reject="${escHtml(v.venta_id)}">Rechazar</button>
        </div>
      `;
      card.querySelector('[data-approve]').addEventListener('click', async (ev) => {
        const btn = ev.currentTarget;
        btn.disabled = true;
        btn.textContent = 'Aprobando…';
        const auth = getAuth();
        try {
          const r = await apiPost({
            action: 'verificar_venta',
            pin: coordPin,
            ventaId: v.venta_id,
            embajadorEmail: auth?.email || state.profile.email
          });
          if (r && r.ok) {
            await loadPendingVentas();
            if (auth) await authenticateAndSync(auth.email, auth.clave);
          } else {
            alert(r?.error || 'No se pudo aprobar el pago.');
            btn.disabled = false;
            btn.textContent = 'Aprobar y emitir QR';
          }
        } catch {
          alert('Error de conexión al aprobar.');
          btn.disabled = false;
          btn.textContent = 'Aprobar y emitir QR';
        }
      });
      card.querySelector('[data-reject]').addEventListener('click', async (ev) => {
        if (!confirm(`¿Rechazar el pago de ${v.nombre}?`)) return;
        const btn = ev.currentTarget;
        btn.disabled = true;
        try {
          const r = await apiPost({ action: 'rechazar_venta', pin: coordPin, ventaId: v.venta_id });
          if (r && r.ok) await loadPendingVentas();
          else {
            alert(r?.error || 'No se pudo rechazar.');
            btn.disabled = false;
          }
        } catch {
          btn.disabled = false;
        }
      });
      listEl.appendChild(card);
    }
  } catch {
    listEl.innerHTML = '<p class="muted-text">Error de conexión al consultar Ventas.</p>';
  }
}

document.getElementById('btn-refresh-ventas')?.addEventListener('click', loadPendingVentas);

document.getElementById('coord-role-select').addEventListener('change', (e) => {
  state.profile.isRegional = e.target.value === 'regional';
  saveState(state);
  if (isCloudEnabled() && coordPin) {
    const auth = getAuth();
    apiPost({
      action: 'coord_update',
      pin: coordPin,
      email: auth?.email || state.profile.email,
      isRegional: state.profile.isRegional
    }).catch(() => {});
  }
  renderAll();
});

document.getElementById('coord-prices-form').addEventListener('submit', (e) => {
  e.preventDefault();
  state.profile.ticketPrices.un_encuentro = Number(document.getElementById('coord-price-single').value);
  state.profile.ticketPrices.pase_mensual = Number(document.getElementById('coord-price-monthly').value);
  saveState(state);
  if (isCloudEnabled() && coordPin) {
    apiPost({
      action: 'coord_update',
      pin: coordPin,
      ticketPrices: state.profile.ticketPrices
    }).catch(() => {});
  }
  renderAll();
  alert('Tarifas oficiales del Club actualizadas.');
});

document.getElementById('coord-api-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const url = document.getElementById('coord-api-url').value.trim();
  setAppsScriptUrl(url);
  const statusEl = document.getElementById('coord-api-status');
  if (!url) {
    statusEl.textContent = 'Modo local activo (URL vacía).';
    return;
  }
  statusEl.textContent = 'Probando conexión...';
  try {
    const res = await apiGet({ action: 'ping' });
    statusEl.textContent = res.ok ? 'Conexión exitosa con Google Apps Script.' : `Error: ${res.error || 'respuesta inválida'}`;
    const auth = getAuth();
    if (res.ok && auth) authenticateAndSync(auth.email, auth.clave);
  } catch (err) {
    statusEl.textContent = `No se pudo conectar: ${err.message}`;
  }
});

document.getElementById('coord-encounter-select').addEventListener('change', syncCoordPanelFields);

document.getElementById('coord-payment-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const encId = document.getElementById('coord-encounter-select').value;
  const enc = getEncounter(encId);
  if (!enc) return;

  enc.localPayment = {
    status: 'synced',
    date: document.getElementById('coord-pay-date').value.trim(),
    method: document.getElementById('coord-pay-method').value.trim(),
    reference: document.getElementById('coord-pay-ref').value.trim()
  };
  saveState(state);
  if (isCloudEnabled() && coordPin) {
    apiPost({
      action: 'coord_update',
      pin: coordPin,
      encounterId: enc.id,
      localPayment: enc.localPayment
    }).catch(() => {});
  }
  renderAll();
  alert('Pago de Lunes/Jueves sincronizado en el Informe y PDF.');
});

function populateCurriculumSelects() {
  const monthSel = document.getElementById('enc-month-select');
  monthSel.innerHTML = '';
  for (const [key, data] of Object.entries(MONTHLY_CURRICULUM)) {
    const opt = document.createElement('option');
    opt.value = key;
    opt.textContent = `${data.month} · ${data.theme}`;
    monthSel.appendChild(opt);
  }
  populateSessionSelect();
}

function populateSessionSelect() {
  const monthKey = document.getElementById('enc-month-select').value;
  const data = MONTHLY_CURRICULUM[monthKey] || MONTHLY_CURRICULUM.jun;
  const sesSel = document.getElementById('enc-session-select');
  sesSel.innerHTML = '';
  data.sessions.forEach((s, idx) => {
    const opt = document.createElement('option');
    opt.value = String(idx);
    opt.textContent = `${s.code} · ${s.guided.slice(0, 38)}...`;
    sesSel.appendChild(opt);
  });
  updateNewEncounterTitle();
}

function updateNewEncounterTitle() {
  const monthKey = document.getElementById('enc-month-select').value;
  const sesIdx = Number(document.getElementById('enc-session-select').value || 0);
  const data = MONTHLY_CURRICULUM[monthKey];
  const ses = data?.sessions[sesIdx];
  if (data && ses) {
    document.getElementById('enc-title').value = `${data.theme} · ${ses.code}`;
  }
}

document.getElementById('enc-month-select').addEventListener('change', populateSessionSelect);
document.getElementById('enc-session-select').addEventListener('change', updateNewEncounterTitle);

document.getElementById('btn-new-encounter').addEventListener('click', () => {
  populateCurriculumSelects();
  document.getElementById('enc-venue').value = state.profile.defaultVenue || '';
  document.getElementById('enc-address').value = state.profile.defaultAddress || '';
  document.getElementById('enc-time-start').value = state.profile.defaultTimeStart || '17:30';
  document.getElementById('enc-time-end').value = state.profile.defaultTimeEnd || '19:30';
  document.getElementById('dialog-new-encounter').showModal();
});
document.getElementById('btn-close-new-encounter').addEventListener('click', () => {
  document.getElementById('dialog-new-encounter').close();
});

document.getElementById('new-encounter-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const id = `enc-${Date.now().toString(36)}`;
  const newEnc = {
    id,
    title: document.getElementById('enc-title').value.trim(),
    monthKey: document.getElementById('enc-month-select').value,
    sessionIndex: Number(document.getElementById('enc-session-select').value || 0),
    date: document.getElementById('enc-date').value,
    timeStart: document.getElementById('enc-time-start').value,
    timeEnd: document.getElementById('enc-time-end').value,
    venue: document.getElementById('enc-venue').value.trim(),
    address: document.getElementById('enc-address').value.trim(),
    managerName: document.getElementById('enc-manager').value.trim(),
    observations: '',
    conformity: 'conforme',
    localReportDelivered: false,
    reportSubmitted: false,
    reportSubmittedAt: null,
    reportPhotoDataUrl: null,
    localPayment: { status: 'pending', date: '', method: '', reference: '' }
  };
  state.encounters.unshift(newEnc);
  activeEncounterId = id;
  saveState(state);
  syncEncounterToCloud(newEnc);
  document.getElementById('new-encounter-form').reset();
  document.getElementById('dialog-new-encounter').close();
  renderAll();
});

function openPublicSignupModal(encounterId) {
  const enc = getEncounter(encounterId);
  if (!enc) return;
  const sede = getProfileSedeName(state.profile);
  const region = getRegionById(state.profile.regionId);
  const badge = document.getElementById('pub-sede-badge');
  badge.textContent = `Inscripción · ${sede}`;
  badge.style.background = region.hex;
  badge.style.color = region.textColor;

  document.getElementById('pub-class-title').textContent = enc.title;
  document.getElementById('pub-encounter-info').textContent =
    `${formatDateES(enc.date)} · ${formatTime12h(enc.timeStart)} a ${formatTime12h(enc.timeEnd)} · ${enc.venue}${enc.address ? ` (${enc.address})` : ''} · Embajador: ${state.profile.name}`;
  document.getElementById('pub-ticket-result').classList.add('hidden');
  document.getElementById('public-signup-form').classList.remove('hidden');
  document.getElementById('public-signup-form').dataset.encounterId = enc.id;
  document.getElementById('dialog-public-signup').showModal();
}

document.getElementById('btn-open-public-signup').addEventListener('click', () => {
  openPublicSignupModal(activeEncounterId);
});
document.getElementById('btn-close-public-signup').addEventListener('click', () => {
  document.getElementById('dialog-public-signup').close();
});

document.getElementById('public-signup-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const encId = e.currentTarget.dataset.encounterId || activeEncounterId;
  const code = `RCC-${Math.floor(100 + Math.random() * 900)}`;
  const reg = {
    id: `reg-${Date.now().toString(36)}`,
    encounterId: encId,
    name: document.getElementById('pub-name').value.trim(),
    contact: document.getElementById('pub-contact').value.trim(),
    ticketType: document.getElementById('pub-ticket-type').value,
    qrCode: code,
    confirmedAt: new Date().toISOString(),
    scanned: false,
    scannedAt: null
  };

  state.registrations.unshift(reg);
  saveState(state);
  if (isCloudEnabled()) {
    const auth = getAuth();
    apiPost({
      action: 'public_signup',
      email: auth?.email || state.profile.email,
      registration: reg
    }).catch(() => {});
  }

  document.getElementById('public-signup-form').reset();
  document.getElementById('public-signup-form').classList.add('hidden');
  document.getElementById('pub-ticket-result').classList.remove('hidden');
  document.getElementById('pub-ticket-code').textContent = `Código de ticket: ${reg.qrCode}`;
  renderTicketQr(document.getElementById('pub-qr-canvas'), reg);
  renderAll();
});

const savedAuth = getAuth();
if (savedAuth && savedAuth.email && savedAuth.clave) {
  authenticateAndSync(savedAuth.email, savedAuth.clave);
} else {
  setAppUnlocked(false);
}