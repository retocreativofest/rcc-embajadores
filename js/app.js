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
  formatTime12h,
  normalizeEncounterId,
  LOCAL_CONSUMPTION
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

    if (res.localProfile) {
      const lp = res.localProfile;
      state.profile.localPaymentInfo = {
        manager: lp.manager || state.profile.localPaymentInfo?.manager || '',
        bank: lp.bank || state.profile.localPaymentInfo?.bank || '0172 - Bancamiga',
        rif: lp.rif || state.profile.localPaymentInfo?.rif || '',
        pmPhone: lp.pm_phone || state.profile.localPaymentInfo?.pmPhone || '',
        waPhone: lp.wa_phone || state.profile.localPaymentInfo?.waPhone || '',
        receiptEmail: lp.email_comprobante || state.profile.localPaymentInfo?.receiptEmail || ''
      };
    }

    if (res.config) {
      state.profile.ticketPrices = {
        un_encuentro: Number(res.config.precio_un_encuentro || state.profile.ticketPrices.un_encuentro || 15),
        pase_mensual: Number(res.config.precio_pase_mensual || state.profile.ticketPrices.pase_mensual || 10)
      };
    }

    if (Array.isArray(res.encounters) && res.encounters.length > 0) {
      const localMap = new Map(state.encounters.map((e) => [normalizeEncounterId(e.id) || e.id, e]));
      const remoteIds = new Set();
      const mergedEncs = res.encounters.map((r) => {
        const id = normalizeEncounterId(r.id) || String(r.id || '').trim();
        remoteIds.add(id);
        const loc = localMap.get(id) || {};
        const dateVal = normalizeEncounterId(r.fecha) || normalizeEncounterId(loc.date) || id;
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
      ${pmComplete ? `${escHtml(pm.bank)} · ${escHtml(pm.idNumber)} · ${escHtml(pm.phone)}${pm.holder ? ` · ${escHtml(pm.holder)}` : ''}` : 'Completa tus datos de Pago Móvil en la pestaña Cuenta.'}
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
      <span class="svg-inline">${icon('calendar', 14)} ${escHtml(formatDateES(next.date))}</span>
      <span class="svg-inline">${icon('clock', 14)} ${escHtml(formatTime12h(next.timeStart))} - ${escHtml(formatTime12h(next.timeEnd))}</span>
      <span class="svg-inline">${icon('mapPin', 14)} ${escHtml(next.venue)}${next.address ? ` (${escHtml(next.address)})` : ''}</span>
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
        <div class="list-item__title">${escHtml(enc.title)}</div>
        <div class="list-item__sub">
          ${escHtml(formatDateES(enc.date))} · ${escHtml(enc.venue)} · ${fin.totalScanned}/${fin.totalConfirmed} QR escaneados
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
      btn.innerHTML = `${icon('qr', 14)} ${escHtml(r.qrCode)} · ${escHtml(r.name)}`;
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
  const safeRepPhoto = enc.reportPhotoDataUrl && /^(data:image\/(jpeg|png|webp);base64,|https:\/\/)/i.test(String(enc.reportPhotoDataUrl).trim()) ? String(enc.reportPhotoDataUrl).trim() : '';
  if (safeRepPhoto) {
    previewEl.innerHTML = `<img src="${escHtml(safeRepPhoto)}" alt="Foto adjunta al reporte" />`;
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

function populateLocalBanksDropdown(selectedBank) {
  const sel = document.getElementById('set-local-bank');
  if (!sel) return;
  sel.innerHTML = '';
  let found = false;
  for (const b of VENEZUELA_BANKS) {
    const opt = document.createElement('option');
    opt.value = b;
    opt.textContent = b;
    if (b === selectedBank) {
      opt.selected = true;
      found = true;
    }
    sel.appendChild(opt);
  }
  if (selectedBank && !found) {
    const custom = document.createElement('option');
    custom.value = selectedBank;
    custom.textContent = selectedBank;
    custom.selected = true;
    sel.appendChild(custom);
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

  const lp = state.profile.localPaymentInfo || {};
  populateLocalBanksDropdown(lp.bank || VENEZUELA_BANKS[0]);
  const lm = document.getElementById('set-local-manager');
  const lr = document.getElementById('set-local-rif');
  const lpm = document.getElementById('set-local-pm-phone');
  const lwa = document.getElementById('set-local-wa-phone');
  const le = document.getElementById('set-local-email');
  if (lm) lm.value = lp.manager || '';
  if (lr) lr.value = lp.rif || '';
  if (lpm) lpm.value = lp.pmPhone || '';
  if (lwa) lwa.value = lp.waPhone || '';
  if (le) le.value = lp.receiptEmail || '';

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
  state.profile.localPaymentInfo = {
    manager: (document.getElementById('set-local-manager')?.value || '').trim(),
    bank: document.getElementById('set-local-bank')?.value || '',
    rif: (document.getElementById('set-local-rif')?.value || '').trim(),
    pmPhone: (document.getElementById('set-local-pm-phone')?.value || '').trim(),
    waPhone: (document.getElementById('set-local-wa-phone')?.value || '').trim(),
    receiptEmail: (document.getElementById('set-local-email')?.value || '').trim().toLowerCase()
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
        sedeName: getProfileSedeName(state.profile),
        localPaymentInfo: state.profile.localPaymentInfo,
        rifName: state.profile.rifFile?.name || '',
        rifDataUrl: state.profile.rifFile?.dataUrl || ''
      }
    }).catch(() => {});
  }
  renderAll();
  alert(`Cuenta, datos de pago del local "${state.profile.defaultVenue || 'Aliado'}", sede "${getProfileSedeName(state.profile)}" y Pago Móvil guardados.`);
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
          <span class="status-pill status-pill--warn">${v.referencia_4 ? '*' + escHtml(v.referencia_4) : escHtml(v.metodo_pago || 'Pendiente')}</span>
        </div>
        <div class="venta-item__meta">
          ${escHtml(ticketLbl)} · Fechas: ${escHtml(v.encuentro_ids)}<br>
          ${escHtml(v.metodo_pago)} · $${escHtml(v.monto_usd)} USD${v.monto_bs ? ` (Bs. ${escHtml(v.monto_bs)})` : ''}${v.fecha_pago ? ` · Fecha pago: ${escHtml(v.fecha_pago)}` : ''}<br>
          ${escHtml(v.correo)} · ${escHtml(v.whatsapp)}
        </div>
        <div class="venta-item__actions">
          ${v.comprobante_url && /^https:\/\//i.test(String(v.comprobante_url).trim()) ? `<a class="btn btn--outline btn--sm" href="${escHtml(String(v.comprobante_url).trim())}" target="_blank" rel="noopener">📎 Ver comprobante</a>` : ''}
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

// ===== Diego Admin · Tesorería (Locales, Embajadores y Nómina) =====
let diegoSubtab = 'locales';
let diegoFilter = 'pending';
let diegoAmbFilter = 'pending';
let diegoNomFilter = 'pending';
let diegoAmbMonth = '';
let diegoNomMonth = '';
let diegoData = {
  config: {
    precio_un_encuentro: 15,
    precio_pase_mensual: 10,
    consumo_local_un_encuentro: 5,
    consumo_local_pase_mensual: 2,
    consumo_local_pase_mensual_stefany: 2.5
  },
  locales: [],
  ambassadors: [],
  encounters: [],
  inscriptions: [],
  ventas: [],
  ambassador_payments: [],
  nomina: [],
  nomina_payments: []
};
let diegoBcvRate = Number(localStorage.getItem('rcc_diego_bcv_rate') || 60);

function switchDiegoSubtab(subtab) {
  diegoSubtab = subtab || 'locales';
  document.querySelectorAll('[data-diego-subtab]').forEach((btn) => {
    const active = btn.getAttribute('data-diego-subtab') === diegoSubtab;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', String(active));
  });
  document.getElementById('diego-panel-locales')?.classList.toggle('hidden', diegoSubtab !== 'locales');
  document.getElementById('diego-panel-embajadores')?.classList.toggle('hidden', diegoSubtab !== 'embajadores');
  document.getElementById('diego-panel-nomina')?.classList.toggle('hidden', diegoSubtab !== 'nomina');
  renderDiegoActiveView();
}

function renderDiegoActiveView() {
  if (diegoSubtab === 'embajadores') renderDiegoAmbassadors();
  else if (diegoSubtab === 'nomina') renderDiegoNomina();
  else renderDiegoDashboard();
}

function switchCoordTab(tabName) {
  const isDiego = tabName === 'diego';
  document.getElementById('coord-tab-btn-general')?.classList.toggle('active', !isDiego);
  document.getElementById('coord-tab-btn-diego')?.classList.toggle('active', isDiego);
  document.getElementById('coord-tab-btn-general')?.setAttribute('aria-selected', String(!isDiego));
  document.getElementById('coord-tab-btn-diego')?.setAttribute('aria-selected', String(isDiego));
  document.getElementById('coord-tab-general')?.classList.toggle('hidden', isDiego);
  document.getElementById('coord-tab-diego')?.classList.toggle('hidden', !isDiego);
  if (isDiego) {
    const rateInput = document.getElementById('diego-bcv-rate');
    if (rateInput) rateInput.value = diegoBcvRate.toFixed(2);
    fetchLiveBcvRate();
    loadDiegoLocalesData();
  }
}

document.getElementById('coord-tab-btn-general')?.addEventListener('click', () => switchCoordTab('general'));
document.getElementById('coord-tab-btn-diego')?.addEventListener('click', () => switchCoordTab('diego'));

document.querySelectorAll('[data-diego-subtab]').forEach((btn) => {
  btn.addEventListener('click', () => switchDiegoSubtab(btn.getAttribute('data-diego-subtab')));
});

document.querySelectorAll('[data-diego-filter]').forEach((btn) => {
  btn.addEventListener('click', () => {
    diegoFilter = btn.getAttribute('data-diego-filter') || 'pending';
    document.querySelectorAll('[data-diego-filter]').forEach((b) => {
      b.classList.toggle('active', b === btn);
    });
    renderDiegoDashboard();
  });
});

document.querySelectorAll('[data-diego-amb-filter]').forEach((btn) => {
  btn.addEventListener('click', () => {
    diegoAmbFilter = btn.getAttribute('data-diego-amb-filter') || 'pending';
    document.querySelectorAll('[data-diego-amb-filter]').forEach((b) => {
      b.classList.toggle('active', b === btn);
    });
    renderDiegoAmbassadors();
  });
});

document.querySelectorAll('[data-diego-nom-filter]').forEach((btn) => {
  btn.addEventListener('click', () => {
    diegoNomFilter = btn.getAttribute('data-diego-nom-filter') || 'pending';
    document.querySelectorAll('[data-diego-nom-filter]').forEach((b) => {
      b.classList.toggle('active', b === btn);
    });
    renderDiegoNomina();
  });
});

document.getElementById('diego-amb-month')?.addEventListener('change', (e) => {
  diegoAmbMonth = e.target.value;
  renderDiegoAmbassadors();
});
document.getElementById('diego-nom-month')?.addEventListener('change', (e) => {
  diegoNomMonth = e.target.value;
  renderDiegoNomina();
});

document.getElementById('diego-bcv-rate')?.addEventListener('input', (e) => {
  const val = Number(e.target.value);
  if (val > 0) {
    diegoBcvRate = val;
    localStorage.setItem('rcc_diego_bcv_rate', String(val));
    renderDiegoActiveView();
  }
});

document.getElementById('btn-diego-refresh')?.addEventListener('click', () => {
  fetchLiveBcvRate();
  loadDiegoLocalesData();
});
document.getElementById('btn-diego-amb-refresh')?.addEventListener('click', () => {
  fetchLiveBcvRate();
  loadDiegoLocalesData();
});

document.getElementById('btn-diego-toggle-local-form')?.addEventListener('click', () => {
  document.getElementById('diego-local-form')?.classList.toggle('hidden');
});
document.getElementById('btn-diego-cancel-local-form')?.addEventListener('click', () => {
  document.getElementById('diego-local-form')?.classList.add('hidden');
});

document.getElementById('btn-diego-toggle-nomina-form')?.addEventListener('click', () => {
  const form = document.getElementById('diego-nomina-form');
  if (!form) return;
  if (form.classList.contains('hidden')) {
    form.reset();
    document.getElementById('dn-id').value = '';
    document.getElementById('dn-dia').value = '1';
    document.getElementById('dn-activo').checked = true;
    form.classList.remove('hidden');
  } else {
    form.classList.add('hidden');
  }
});
document.getElementById('btn-diego-cancel-nomina-form')?.addEventListener('click', () => {
  document.getElementById('diego-nomina-form')?.classList.add('hidden');
});

async function fetchLiveBcvRate() {
  const srcEl = document.getElementById('diego-bcv-source');
  if (srcEl) srcEl.textContent = 'Actualizando BCV…';
  try {
    const res = await fetch('https://ve.dolarapi.com/v1/dolares/oficial');
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const data = await res.json();
    const avg = Number(data?.promedio || 0);
    if (avg > 0) {
      diegoBcvRate = avg;
      localStorage.setItem('rcc_diego_bcv_rate', String(avg));
      const inp = document.getElementById('diego-bcv-rate');
      if (inp) inp.value = avg.toFixed(2);
      if (srcEl) srcEl.textContent = 'BCV oficial en vivo';
      renderDiegoActiveView();
      return;
    }
  } catch {
    if (srcEl) srcEl.textContent = 'Editable manualmente';
  }
}

function normalizePeriod(raw) {
  const d = normalizeEncounterId(raw);
  const m = String(d || '').match(/^(\d{4}-\d{2})/);
  return m ? m[1] : String(raw || '').trim();
}

function formatMonthLabelES(ym) {
  const names = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
  const m = String(ym || '').match(/^(\d{4})-(\d{2})$/);
  if (!m) return ym || '';
  return `${names[Math.max(0, Math.min(11, Number(m[2]) - 1))]} ${m[1]}`;
}

function getFirstOfNextMonthLabel(ym) {
  const m = String(ym || '').match(/^(\d{4})-(\d{2})$/);
  if (!m) return { label: '1° del mes', short: '1° mes' };
  let y = Number(m[1]);
  let mo = Number(m[2]) + 1;
  if (mo > 12) { mo = 1; y += 1; }
  const mm = String(mo).padStart(2, '0');
  return { label: `01/${mm}/${y}`, short: `01/${mm}` };
}

function normalizeWaPhone(raw) {
  const digits = String(raw || '').replace(/\D+/g, '');
  if (!digits) return '';
  return digits.startsWith('58') ? digits : `58${digits.replace(/^0/, '')}`;
}

function populateDiegoMonthSelects() {
  const now = new Date();
  const currentYm = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const monthsSet = new Set([currentYm, '2027-01']);
  const salesMonths = new Set();

  for (const e of diegoData.encounters) {
    const p = normalizePeriod(e.fecha || e.id);
    if (/^\d{4}-\d{2}$/.test(p)) monthsSet.add(p);
  }
  for (const v of diegoData.ventas) {
    const ids = Array.isArray(v.encuentro_ids) ? v.encuentro_ids : [v.encuentro_ids];
    ids.forEach((raw) => {
      const p = normalizePeriod(raw);
      if (/^\d{4}-\d{2}$/.test(p)) {
        monthsSet.add(p);
        salesMonths.add(p);
      }
    });
  }
  for (const p of [...diegoData.ambassador_payments, ...diegoData.nomina_payments]) {
    const pm = normalizePeriod(p.periodo);
    if (/^\d{4}-\d{2}$/.test(pm)) monthsSet.add(pm);
  }

  const sortedDesc = [...monthsSet].sort((a, b) => b.localeCompare(a));
  if (!diegoAmbMonth || !monthsSet.has(diegoAmbMonth)) {
    const sortedSales = [...salesMonths].sort();
    diegoAmbMonth = sortedSales[0] || '2027-01';
  }
  if (!diegoNomMonth || !monthsSet.has(diegoNomMonth)) {
    diegoNomMonth = monthsSet.has(currentYm) ? currentYm : sortedDesc[0];
  }

  const fill = (id, selectedVal) => {
    const sel = document.getElementById(id);
    if (!sel) return;
    sel.innerHTML = sortedDesc.map((ym) =>
      `<option value="${ym}"${ym === selectedVal ? ' selected' : ''}>${escHtml(formatMonthLabelES(ym))}</option>`
    ).join('');
  };
  fill('diego-amb-month', diegoAmbMonth);
  fill('diego-nom-month', diegoNomMonth);
}

function fmtBs(amount) {
  return 'Bs. ' + Number(amount || 0).toLocaleString('es-VE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

function fmtUsd(amount) {
  return '$' + Number(amount || 0).toFixed(2).replace('.', ',');
}

function getNextLunJueDate(isoDate) {
  const clean = normalizeEncounterId(isoDate);
  const parts = clean.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const base = parts
    ? new Date(Number(parts[1]), Number(parts[2]) - 1, Number(parts[3]))
    : new Date();
  const day = base.getDay(); // 0=Dom, 1=Lun, 2=Mar, 3=Mié, 4=Jue, 5=Vie, 6=Sáb
  let add = 0;
  let dayLbl = 'Lun';
  if (day === 0) { add = 1; dayLbl = 'Lun'; }
  else if (day === 1) { add = 0; dayLbl = 'Lun'; }
  else if (day === 2) { add = 2; dayLbl = 'Jue'; }
  else if (day === 3) { add = 1; dayLbl = 'Jue'; }
  else if (day === 4) { add = 0; dayLbl = 'Jue'; }
  else if (day === 5) { add = 3; dayLbl = 'Lun'; }
  else { add = 2; dayLbl = 'Lun'; }
  const payDate = new Date(base.getFullYear(), base.getMonth(), base.getDate() + add);
  const dd = String(payDate.getDate()).padStart(2, '0');
  const mm = String(payDate.getMonth() + 1).padStart(2, '0');
  const yyyy = payDate.getFullYear();
  return { label: `${dayLbl} ${dd}/${mm}/${yyyy}`, sortMs: payDate.getTime(), short: `${dayLbl} ${dd}/${mm}` };
}

function getSaleLocalUnitUsd(sale, encMeta) {
  const isSingle = String(sale.tipo_ticket || '').toLowerCase() === 'un_encuentro';
  if (isSingle) return LOCAL_CONSUMPTION.un_encuentro;
  const email = String(encMeta?.embajador_email || '').toLowerCase();
  const venue = String(encMeta?.local || '').toLowerCase();
  if (/stefany|mentemilenial|retocreativofest|retocreativoclub/.test(email) || /neo\s*caf/.test(venue)) {
    return LOCAL_CONSUMPTION.pase_mensual_stefany;
  }
  return LOCAL_CONSUMPTION.pase_mensual;
}

async function loadDiegoLocalesData() {
  const listEl = document.getElementById('diego-locals-list');
  if (!isCloudEnabled() || !coordPin) {
    diegoData = {
      config: {
        precio_un_encuentro: Number(state.profile.ticketPrices?.un_encuentro || 15),
        precio_pase_mensual: Number(state.profile.ticketPrices?.pase_mensual || 10),
        consumo_local_un_encuentro: 5,
        consumo_local_pase_mensual: 2,
        consumo_local_pase_mensual_stefany: 2.5
      },
      locales: [{
        id: 'neo-cafe',
        venue: state.profile.defaultVenue || 'Neo Café',
        sede: getProfileSedeName(state.profile),
        embajador_email: state.profile.email || 'mentemilenial@gmail.com',
        manager: state.profile.defaultVenue || 'Neo Café',
        address: state.profile.defaultAddress || 'C.C. San Ignacio, Chacao, Caracas',
        bank: '', rif: '', pm_phone: '', wa_phone: ''
      }],
      ambassadors: [{
        id: 'demo',
        email: (state.profile.email || 'mentemilenial@gmail.com').toLowerCase(),
        nombre: state.profile.name || 'Embajador demo',
        region_id: state.profile.regionId || 'fucsia',
        adjetivo_sede: state.profile.sedeAdjective || 'Creativa',
        local_nombre: state.profile.defaultVenue || 'Neo Café',
        pm_banco: state.profile.pagoMovil?.bank || '',
        pm_cedula: state.profile.pagoMovil?.idNumber || '',
        pm_telefono: state.profile.pagoMovil?.phone || '',
        pm_titular: state.profile.pagoMovil?.holder || '',
        es_regional_40: Boolean(state.profile.isRegional)
      }],
      encounters: state.encounters.map((e) => ({
        id: normalizeEncounterId(e.id),
        fecha: normalizeEncounterId(e.date),
        titulo: e.title,
        local: e.venue,
        direccion: e.address,
        encargado: e.managerName,
        embajador_email: state.profile.email,
        informe_local_entregado: Boolean(e.localReportDelivered),
        reporte_coord_enviado: Boolean(e.reportSubmitted),
        pago_lj_estado: e.localPayment?.status || 'pending',
        pago_lj_fecha: e.localPayment?.date || '',
        pago_lj_metodo: e.localPayment?.method || '',
        pago_lj_ref: e.localPayment?.reference || ''
      })),
      inscriptions: state.registrations.map((r) => ({
        encuentro_id: normalizeEncounterId(r.encounterId),
        codigo_qr: String(r.qrCode || '').toUpperCase(),
        escaneado: Boolean(r.scanned)
      })),
      ventas: state.registrations.map((r) => ({
        nombre: r.name,
        tipo_ticket: r.ticketType,
        encuentro_ids: [normalizeEncounterId(r.encounterId)],
        codigo_qr_asignado: String(r.qrCode || '').toUpperCase()
      })),
      ambassador_payments: [],
      nomina: [
        { id: 'stefany-gonzalez', nombre: 'Stefany González', cargo: 'Directora Ejecutiva', monto_usd: 950, frecuencia: 'Mensual', dia_pago: '1', banco: '', cedula: '', telefono: '', wa_phone: '', activo: true },
        { id: 'diego-dionisio', nombre: 'Diego Dionisio', cargo: 'Administrador y Tesorería', monto_usd: 200, frecuencia: 'Mensual', dia_pago: '1', banco: '', cedula: '', telefono: '', wa_phone: '', activo: true },
        { id: 'yicel-contreras', nombre: 'Yicel Contreras', cargo: 'Reclutadora y Onboarding', monto_usd: 200, frecuencia: 'Mensual', dia_pago: '1', banco: '', cedula: '', telefono: '', wa_phone: '', activo: true },
        { id: 'ailed-pereira', nombre: 'Ailed Pereira', cargo: 'Creadora de Contenido', monto_usd: 100, frecuencia: 'Mensual', dia_pago: '1', banco: '', cedula: '', telefono: '', wa_phone: '', activo: true },
        { id: 'elizabet-contadora', nombre: 'Elizabet', cargo: 'Contadora', monto_usd: 80, frecuencia: 'Mensual', dia_pago: '1', banco: '', cedula: '', telefono: '', wa_phone: '', activo: true }
      ],
      nomina_payments: []
    };
    populateDiegoMonthSelects();
    renderDiegoActiveView();
    return;
  }

  if (listEl) listEl.innerHTML = '<p class="muted-text">Consultando tesorería, embajadores y nómina…</p>';
  try {
    const res = await apiGet({ action: 'admin_locales_data', pin: coordPin });
    if (!res || !res.ok) {
      if (listEl) listEl.innerHTML = `<p class="muted-text">${escHtml(res?.error || 'No se pudo cargar Tesorería.')}</p>`;
      return;
    }
    diegoData = {
      config: res.config || diegoData.config,
      locales: Array.isArray(res.locales) ? res.locales : [],
      ambassadors: Array.isArray(res.ambassadors) ? res.ambassadors : [],
      encounters: Array.isArray(res.encounters) ? res.encounters : [],
      inscriptions: Array.isArray(res.inscriptions) ? res.inscriptions : [],
      ventas: Array.isArray(res.ventas) ? res.ventas : [],
      ambassador_payments: Array.isArray(res.ambassador_payments) ? res.ambassador_payments : [],
      nomina: Array.isArray(res.nomina) ? res.nomina : [],
      nomina_payments: Array.isArray(res.nomina_payments) ? res.nomina_payments : []
    };
    populateDiegoMonthSelects();
    renderDiegoActiveView();
  } catch {
    if (listEl) listEl.innerHTML = '<p class="muted-text">Error de conexión al consultar Tesorería.</p>';
  }
}

function buildDiegoCardsData() {
  const encMap = new Map();
  for (const e of diegoData.encounters) {
    const nid = normalizeEncounterId(e.id) || normalizeEncounterId(e.fecha);
    if (!nid) continue;
    encMap.set(nid, { ...e, id: nid, fecha: normalizeEncounterId(e.fecha) || nid });
  }
  for (const locEnc of state.encounters) {
    const nid = normalizeEncounterId(locEnc.id) || normalizeEncounterId(locEnc.date);
    if (!nid || encMap.has(nid)) continue;
    encMap.set(nid, {
      id: nid,
      fecha: normalizeEncounterId(locEnc.date) || nid,
      titulo: locEnc.title,
      local: locEnc.venue || state.profile.defaultVenue || 'Neo Café',
      direccion: locEnc.address || state.profile.defaultAddress || '',
      encargado: locEnc.managerName || '',
      embajador_email: state.profile.email || '',
      pago_lj_estado: locEnc.localPayment?.status || 'pending',
      pago_lj_fecha: locEnc.localPayment?.date || '',
      pago_lj_metodo: locEnc.localPayment?.method || '',
      pago_lj_ref: locEnc.localPayment?.reference || ''
    });
  }
  for (const v of diegoData.ventas) {
    const ids = Array.isArray(v.encuentro_ids) ? v.encuentro_ids : [v.encuentro_ids];
    ids.forEach((rawId) => {
      const nid = normalizeEncounterId(rawId);
      if (nid && !encMap.has(nid)) {
        encMap.set(nid, {
          id: nid,
          fecha: nid,
          titulo: `Encuentro ${formatDateES(nid)}`,
          local: diegoData.locales[0]?.venue || state.profile.defaultVenue || 'Neo Café',
          direccion: diegoData.locales[0]?.address || '',
          encargado: diegoData.locales[0]?.manager || '',
          embajador_email: diegoData.locales[0]?.embajador_email || '',
          pago_lj_estado: 'pending',
          pago_lj_fecha: '',
          pago_lj_metodo: '',
          pago_lj_ref: ''
        });
      }
    });
  }

  const scannedSet = new Set(
    diegoData.inscriptions
      .filter((i) => i.escaneado)
      .map((i) => `${normalizeEncounterId(i.encuentro_id)}|${String(i.codigo_qr || '').toUpperCase()}`)
  );

  const cards = [];
  for (const enc of encMap.values()) {
    const matchingSales = diegoData.ventas.filter((v) => {
      const ids = (Array.isArray(v.encuentro_ids) ? v.encuentro_ids : [v.encuentro_ids])
        .map((x) => normalizeEncounterId(x));
      return ids.includes(enc.id) || ids.includes(enc.fecha);
    });
    const localProfile = diegoData.locales.find((l) =>
      String(l.venue || '').trim().toLowerCase() === String(enc.local || '').trim().toLowerCase()
    ) || diegoData.locales[0] || {};

    let estUsd = 0;
    let estCount = 0;
    let scannedUsd = 0;
    let scannedCount = 0;

    for (const s of matchingSales) {
      const unitUsd = getSaleLocalUnitUsd(s, { ...enc, embajador_email: enc.embajador_email || localProfile.embajador_email });
      estUsd += unitUsd;
      estCount += 1;
      const qrKey = `${enc.id}|${String(s.codigo_qr_asignado || '').toUpperCase()}`;
      if (scannedSet.has(qrKey)) {
        scannedUsd += unitUsd;
        scannedCount += 1;
      }
    }

    const isPaid = enc.pago_lj_estado === 'synced';
    const payUsd = scannedCount > 0 ? scannedUsd : estUsd;
    const paySchedule = getNextLunJueDate(enc.fecha);
    if (estCount === 0 && !isPaid && diegoData.encounters.every((e) => normalizeEncounterId(e.id) !== enc.id)) {
      continue;
    }

    cards.push({
      enc,
      localProfile,
      estUsd,
      estCount,
      scannedUsd,
      scannedCount,
      payUsd,
      paySchedule,
      isPaid
    });
  }

  cards.sort((a, b) => a.enc.fecha.localeCompare(b.enc.fecha));
  return cards;
}

function renderDiegoDashboard() {
  const listEl = document.getElementById('diego-locals-list');
  if (!listEl) return;

  const cards = buildDiegoCardsData();
  const pendingCards = cards.filter((c) => !c.isPaid);
  const paidCards = cards.filter((c) => c.isPaid);
  const totalPendingUsd = pendingCards.reduce((sum, c) => sum + c.payUsd, 0);
  const totalPendingBs = totalPendingUsd * diegoBcvRate;

  const bsEl = document.getElementById('diego-total-bs');
  const usdEl = document.getElementById('diego-total-usd');
  const nextEl = document.getElementById('diego-kpi-next');
  const pendEl = document.getElementById('diego-kpi-pending');
  const paidEl = document.getElementById('diego-kpi-paid');

  const heroLbl = document.getElementById('diego-hero-lbl');
  const nextLbl = document.getElementById('diego-kpi-next-lbl');
  if (heroLbl) heroLbl.textContent = 'Total pendiente a pagar a locales';
  if (nextLbl) nextLbl.textContent = 'Próx. pago (Lun/Jue)';
  if (bsEl) bsEl.textContent = fmtBs(totalPendingBs);
  if (usdEl) usdEl.textContent = `${fmtUsd(totalPendingUsd)} USD · Pre-pago estimado + QR reales`;
  if (pendEl) pendEl.textContent = String(pendingCards.length);
  if (paidEl) paidEl.textContent = String(paidCards.length);
  if (nextEl) {
    const nextWithDue = pendingCards.filter((c) => c.payUsd > 0)[0] || pendingCards[0];
    nextEl.textContent = nextWithDue ? nextWithDue.paySchedule.short : 'Al día';
  }

  const visible = diegoFilter === 'paid'
    ? paidCards
    : diegoFilter === 'all'
      ? cards
      : pendingCards;

  listEl.innerHTML = '';
  if (!visible.length) {
    listEl.innerHTML = `<p class="muted-text">No hay registros en el filtro "${escHtml(diegoFilter)}".</p>`;
    return;
  }

  for (const item of visible) {
    const { enc, localProfile, estUsd, estCount, scannedUsd, scannedCount, payUsd, paySchedule, isPaid } = item;
    const payBs = payUsd * diegoBcvRate;
    const venueName = enc.local || localProfile.venue || 'Local aliado';
    const sedeName = localProfile.sede || 'Reto Creativo Club';
    const bank = localProfile.bank || 'Sin banco registrado';
    const rif = localProfile.rif || 'Sin RIF/Cédula';
    const pmPhone = localProfile.pm_phone || 'Sin teléfono';
    const receiptEmail = String(localProfile.email_comprobante || '').trim().toLowerCase();
    const waPhoneRaw = String(localProfile.wa_phone || localProfile.pm_phone || '').replace(/\D+/g, '');
    const waPhone = waPhoneRaw ? (waPhoneRaw.startsWith('58') ? waPhoneRaw : `58${waPhoneRaw.replace(/^0/, '')}`) : '';
    const receiptText = `Hola ${localProfile.manager || venueName}, te adjunto el comprobante de pago de Reto Creativo Club por ${fmtBs(payBs)} (${fmtUsd(payUsd)} USD · Tasa BCV ${diegoBcvRate.toFixed(2)}) correspondiente al encuentro del ${formatDateES(enc.fecha)}.`;
    const waMsg = encodeURIComponent(receiptText);
    const mailSub = encodeURIComponent(`Comprobante de pago Reto Creativo Club · ${formatDateES(enc.fecha)}`);
    const mailBody = encodeURIComponent(receiptText);

    const card = document.createElement('div');
    card.className = `diego-local-card${isPaid ? ' paid' : ''}`;
    card.innerHTML = `
      <div class="diego-lc-head">
        <div>
          <div class="diego-lc-title">${escHtml(venueName)}</div>
          <div class="diego-lc-sub">${escHtml(sedeName)} · Encuentro ${escHtml(formatDateES(enc.fecha))}</div>
        </div>
        <span class="status-pill ${isPaid ? 'status-pill--active' : 'status-pill--warn'}">
          ${isPaid ? 'Pagado ✓' : (scannedCount > 0 ? 'QR final listo' : 'Pre-pago est.')}
        </span>
      </div>

      <div class="diego-amount-strip">
        <div>
          <div class="diego-amt-bs">${fmtBs(payBs)}</div>
          <div class="diego-amt-usd">${fmtUsd(payUsd)} USD · Tasa ${diegoBcvRate.toFixed(2)}</div>
        </div>
        <div class="diego-amt-date">
          <small>${isPaid ? 'Pagado el' : 'Corresponde pagar'}</small>
          <b>${escHtml(isPaid ? (enc.pago_lj_fecha || paySchedule.label) : paySchedule.label)}</b>
        </div>
      </div>

      <div class="diego-dual-amounts">
        <div class="diego-dual-box">
          <span>Estimación previa (${estCount} conf.)</span>
          <strong>${fmtUsd(estUsd)} · ${fmtBs(estUsd * diegoBcvRate)}</strong>
        </div>
        <div class="diego-dual-box">
          <span>QR escaneados (${scannedCount} reales)</span>
          <strong>${fmtUsd(scannedUsd)} · ${fmtBs(scannedUsd * diegoBcvRate)}</strong>
        </div>
      </div>

      <div class="diego-bank-box">
        <h4>Datos del local</h4>
        <div class="diego-kv"><span>Encargado</span><b class="text">${escHtml(localProfile.manager || enc.encargado || '—')}</b></div>
        <div class="diego-kv"><span>Banco</span><b class="text">${escHtml(bank)}</b></div>
        <div class="diego-kv"><span>RIF / Cédula</span><b>${escHtml(rif)}</b></div>
        <div class="diego-kv"><span>Pago Móvil</span><b>${escHtml(pmPhone)}</b></div>
        <div class="diego-kv"><span>Correo comprobante</span><b class="text">${escHtml(receiptEmail || 'Sin correo')}</b></div>
      </div>

      <div class="diego-actions">
        <button type="button" class="btn btn--outline btn--sm" data-copy-local="${escHtml(enc.id)}">📋 Copiar datos</button>
        ${waPhone
          ? `<a class="btn btn--sm diego-btn-wa" target="_blank" rel="noopener" href="https://wa.me/${waPhone}?text=${waMsg}">💬 Comprobante</a>`
          : `<button type="button" class="btn btn--outline btn--sm" data-edit-local="${escHtml(enc.id)}">✎ Agregar WA</button>`}
      </div>
      <div class="diego-actions">
        ${receiptEmail
          ? `<a class="btn btn--outline btn--sm" href="mailto:${encodeURIComponent(receiptEmail)}?subject=${mailSub}&body=${mailBody}">✉️ Enviar correo</a>`
          : `<button type="button" class="btn btn--outline btn--sm" disabled>Sin correo</button>`}
        <button type="button" class="btn btn--outline btn--sm" data-edit-local="${escHtml(enc.id)}">✎ Editar local</button>
      </div>

      ${isPaid
        ? `<div class="muted-text" style="font-size:0.78rem;"><strong>Sincronizado en PDF:</strong> ${escHtml(enc.pago_lj_fecha)} · ${escHtml(enc.pago_lj_metodo)} · Ref: ${escHtml(enc.pago_lj_ref)}</div>`
        : `
          <form class="diego-pay-close" data-pay-form="${escHtml(enc.id)}">
            <div class="form-grid">
              <input type="text" name="method" placeholder="Método (Pago Móvil)" value="Pago Móvil" required />
              <input type="text" name="reference" placeholder="Referencia #" required />
            </div>
            <button type="submit" class="btn btn--yellow btn--sm">Marcar pagado y sincronizar PDF</button>
          </form>
        `}
    `;

    card.querySelector('[data-copy-local]')?.addEventListener('click', async () => {
      const txt = `${venueName}\nBanco: ${bank}\nRIF/CI: ${rif}\nPago Móvil: ${pmPhone}\nCorreo comprobante: ${receiptEmail || '—'}\nMonto: ${fmtBs(payBs)} (${fmtUsd(payUsd)} USD · Tasa ${diegoBcvRate.toFixed(2)})`;
      try {
        await navigator.clipboard.writeText(txt);
        alert('Datos de pago del local copiados.');
      } catch {
        prompt('Copia estos datos:', txt);
      }
    });

    card.querySelectorAll('[data-edit-local]').forEach((editBtn) => {
      editBtn.addEventListener('click', () => {
        const form = document.getElementById('diego-local-form');
        if (!form) return;
        document.getElementById('dl-venue').value = venueName;
        document.getElementById('dl-sede').value = localProfile.sede || '';
        document.getElementById('dl-manager').value = localProfile.manager || enc.encargado || '';
        document.getElementById('dl-email').value = localProfile.embajador_email || enc.embajador_email || '';
        document.getElementById('dl-address').value = localProfile.address || enc.direccion || '';
        document.getElementById('dl-bank').value = localProfile.bank || '';
        document.getElementById('dl-rif').value = localProfile.rif || '';
        document.getElementById('dl-pm-phone').value = localProfile.pm_phone || '';
        document.getElementById('dl-wa-phone').value = localProfile.wa_phone || '';
        const rEmailInp = document.getElementById('dl-receipt-email');
        if (rEmailInp) rEmailInp.value = receiptEmail || '';
        form.classList.remove('hidden');
        form.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });
    });

    card.querySelector('[data-pay-form]')?.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const formEl = ev.currentTarget;
      const method = formEl.method.value.trim();
      const reference = formEl.reference.value.trim();
      const submitBtn = formEl.querySelector('button[type="submit"]');
      submitBtn.disabled = true;
      submitBtn.textContent = 'Sincronizando…';

      const payment = {
        status: 'synced',
        date: paySchedule.label,
        method,
        reference
      };

      const localEnc = getEncounter(enc.id);
      if (localEnc) {
        localEnc.localPayment = payment;
        saveState(state);
      }
      enc.pago_lj_estado = 'synced';
      enc.pago_lj_fecha = payment.date;
      enc.pago_lj_metodo = payment.method;
      enc.pago_lj_ref = payment.reference;

      if (isCloudEnabled() && coordPin) {
        try {
          const r = await apiPost({
            action: 'coord_update',
            pin: coordPin,
            encounterId: enc.id,
            encounterTitle: enc.titulo,
            embajadorEmail: enc.embajador_email || localProfile.embajador_email || '',
            venue: venueName,
            address: localProfile.address || enc.direccion || '',
            manager: localProfile.manager || enc.encargado || '',
            localPayment: payment
          });
          if (!r || !r.ok) {
            alert(r?.error || 'No se pudo sincronizar el pago en Google Sheets.');
            submitBtn.disabled = false;
            submitBtn.textContent = 'Marcar pagado y sincronizar PDF';
            return;
          }
        } catch {
          alert('Error de conexión al sincronizar pago.');
          submitBtn.disabled = false;
          submitBtn.textContent = 'Marcar pagado y sincronizar PDF';
          return;
        }
      }
      renderAll();
      renderDiegoDashboard();
      alert(`Pago de ${venueName} marcado y sincronizado en el PDF del encuentro.`);
    });

    listEl.appendChild(card);
  }
}

document.getElementById('diego-local-form')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!isCloudEnabled() || !coordPin) {
    alert('Conecta Google Apps Script primero.');
    return;
  }
  const localObj = {
    venue: document.getElementById('dl-venue').value.trim(),
    sede: document.getElementById('dl-sede').value.trim(),
    manager: document.getElementById('dl-manager').value.trim(),
    embajador_email: document.getElementById('dl-email').value.trim().toLowerCase(),
    address: document.getElementById('dl-address').value.trim(),
    bank: document.getElementById('dl-bank').value.trim(),
    rif: document.getElementById('dl-rif').value.trim(),
    pm_phone: document.getElementById('dl-pm-phone').value.trim(),
    wa_phone: document.getElementById('dl-wa-phone').value.trim(),
    email_comprobante: (document.getElementById('dl-receipt-email')?.value || '').trim().toLowerCase()
  };
  try {
    const r = await apiPost({ action: 'save_local_profile', pin: coordPin, local: localObj });
    if (r && r.ok) {
      document.getElementById('diego-local-form').reset();
      document.getElementById('diego-local-form').classList.add('hidden');
      await loadDiegoLocalesData();
      alert('Datos del local guardados en la hoja Locales.');
    } else {
      alert(r?.error || 'No se pudieron guardar los datos del local.');
    }
  } catch {
    alert('Error de conexión al guardar datos del local.');
  }
});

function renderDiegoAmbassadors() {
  const listEl = document.getElementById('diego-ambassadors-list');
  if (!listEl) return;

  const periodo = diegoAmbMonth || '2027-01';
  const paySchedule = getFirstOfNextMonthLabel(periodo);
  const cfg = diegoData.config || {};
  const singlePrice = Number(cfg.precio_un_encuentro || 15);
  const monthlyPrice = Number(cfg.precio_pase_mensual || 10);
  const singleLocal = Number(cfg.consumo_local_un_encuentro || 5);
  const monthlyLocalStd = Number(cfg.consumo_local_pase_mensual || 2);
  const monthlyLocalStef = Number(cfg.consumo_local_pase_mensual_stefany || 2.5);

  const scannedSet = new Set(
    diegoData.inscriptions
      .filter((i) => i.escaneado)
      .map((i) => `${normalizeEncounterId(i.encuentro_id)}|${String(i.codigo_qr || '').toUpperCase()}`)
  );

  // Build lookup of encounters in the selected month
  const encMap = new Map();
  for (const e of diegoData.encounters) {
    const nid = normalizeEncounterId(e.id) || normalizeEncounterId(e.fecha);
    if (!nid || normalizePeriod(nid) !== periodo) continue;
    encMap.set(nid, { ...e, id: nid, fecha: nid });
  }
  for (const v of diegoData.ventas) {
    const ids = Array.isArray(v.encuentro_ids) ? v.encuentro_ids : [v.encuentro_ids];
    ids.forEach((raw) => {
      const nid = normalizeEncounterId(raw);
      if (!nid || normalizePeriod(nid) !== periodo || encMap.has(nid)) return;
      encMap.set(nid, {
        id: nid,
        fecha: nid,
        embajador_email: String(diegoData.locales[0]?.embajador_email || diegoData.ambassadors[0]?.email || 'mentemilenial@gmail.com').toLowerCase(),
        local: diegoData.locales[0]?.venue || '',
        informe_local_entregado: false,
        reporte_coord_enviado: false
      });
    });
  }

  // Group stats per ambassador email
  const ambMap = new Map();
  for (const a of diegoData.ambassadors) {
    const em = String(a.email || '').trim().toLowerCase();
    if (!em) continue;
    ambMap.set(em, {
      amb: a,
      email: em,
      estUsd: 0,
      estCount: 0,
      scannedUsd: 0,
      scannedCount: 0,
      unlockedUsd: 0,
      encCount: 0
    });
  }

  for (const enc of encMap.values()) {
    let em = String(enc.embajador_email || '').trim().toLowerCase();
    if (!em) {
      const locMatch = diegoData.locales.find((l) =>
        String(l.venue || '').trim().toLowerCase() === String(enc.local || '').trim().toLowerCase()
      );
      em = String(locMatch?.embajador_email || diegoData.ambassadors[0]?.email || 'mentemilenial@gmail.com').trim().toLowerCase();
    }
    if (!ambMap.has(em)) {
      ambMap.set(em, {
        amb: {
          email: em,
          nombre: em.split('@')[0],
          region_id: 'fucsia',
          adjetivo_sede: '',
          local_nombre: enc.local || '',
          pm_banco: '', pm_cedula: '', pm_telefono: '', pm_titular: '',
          es_regional_40: false
        },
        email: em,
        estUsd: 0,
        estCount: 0,
        scannedUsd: 0,
        scannedCount: 0,
        unlockedUsd: 0,
        encCount: 0
      });
    }
    const bucket = ambMap.get(em);
    bucket.encCount += 1;
    const isRegional = Boolean(bucket.amb.es_regional_40);
    const rate = isRegional ? 0.40 : 0.35;
    const isStef = /stefany|mentemilenial|retocreativofest|retocreativoclub/.test(em)
      || /neo\s*caf/.test(String(enc.local || bucket.amb.local_nombre || '').toLowerCase());
    const unlocked = Boolean(enc.informe_local_entregado && enc.reporte_coord_enviado);

    const matchingSales = diegoData.ventas.filter((v) => {
      const ids = (Array.isArray(v.encuentro_ids) ? v.encuentro_ids : [v.encuentro_ids])
        .map((x) => normalizeEncounterId(x));
      return ids.includes(enc.id) || ids.includes(enc.fecha);
    });

    for (const s of matchingSales) {
      const isSingle = String(s.tipo_ticket || '').toLowerCase() === 'un_encuentro';
      const gross = isSingle ? singlePrice : monthlyPrice;
      const localDeduct = isSingle ? singleLocal : (isStef ? monthlyLocalStef : monthlyLocalStd);
      const commUnit = Math.max(0, gross - localDeduct) * rate;
      bucket.estUsd += commUnit;
      bucket.estCount += 1;

      const qrKey = `${enc.id}|${String(s.codigo_qr_asignado || '').toUpperCase()}`;
      if (scannedSet.has(qrKey)) {
        bucket.scannedUsd += commUnit;
        bucket.scannedCount += 1;
        if (unlocked) bucket.unlockedUsd += commUnit;
      }
    }
  }

  const rows = [...ambMap.values()].map((b) => {
    const payment = diegoData.ambassador_payments.find((p) =>
      normalizePeriod(p.periodo) === periodo && String(p.embajador_email || '').toLowerCase() === b.email
    ) || null;
    const isPaid = Boolean(payment && payment.estado === 'paid');
    const payUsd = b.scannedCount > 0 ? b.scannedUsd : b.estUsd;
    return { ...b, payment, isPaid, payUsd };
  }).sort((a, b) => b.payUsd - a.payUsd || a.email.localeCompare(b.email));

  const pendingRows = rows.filter((r) => !r.isPaid);
  const paidRows = rows.filter((r) => r.isPaid);
  const totalPendingUsd = pendingRows.reduce((sum, r) => sum + r.payUsd, 0);

  const heroLbl = document.getElementById('diego-hero-lbl');
  const nextLbl = document.getElementById('diego-kpi-next-lbl');
  const bsEl = document.getElementById('diego-total-bs');
  const usdEl = document.getElementById('diego-total-usd');
  const nextEl = document.getElementById('diego-kpi-next');
  const pendEl = document.getElementById('diego-kpi-pending');
  const paidEl = document.getElementById('diego-kpi-paid');

  if (heroLbl) heroLbl.textContent = `Total pendiente a embajadores (${formatMonthLabelES(periodo)})`;
  if (nextLbl) nextLbl.textContent = 'Fecha de pago';
  if (bsEl) bsEl.textContent = fmtBs(totalPendingUsd * diegoBcvRate);
  if (usdEl) usdEl.textContent = `${fmtUsd(totalPendingUsd)} USD · Se paga el 1° del mes siguiente`;
  if (nextEl) nextEl.textContent = paySchedule.short;
  if (pendEl) pendEl.textContent = String(pendingRows.length);
  if (paidEl) paidEl.textContent = String(paidRows.length);

  const visible = diegoAmbFilter === 'paid'
    ? paidRows
    : diegoAmbFilter === 'all'
      ? rows
      : pendingRows;

  listEl.innerHTML = '';
  if (!visible.length) {
    listEl.innerHTML = `<p class="muted-text">No hay embajadores en el filtro "${escHtml(diegoAmbFilter)}" para ${escHtml(formatMonthLabelES(periodo))}.</p>`;
    return;
  }

  for (const r of visible) {
    const a = r.amb;
    const payBs = r.payUsd * diegoBcvRate;
    const pctLbl = a.es_regional_40 ? '40% Regional' : '35% Embajador';
    const sedeLbl = `${String(a.region_id || 'fucsia').charAt(0).toUpperCase() + String(a.region_id || 'fucsia').slice(1)}${a.adjetivo_sede ? ' ' + a.adjetivo_sede : ''}`;
    const bank = a.pm_banco || 'Sin banco cargado';
    const cedula = a.pm_cedula || 'Sin cédula';
    const phone = a.pm_telefono || 'Sin teléfono';
    const holder = a.pm_titular || a.nombre || '—';
    const waPhone = normalizeWaPhone(a.pm_telefono);
    const waMsg = encodeURIComponent(
      `Hola ${a.nombre || holder}, te adjunto el comprobante de tu comisión de Reto Creativo Club (${formatMonthLabelES(periodo)}) por ${fmtBs(payBs)} (${fmtUsd(r.payUsd)} USD · Tasa BCV ${diegoBcvRate.toFixed(2)}). ¡Gracias por liderar tu sede!`
    );

    const card = document.createElement('div');
    card.className = `diego-local-card${r.isPaid ? ' paid' : ''}`;
    card.innerHTML = `
      <div class="diego-lc-head">
        <div>
          <div class="diego-lc-title">${escHtml(a.nombre || r.email)}</div>
          <div class="diego-lc-sub">${escHtml(sedeLbl)} · ${pctLbl} · ${escHtml(r.email)}</div>
        </div>
        <span class="status-pill ${r.isPaid ? 'status-pill--active' : 'status-pill--warn'}">
          ${r.isPaid ? 'Pagado ✓' : (r.scannedCount > 0 ? 'QR real' : 'Est. 1° mes')}
        </span>
      </div>

      <div class="diego-amount-strip">
        <div>
          <div class="diego-amt-bs">${fmtBs(payBs)}</div>
          <div class="diego-amt-usd">${fmtUsd(r.payUsd)} USD · Tasa ${diegoBcvRate.toFixed(2)}</div>
        </div>
        <div class="diego-amt-date">
          <small>${r.isPaid ? 'Pagado el' : 'Pagar el 1°'}</small>
          <b>${escHtml(r.isPaid ? (r.payment.fecha_pago || paySchedule.label) : paySchedule.label)}</b>
        </div>
      </div>

      <div class="diego-dual-amounts">
        <div class="diego-dual-box">
          <span>Comisión real QR (${r.scannedCount} asist.)</span>
          <strong>${fmtUsd(r.scannedUsd)} · ${fmtBs(r.scannedUsd * diegoBcvRate)}</strong>
        </div>
        <div class="diego-dual-box">
          <span>Estimación confirmada (${r.estCount} conf.)</span>
          <strong>${fmtUsd(r.estUsd)} · ${fmtBs(r.estUsd * diegoBcvRate)}</strong>
        </div>
      </div>

      <div class="diego-bank-box">
        <h4>Pago Móvil del embajador</h4>
        <div class="diego-kv"><span>Titular</span><b class="text">${escHtml(holder)}</b></div>
        <div class="diego-kv"><span>Banco</span><b class="text">${escHtml(bank)}</b></div>
        <div class="diego-kv"><span>Cédula</span><b>${escHtml(cedula)}</b></div>
        <div class="diego-kv"><span>Teléfono</span><b>${escHtml(phone)}</b></div>
      </div>

      <div class="diego-actions">
        <button type="button" class="btn btn--outline btn--sm" data-copy-amb="${escHtml(r.email)}">📋 Copiar datos</button>
        ${waPhone
          ? `<a class="btn btn--sm diego-btn-wa" target="_blank" rel="noopener" href="https://wa.me/${waPhone}?text=${waMsg}">💬 Comprobante</a>`
          : `<button type="button" class="btn btn--outline btn--sm" disabled>Sin WhatsApp</button>`}
      </div>

      ${r.isPaid
        ? `<div class="muted-text" style="font-size:0.78rem;"><strong>Pagado:</strong> ${escHtml(r.payment.fecha_pago)} · ${escHtml(r.payment.metodo)} · Ref: ${escHtml(r.payment.referencia)} (${fmtBs(r.payment.monto_bs || payBs)})</div>`
        : `
          <form class="diego-pay-close" data-amb-pay-form="${escHtml(r.email)}">
            <div class="form-grid">
              <input type="text" name="method" placeholder="Método (Pago Móvil)" value="Pago Móvil" required />
              <input type="text" name="reference" placeholder="Referencia #" required />
            </div>
            <button type="submit" class="btn btn--yellow btn--sm">Marcar pagado (${escHtml(paySchedule.short)})</button>
          </form>
        `}
    `;

    card.querySelector('[data-copy-amb]')?.addEventListener('click', async () => {
      const txt = `${a.nombre || holder} (${pctLbl})\nBanco: ${bank}\nCédula: ${cedula}\nTeléfono: ${phone}\nMonto: ${fmtBs(payBs)} (${fmtUsd(r.payUsd)} USD · Tasa ${diegoBcvRate.toFixed(2)})`;
      try {
        await navigator.clipboard.writeText(txt);
        alert('Datos de Pago Móvil del embajador copiados.');
      } catch {
        prompt('Copia estos datos:', txt);
      }
    });

    card.querySelector('[data-amb-pay-form]')?.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const formEl = ev.currentTarget;
      const method = formEl.method.value.trim();
      const reference = formEl.reference.value.trim();
      const submitBtn = formEl.querySelector('button[type="submit"]');
      submitBtn.disabled = true;
      submitBtn.textContent = 'Guardando…';

      const paymentObj = {
        periodo,
        embajador_email: r.email,
        embajador_nombre: a.nombre || holder,
        monto_usd: Number(r.payUsd.toFixed(2)),
        tasa_bcv: Number(diegoBcvRate.toFixed(4)),
        monto_bs: Number(payBs.toFixed(2)),
        fecha_pago: paySchedule.label,
        metodo: method,
        referencia: reference,
        estado: 'paid'
      };

      if (isCloudEnabled() && coordPin) {
        try {
          const resp = await apiPost({ action: 'save_ambassador_payment', pin: coordPin, payment: paymentObj });
          if (!resp || !resp.ok) {
            alert(resp?.error || 'No se pudo registrar el pago en Sheets.');
            submitBtn.disabled = false;
            submitBtn.textContent = `Marcar pagado (${paySchedule.short})`;
            return;
          }
        } catch {
          alert('Error de conexión al guardar pago.');
          submitBtn.disabled = false;
          submitBtn.textContent = `Marcar pagado (${paySchedule.short})`;
          return;
        }
      }

      const idx = diegoData.ambassador_payments.findIndex((p) =>
        normalizePeriod(p.periodo) === periodo && String(p.embajador_email || '').toLowerCase() === r.email
      );
      if (idx >= 0) diegoData.ambassador_payments[idx] = paymentObj;
      else diegoData.ambassador_payments.push(paymentObj);
      renderDiegoAmbassadors();
      alert(`Pago de ${a.nombre || r.email} registrado en Pagos_Embajadores.`);
    });

    listEl.appendChild(card);
  }
}

function renderDiegoNomina() {
  const listEl = document.getElementById('diego-nomina-list');
  if (!listEl) return;

  const periodo = diegoNomMonth || '2027-01';
  const paySchedule = getFirstOfNextMonthLabel(periodo);
  const members = (diegoData.nomina || []).map((m) => {
    const payment = diegoData.nomina_payments.find((p) =>
      normalizePeriod(p.periodo) === periodo && String(p.persona_id || '').trim() === String(m.id || '').trim()
    ) || null;
    const isPaid = Boolean(payment && payment.estado === 'paid');
    return { m, payment, isPaid };
  });

  const activeMembers = members.filter((x) => x.m.activo);
  const pendingActive = activeMembers.filter((x) => !x.isPaid);
  const paidActive = activeMembers.filter((x) => x.isPaid);
  const totalPendingUsd = pendingActive.reduce((sum, x) => sum + Number(x.m.monto_usd || 0), 0);

  const heroLbl = document.getElementById('diego-hero-lbl');
  const nextLbl = document.getElementById('diego-kpi-next-lbl');
  const bsEl = document.getElementById('diego-total-bs');
  const usdEl = document.getElementById('diego-total-usd');
  const nextEl = document.getElementById('diego-kpi-next');
  const pendEl = document.getElementById('diego-kpi-pending');
  const paidEl = document.getElementById('diego-kpi-paid');

  if (heroLbl) heroLbl.textContent = `Total nómina pendiente (${formatMonthLabelES(periodo)})`;
  if (nextLbl) nextLbl.textContent = 'Fecha de pago';
  if (bsEl) bsEl.textContent = fmtBs(totalPendingUsd * diegoBcvRate);
  if (usdEl) usdEl.textContent = `${fmtUsd(totalPendingUsd)} USD · ${activeMembers.length} activos en nómina`;
  if (nextEl) nextEl.textContent = `Día 1`;
  if (pendEl) pendEl.textContent = String(pendingActive.length);
  if (paidEl) paidEl.textContent = String(paidActive.length);

  const visible = diegoNomFilter === 'paid'
    ? members.filter((x) => x.isPaid)
    : diegoNomFilter === 'all'
      ? members
      : pendingActive;

  listEl.innerHTML = '';
  if (!visible.length) {
    listEl.innerHTML = `<p class="muted-text">No hay integrantes en el filtro "${escHtml(diegoNomFilter)}" para ${escHtml(formatMonthLabelES(periodo))}.</p>`;
    return;
  }

  for (const { m, payment, isPaid } of visible) {
    const usd = Number(m.monto_usd || 0);
    const bs = usd * diegoBcvRate;
    const bank = m.banco || 'Sin banco cargado';
    const cedula = m.cedula || 'Sin cédula/RIF';
    const phone = m.telefono || 'Sin teléfono';
    const waPhone = normalizeWaPhone(m.wa_phone || m.telefono);
    const waMsg = encodeURIComponent(
      `Hola ${m.nombre}, te adjunto el comprobante de pago de nómina de Reto Creativo Club (${formatMonthLabelES(periodo)} · ${m.cargo}) por ${fmtBs(bs)} (${fmtUsd(usd)} USD · Tasa BCV ${diegoBcvRate.toFixed(2)}).`
    );

    const card = document.createElement('div');
    card.className = `diego-local-card${isPaid ? ' paid' : ''}${!m.activo ? ' paused' : ''}`;
    card.innerHTML = `
      <div class="diego-lc-head">
        <div>
          <div class="diego-lc-title">${escHtml(m.nombre)}</div>
          <div class="diego-lc-sub">${escHtml(m.cargo)} · ${escHtml(m.frecuencia || 'Mensual')}</div>
        </div>
        <span class="status-pill ${isPaid ? 'status-pill--active' : (m.activo ? 'status-pill--warn' : '')}">
          ${isPaid ? 'Pagado ✓' : (m.activo ? 'Pendiente' : 'Pausado')}
        </span>
      </div>

      <div class="diego-amount-strip">
        <div>
          <div class="diego-amt-bs">${fmtBs(bs)}</div>
          <div class="diego-amt-usd">${fmtUsd(usd)} USD · Tasa ${diegoBcvRate.toFixed(2)}</div>
        </div>
        <div class="diego-amt-date">
          <small>${isPaid ? 'Pagado el' : 'Pago regular'}</small>
          <b>${escHtml(isPaid ? (payment.fecha_pago || `Día ${m.dia_pago || 1}`) : `Día ${m.dia_pago || 1} del mes`)}</b>
        </div>
      </div>

      <div class="diego-bank-box">
        <h4>Datos Pago Móvil</h4>
        <div class="diego-kv"><span>Banco</span><b class="text">${escHtml(bank)}</b></div>
        <div class="diego-kv"><span>Cédula / RIF</span><b>${escHtml(cedula)}</b></div>
        <div class="diego-kv"><span>Teléfono</span><b>${escHtml(phone)}</b></div>
      </div>

      <div class="diego-actions">
        <button type="button" class="btn btn--outline btn--sm" data-copy-nom="${escHtml(m.id)}">📋 Copiar datos</button>
        ${waPhone
          ? `<a class="btn btn--sm diego-btn-wa" target="_blank" rel="noopener" href="https://wa.me/${waPhone}?text=${waMsg}">💬 Comprobante</a>`
          : `<button type="button" class="btn btn--outline btn--sm" data-edit-nom="${escHtml(m.id)}">✎ Editar datos</button>`}
      </div>
      ${waPhone ? `<button type="button" class="btn btn--outline btn--sm" data-edit-nom="${escHtml(m.id)}">✎ Editar monto / datos</button>` : ''}

      ${isPaid
        ? `<div class="muted-text" style="font-size:0.78rem;"><strong>Pagado:</strong> ${escHtml(payment.fecha_pago)} · ${escHtml(payment.metodo)} · Ref: ${escHtml(payment.referencia)} (${fmtBs(payment.monto_bs || bs)})</div>`
        : (m.activo ? `
          <form class="diego-pay-close" data-nom-pay-form="${escHtml(m.id)}">
            <div class="form-grid">
              <input type="text" name="method" placeholder="Método (Pago Móvil)" value="Pago Móvil" required />
              <input type="text" name="reference" placeholder="Referencia #" required />
            </div>
            <button type="submit" class="btn btn--yellow btn--sm">Marcar nómina pagada</button>
          </form>
        ` : '')}
    `;

    card.querySelector('[data-copy-nom]')?.addEventListener('click', async () => {
      const txt = `${m.nombre} — ${m.cargo}\nBanco: ${bank}\nCédula/RIF: ${cedula}\nTeléfono: ${phone}\nMonto: ${fmtBs(bs)} (${fmtUsd(usd)} USD · Tasa ${diegoBcvRate.toFixed(2)})`;
      try {
        await navigator.clipboard.writeText(txt);
        alert('Datos de nómina copiados.');
      } catch {
        prompt('Copia estos datos:', txt);
      }
    });

    card.querySelector('[data-edit-nom]')?.addEventListener('click', () => {
      const form = document.getElementById('diego-nomina-form');
      if (!form) return;
      document.getElementById('dn-id').value = m.id || '';
      document.getElementById('dn-nombre').value = m.nombre || '';
      document.getElementById('dn-cargo').value = m.cargo || '';
      document.getElementById('dn-monto').value = String(m.monto_usd ?? '');
      document.getElementById('dn-dia').value = m.dia_pago || '1';
      document.getElementById('dn-banco').value = m.banco || '';
      document.getElementById('dn-cedula').value = m.cedula || '';
      document.getElementById('dn-telefono').value = m.telefono || '';
      document.getElementById('dn-wa').value = m.wa_phone || '';
      document.getElementById('dn-activo').checked = Boolean(m.activo);
      form.classList.remove('hidden');
      form.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });

    card.querySelector('[data-nom-pay-form]')?.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const formEl = ev.currentTarget;
      const method = formEl.method.value.trim();
      const reference = formEl.reference.value.trim();
      const submitBtn = formEl.querySelector('button[type="submit"]');
      submitBtn.disabled = true;
      submitBtn.textContent = 'Guardando…';

      const today = new Date();
      const todayStr = `${String(today.getDate()).padStart(2, '0')}/${String(today.getMonth() + 1).padStart(2, '0')}/${today.getFullYear()}`;
      const paymentObj = {
        periodo,
        persona_id: m.id,
        nombre: m.nombre,
        cargo: m.cargo,
        monto_usd: Number(usd.toFixed(2)),
        tasa_bcv: Number(diegoBcvRate.toFixed(4)),
        monto_bs: Number(bs.toFixed(2)),
        fecha_pago: todayStr,
        metodo: method,
        referencia: reference,
        estado: 'paid'
      };

      if (isCloudEnabled() && coordPin) {
        try {
          const resp = await apiPost({ action: 'save_nomina_payment', pin: coordPin, payment: paymentObj });
          if (!resp || !resp.ok) {
            alert(resp?.error || 'No se pudo registrar el pago de nómina.');
            submitBtn.disabled = false;
            submitBtn.textContent = 'Marcar nómina pagada';
            return;
          }
        } catch {
          alert('Error de conexión al registrar nómina.');
          submitBtn.disabled = false;
          submitBtn.textContent = 'Marcar nómina pagada';
          return;
        }
      }

      const idx = diegoData.nomina_payments.findIndex((p) =>
        normalizePeriod(p.periodo) === periodo && String(p.persona_id || '').trim() === String(m.id || '').trim()
      );
      if (idx >= 0) diegoData.nomina_payments[idx] = paymentObj;
      else diegoData.nomina_payments.push(paymentObj);
      renderDiegoNomina();
      alert(`Pago de nómina de ${m.nombre} registrado en Pagos_Nomina.`);
    });

    listEl.appendChild(card);
  }
}

document.getElementById('diego-nomina-form')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!isCloudEnabled() || !coordPin) {
    alert('Conecta Google Apps Script primero.');
    return;
  }
  const member = {
    id: document.getElementById('dn-id').value.trim(),
    nombre: document.getElementById('dn-nombre').value.trim(),
    cargo: document.getElementById('dn-cargo').value.trim(),
    monto_usd: Number(document.getElementById('dn-monto').value || 0),
    frecuencia: 'Mensual',
    dia_pago: document.getElementById('dn-dia').value.trim() || '1',
    banco: document.getElementById('dn-banco').value.trim(),
    cedula: document.getElementById('dn-cedula').value.trim(),
    telefono: document.getElementById('dn-telefono').value.trim(),
    wa_phone: document.getElementById('dn-wa').value.trim(),
    activo: document.getElementById('dn-activo').checked
  };
  try {
    const r = await apiPost({ action: 'save_nomina_member', pin: coordPin, member });
    if (r && r.ok) {
      document.getElementById('diego-nomina-form').reset();
      document.getElementById('dn-id').value = '';
      document.getElementById('diego-nomina-form').classList.add('hidden');
      await loadDiegoLocalesData();
      alert('Integrante guardado en la hoja Nomina.');
    } else {
      alert(r?.error || 'No se pudo guardar el integrante.');
    }
  } catch {
    alert('Error de conexión al guardar integrante.');
  }
});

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
      clave: auth?.clave || '',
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