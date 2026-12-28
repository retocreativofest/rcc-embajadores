/**
 * Reto Creativo Club — Backend en Google Apps Script (Sheets + Drive)
 * 1. Crea una Hoja de Cálculo en Google Sheets.
 * 2. Abre Extensiones > Apps Script y pega este código en Code.gs.
 * 3. Ejecuta la función setup() una vez para crear todas las pestañas y la carpeta de Drive.
 * 4. Implementar > Nueva implementación > Aplicación web:
 *    - Ejecutar como: Yo
 *    - Quién tiene acceso: Cualquier usuario
 * 5. Copia la URL (/exec) y pégala en la web (/club/) y en la app (Coord. > Conexión Apps Script).
 */

const DRIVE_FOLDER_NAME = 'RCC_Embajadores_Archivos';
const DEFAULT_COORD_PIN = '2026';
const CUPO_MAX_POR_ENCUENTRO = 12;
const CUPO_MIN_POR_ENCUENTRO = 8;

function setup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  ensureSheet(ss, 'Configuracion', ['clave', 'valor'], [
    ['precio_un_encuentro', 15],
    ['precio_pase_mensual', 10],
    ['consumo_local_real', 2],
    ['consumo_local_un_encuentro', 5],
    ['consumo_local_pase_mensual', 2],
    ['consumo_local_pase_mensual_stefany', 2.5],
    ['pin_coordinacion', DEFAULT_COORD_PIN],
    ['clave_embajadores', ''],
    ['correo_notificacion', ''],
    ['guia_ene_s1', ''],
    ['guia_ene_s2', ''],
    ['guia_ene_s3', '']
  ]);
  ensureSheet(ss, 'Embajadores', [
    'id', 'email', 'nombre', 'region_id', 'ciudad', 'zona', 'adjetivo_sede',
    'local_nombre', 'local_direccion', 'hora_inicio', 'hora_fin',
    'pm_banco', 'pm_cedula', 'pm_telefono', 'pm_titular',
    'rif_nombre', 'rif_url', 'es_regional_40', 'actualizado_en', 'clave_acceso'
  ]);
  ensureSheet(ss, 'Encuentros', [
    'id', 'embajador_email', 'titulo', 'mes_key', 'sesion_idx', 'fecha',
    'hora_inicio', 'hora_fin', 'local', 'direccion', 'encargado',
    'observaciones', 'conformidad', 'practicas_listas',
    'informe_local_entregado', 'reporte_coord_enviado', 'reporte_coord_en',
    'foto_reporte_url', 'pago_lj_estado', 'pago_lj_fecha', 'pago_lj_metodo', 'pago_lj_ref'
  ]);
  ensureSheet(ss, 'Inscripciones', [
    'id', 'encuentro_id', 'embajador_email', 'nombre', 'contacto',
    'tipo_ticket', 'codigo_qr', 'confirmado_en', 'escaneado', 'escaneado_en'
  ]);
  setupVentas(ss);
  setupLocales(ss);
  setupNomina(ss);
  setupPagosEmbajadores(ss);
  setupPagosNomina(ss);
  setupReportesEmbajadores(ss);
  getOrCreateDriveFolder();
  return { ok: true, message: 'Hojas (incluyendo Ventas, Locales, Nomina, Pagos y Reportes) y carpeta de Drive listas.' };
}

function setupReportesEmbajadores(ssOpt) {
  const ss = ssOpt || SpreadsheetApp.getActiveSpreadsheet();
  ensureSheet(ss, 'Reportes_Embajadores', [
    'reporte_id', 'fecha_registro', 'prioridad', 'sede_embajador', 'fecha_encuentro',
    'codigo_reserva', 'verificado_como_participante', 'motivo', 'detalle',
    'es_menor_involucrado', 'confidencial_frente_embajador', 'nombre_reportante',
    'contacto_reportante', 'evidencia_url', 'estado'
  ]);
  return { ok: true, message: 'Pestaña Reportes_Embajadores lista.' };
}

function safeCell_(v) {
  const s = String(v === undefined || v === null ? '' : v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim();
  return /^[=+\-@\t\r]/.test(s) ? "'" + s : s;
}

function decodeValidUpload_(base64DataUrl, maxBytes) {
  if (!base64DataUrl || typeof base64DataUrl !== 'string') return null;
  const m = base64DataUrl.match(/^data:(image\/(?:jpeg|jpg|png|webp)|application\/pdf);base64,(.+)$/i);
  if (!m) return null;
  let mime = m[1].toLowerCase();
  if (mime === 'image/jpg') mime = 'image/jpeg';
  let bytes;
  try { bytes = Utilities.base64Decode(m[2]); } catch (e) { return null; }
  const limit = maxBytes || 5 * 1024 * 1024;
  if (!bytes || bytes.length < 16 || bytes.length > limit) return null;
  const b0 = bytes[0] & 255, b1 = bytes[1] & 255, b2 = bytes[2] & 255, b3 = bytes[3] & 255;
  let ok = false, ext = '';
  if (mime === 'image/jpeg') { ok = (b0 === 0xFF && b1 === 0xD8 && b2 === 0xFF); ext = '.jpg'; }
  else if (mime === 'image/png') { ok = (b0 === 0x89 && b1 === 0x50 && b2 === 0x4E && b3 === 0x47); ext = '.png'; }
  else if (mime === 'image/webp') { ok = (bytes.length >= 12 && b0 === 0x52 && b1 === 0x49 && b2 === 0x46 && b3 === 0x46 && (bytes[8] & 255) === 0x57 && (bytes[9] & 255) === 0x45 && (bytes[10] & 255) === 0x42 && (bytes[11] & 255) === 0x50); ext = '.webp'; }
  else if (mime === 'application/pdf') { ok = (b0 === 0x25 && b1 === 0x50 && b2 === 0x44 && b3 === 0x46); ext = '.pdf'; }
  return ok ? { bytes, mime, ext } : null;
}

function saveEvidenciaReporteToDrive_(base64DataUrl, filename) {
  const valid = decodeValidUpload_(base64DataUrl, 5 * 1024 * 1024);
  if (!valid || valid.bytes.length < 200) return '';
  const cleanName = String(filename || 'evidencia').replace(/[^\w.-]+/g, '_').slice(0, 80);
  const finalName = cleanName.toLowerCase().endsWith(valid.ext) ? cleanName : (cleanName + valid.ext);
  const parent = getOrCreateDriveFolder();
  const subIt = parent.getFoldersByName('Reportes_Embajadores_Privado');
  const folder = subIt.hasNext() ? subIt.next() : parent.createFolder('Reportes_Embajadores_Privado');
  const file = folder.createFile(Utilities.newBlob(valid.bytes, valid.mime, finalName));
  try { file.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.VIEW); } catch (e) {}
  return file.getUrl();
}

function ensureLocalesEmailCol_(sheet) {
  if (sheet && sheet.getLastRow() >= 1 && sheet.getLastColumn() < 12) {
    sheet.getRange(1, 12).setValue('email_comprobante');
  }
}

function setupLocales(ssOpt) {
  const ss = ssOpt || SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ensureSheet(ss, 'Locales', [
    'id', 'venue', 'sede', 'embajador_email', 'manager', 'address',
    'bank', 'rif', 'pm_phone', 'wa_phone', 'actualizado_en', 'email_comprobante'
  ], [
    [
      'neo-cafe', 'Neo Café', 'Fucsia Creativa', 'mentemilenial@gmail.com',
      'Neo Café', 'C.C. San Ignacio, Chacao, Caracas',
      '', '', '', '', new Date().toISOString(), ''
    ]
  ]);
  ensureLocalesEmailCol_(sheet);
  return { ok: true, message: 'Pestaña Locales lista.' };
}

function setupNomina(ssOpt) {
  const ss = ssOpt || SpreadsheetApp.getActiveSpreadsheet();
  const nowIso = new Date().toISOString();
  ensureSheet(ss, 'Nomina', [
    'id', 'nombre', 'cargo', 'monto_usd', 'frecuencia', 'dia_pago',
    'banco', 'cedula', 'telefono', 'wa_phone', 'activo', 'actualizado_en'
  ], [
    ['stefany-gonzalez', 'Stefany González', 'Directora Ejecutiva', 950, 'Mensual', '1', '', '', '', '', true, nowIso],
    ['diego-dionisio', 'Diego Dionisio', 'Administrador y Tesorería', 200, 'Mensual', '1', '', '', '', '', true, nowIso],
    ['yicel-contreras', 'Yicel Contreras', 'Reclutadora y Onboarding', 200, 'Mensual', '1', '', '', '', '', true, nowIso],
    ['ailed-pereira', 'Ailed Pereira', 'Creadora de Contenido', 100, 'Mensual', '1', '', '', '', '', true, nowIso],
    ['elizabet-contadora', 'Elizabet', 'Contadora', 80, 'Mensual', '1', '', '', '', '', true, nowIso]
  ]);
  return { ok: true, message: 'Pestaña Nomina lista.' };
}

function setupPagosEmbajadores(ssOpt) {
  const ss = ssOpt || SpreadsheetApp.getActiveSpreadsheet();
  ensureSheet(ss, 'Pagos_Embajadores', [
    'id', 'periodo', 'embajador_email', 'embajador_nombre', 'monto_usd',
    'tasa_bcv', 'monto_bs', 'fecha_pago', 'metodo', 'referencia', 'estado', 'actualizado_en'
  ]);
  return { ok: true, message: 'Pestaña Pagos_Embajadores lista.' };
}

function setupPagosNomina(ssOpt) {
  const ss = ssOpt || SpreadsheetApp.getActiveSpreadsheet();
  ensureSheet(ss, 'Pagos_Nomina', [
    'id', 'periodo', 'persona_id', 'nombre', 'cargo', 'monto_usd',
    'tasa_bcv', 'monto_bs', 'fecha_pago', 'metodo', 'referencia', 'estado', 'actualizado_en'
  ]);
  return { ok: true, message: 'Pestaña Pagos_Nomina lista.' };
}

function normPeriodo_(raw) {
  const d = normalizeEncIds_(raw)[0] || String(raw || '').trim();
  const m = d.match(/^(\d{4}-\d{2})/);
  return m ? m[1] : String(raw || '').trim();
}

function setupVentas(ssOpt) {
  const ss = ssOpt || SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ensureSheet(ss, 'Ventas', [
    'venta_id', 'fecha_registro', 'reservado_hasta', 'estado_pago', 'tipo_ticket', 'encuentro_ids',
    'nombre', 'correo', 'whatsapp', 'edad_rango', 'tecnica', 'nivel_experiencia',
    'monto_usd', 'tasa_bcv', 'monto_bs', 'metodo_pago', 'referencia_4',
    'consumo_local_real_usd', 'codigo_qr_asignado', 'notas', 'fecha_pago',
    'telegram_user_id', 'telegram_vence', 'telegram_estado', 'comprobante_url'
  ]);
  ensureVentasCols_(sheet);
  return { ok: true, message: 'Pestaña Ventas lista.' };
}

function ensureVentasCols_(sheet) {
  if (!sheet || sheet.getLastRow() < 1) return;
  const cols = sheet.getLastColumn();
  if (cols < 21) sheet.getRange(1, 21).setValue('fecha_pago');
  if (cols < 24) sheet.getRange(1, 22, 1, 3).setValues([['telegram_user_id', 'telegram_vence', 'telegram_estado']]);
  if (cols < 25) sheet.getRange(1, 25).setValue('comprobante_url');
}

function saveComprobanteToDrive_(base64DataUrl, filename) {
  const valid = decodeValidUpload_(base64DataUrl, 5 * 1024 * 1024);
  if (!valid || valid.bytes.length < 200) return '';
  const cleanName = String(filename || 'comprobante').replace(/[^\w.-]+/g, '_').slice(0, 80);
  const finalName = cleanName.toLowerCase().endsWith(valid.ext) ? cleanName : (cleanName + valid.ext);
  const parent = getOrCreateDriveFolder();
  const subIt = parent.getFoldersByName('Comprobantes_Pago');
  const folder = subIt.hasNext() ? subIt.next() : parent.createFolder('Comprobantes_Pago');
  const file = folder.createFile(Utilities.newBlob(valid.bytes, valid.mime, finalName));
  try { file.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.VIEW); } catch (e) {}
  return file.getUrl();
}

function generateUniqueClubCode_(ventasSheet) {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const existing = {};
  if (ventasSheet && ventasSheet.getLastRow() >= 2) {
    const colVals = ventasSheet.getRange(2, 19, ventasSheet.getLastRow() - 1, 1).getValues();
    colVals.forEach((row) => {
      const c = String(row[0] || '').trim().toUpperCase();
      if (c) existing[c] = true;
    });
  }
  for (let tries = 0; tries < 15; tries++) {
    let suffix = '';
    for (let i = 0; i < 5; i++) {
      suffix += alphabet.charAt(Math.floor(Math.random() * alphabet.length));
    }
    const candidate = 'RCC-' + suffix;
    if (!existing[candidate]) return candidate;
  }
  return 'RCC-' + Date.now().toString(36).slice(-5).toUpperCase();
}

function escClubHtml_(s) {
  return String(s || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function enviarCorreoCodigoClub_(destino, nombre, reservas, esRecuperacion) {
  if (!destino || !reservas || !reservas.length) return false;
  if (MailApp.getRemainingDailyQuota() <= 5) return false;
  const primero = String(nombre || '').trim().split(/\s+/)[0] || '';
  const principal = reservas[0];
  const asunto = esRecuperacion
    ? '[Reto Creativo Club] Aquí tienes tu código de reserva'
    : ('[Reto Creativo Club] Tu código de reserva · ' + principal.code);
  const cardsHtml = reservas.map((r) => {
    const ticketLbl = r.tipo_ticket === 'pase_mensual' ? 'Pase mensual ($30 USD)' : 'Una sesión ($15 USD)';
    const est = String(r.estado_pago || 'pendiente').toLowerCase();
    const estBadge = est === 'verificado'
      ? '<span style="display:inline-block;background:#84D7DF;color:#0B0B0F;border:2px solid #0B0B0F;border-radius:999px;padding:3px 10px;font-size:12px;font-weight:700;">Pago verificado</span>'
      : (est === 'pendiente'
        ? '<span style="display:inline-block;background:#FFD60A;color:#0B0B0F;border:2px solid #0B0B0F;border-radius:999px;padding:3px 10px;font-size:12px;font-weight:700;">En verificación (hasta 24 h)</span>'
        : '<span style="display:inline-block;background:#E9DDF5;color:#0B0B0F;border:2px solid #0B0B0F;border-radius:999px;padding:3px 10px;font-size:12px;font-weight:700;">' + escClubHtml_(r.estado_pago || est) + '</span>');
    return '<div style="background:#FFFFFF;border:3px solid #0B0B0F;border-radius:14px;padding:16px;margin:14px 0;text-align:center;">' +
      '<div style="font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#6B3FA0;margin-bottom:6px;">Código de reserva</div>' +
      '<div style="display:inline-block;background:#FFF3C4;border:2.5px solid #0B0B0F;border-radius:10px;padding:10px 20px;font-family:monospace;font-size:26px;font-weight:800;letter-spacing:.06em;color:#0B0B0F;">' + escClubHtml_(r.code) + '</div>' +
      '<div style="margin-top:10px;">' + estBadge + '</div>' +
      '<p style="margin:10px 0 0;font-size:13.5px;color:#3A3446;line-height:1.45;"><b>' + escClubHtml_(ticketLbl) + '</b><br>' +
      (r.encuentro_ids ? 'Fechas: ' + escClubHtml_(r.encuentro_ids) + '<br>' : '') +
      (r.metodo_pago ? 'Método: ' + escClubHtml_(r.metodo_pago) : '') + '</p>' +
      '</div>';
  }).join('');
  const intro = esRecuperacion
    ? 'Aquí tienes ' + (reservas.length > 1 ? 'tus códigos de reserva registrados' : 'tu código de reserva registrado') + ' con este correo:'
    : 'Recibimos tu inscripción y tu comprobante de pago. Tu puesto queda <b>apartado hasta por 24 horas</b> mientras verificamos el pago.';
  const htmlBody =
    '<div style="background:#FBF9FF;padding:24px 12px;font-family:Arial,sans-serif;color:#0B0B0F;">' +
      '<div style="max-width:520px;margin:0 auto;background:#FFFFFF;border:3px solid #0B0B0F;border-radius:18px;padding:24px 20px;text-align:center;">' +
        '<div style="display:inline-block;background:#FFD60A;border:2px solid #0B0B0F;border-radius:999px;padding:4px 14px;font-size:12px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:#0B0B0F;">Reto Creativo Club</div>' +
        '<h1 style="font-size:22px;margin:14px 0 8px;color:#6B3FA0;">Hola' + (primero ? ', ' + escClubHtml_(primero) : '') + '</h1>' +
        '<p style="font-size:14.5px;line-height:1.5;margin:0 0 12px;color:#0B0B0F;">' + intro + '</p>' +
        cardsHtml +
        '<p style="font-size:13px;line-height:1.5;color:#3A3446;margin:12px 0 18px;"><b>Guarda este correo:</b> necesitarás este código junto con tu correo electrónico para revisar tu cupo y descargar tu tarjeta QR.</p>' +
        '<a href="https://retocreativofest.com/club/#mi-cupo" style="display:inline-block;background:#FFD60A;color:#0B0B0F;text-decoration:none;font-weight:800;font-size:14.5px;padding:12px 22px;border:2.5px solid #0B0B0F;border-radius:10px;">Revisar mi cupo →</a>' +
        '<p style="font-size:12px;color:#6B6578;margin:18px 0 0;">Reto Creativo Club · @retocreativofest</p>' +
      '</div>' +
    '</div>';
  MailApp.sendEmail({
    to: destino,
    name: 'Reto Creativo Club',
    replyTo: 'retocreativofest@gmail.com',
    subject: asunto,
    htmlBody: htmlBody
  });
  return true;
}

function ensureSheet(ss, name, headers, defaultRows) {
  let sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
    sheet.appendRow(headers);
    if (defaultRows && defaultRows.length) {
      defaultRows.forEach((r) => sheet.appendRow(r));
    }
  }
  return sheet;
}

function getOrCreateDriveFolder() {
  const folders = DriveApp.getFoldersByName(DRIVE_FOLDER_NAME);
  if (folders.hasNext()) return folders.next();
  return DriveApp.createFolder(DRIVE_FOLDER_NAME);
}

function saveBase64ToDrive(base64DataUrl, filename) {
  const valid = decodeValidUpload_(base64DataUrl, 5 * 1024 * 1024);
  if (!valid) return '';
  const cleanName = String(filename || ('archivo_' + Date.now())).replace(/[^\w.-]+/g, '_').slice(0, 80);
  const finalName = cleanName.toLowerCase().endsWith(valid.ext) ? cleanName : (cleanName + valid.ext);
  const blob = Utilities.newBlob(valid.bytes, valid.mime, finalName);
  const folder = getOrCreateDriveFolder();
  const file = folder.createFile(blob);
  try { file.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.VIEW); } catch (e) {}
  return file.getUrl();
}

function jsonOut(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function sheetToObjects(sheet) {
  if (!sheet) return [];
  const values = sheet.getDataRange().getValues();
  if (values.length < 2) return [];
  const headers = values[0];
  return values.slice(1).map((row, idx) => {
    const obj = { _row: idx + 2 };
    headers.forEach((h, i) => { obj[h] = row[i]; });
    return obj;
  });
}

function getConfigMap(ss) {
  const rows = sheetToObjects(ss.getSheetByName('Configuracion'));
  const map = {};
  rows.forEach((r) => { map[r.clave] = r.valor; });
  return map;
}

function isStefanyClub_(email, sede) {
  const em = String(email || '').trim().toLowerCase();
  const sd = String(sede || '').trim().toLowerCase();
  if (!em && !sd) return true; // Sede fundadora actual en /club/
  return /stefany|mentemilenial|retocreativofest|retocreativoclub/.test(em)
    || /fucsia\s*creativa|neo\s*caf/.test(sd);
}

function verifyAmbassadorAuth_(ss, email, clave) {
  const normEmail = String(email || '').trim().toLowerCase();
  const normClave = String(clave || '').trim();
  if (!normEmail || !normClave) {
    return { ok: false, unauthorized: true, error: 'Ingresa tu correo y tu clave de embajador.' };
  }
  const embajadores = sheetToObjects(ss.getSheetByName('Embajadores'))
    .filter((x) => String(x.email || '').trim() !== '');

  const row = embajadores.find((x) => String(x.email || '').trim().toLowerCase() === normEmail);
  if (!row) {
    return { ok: false, unauthorized: true, error: 'Este correo no está autorizado como embajador. Solicita tu acceso a Coordinación.' };
  }
  const expected = String(row.clave_acceso || '').trim();
  if (!expected) {
    return { ok: false, unauthorized: true, needsSetup: true, error: 'Tu correo está autorizado, pero aún no has creado tu clave. Toca "¿Primera vez? Activa tu cuenta".' };
  }
  if (normClave !== expected) {
    return { ok: false, unauthorized: true, error: 'Clave incorrecta.' };
  }
  return { ok: true, profile: row };
}

function normalizeEncIds_(raw) {
  if (raw instanceof Date && !isNaN(raw.getTime())) {
    return [Utilities.formatDate(raw, Session.getScriptTimeZone() || 'America/Caracas', 'yyyy-MM-dd')];
  }
  const months = {
    jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06',
    jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12'
  };
  return String(raw || '')
    .split(',')
    .map((s) => {
      const t = s.trim();
      if (!t) return '';
      const iso = t.match(/(\d{4})-(\d{2})-(\d{2})/);
      if (iso) return iso[1] + '-' + iso[2] + '-' + iso[3];
      const dmy = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
      if (dmy) return dmy[3] + '-' + ('0' + dmy[2]).slice(-2) + '-' + ('0' + dmy[1]).slice(-2);
      const en = t.match(/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+(\d{1,2}),?\s+(\d{4})\b/i);
      if (en) {
        const mm = months[en[1].slice(0, 3).toLowerCase()];
        return en[3] + '-' + mm + '-' + ('0' + en[2]).slice(-2);
      }
      const dt = new Date(t);
      if (!isNaN(dt.getTime()) && /[A-Za-z]{3}\s+\d{1,2}\s+\d{4}/.test(t)) {
        return Utilities.formatDate(dt, Session.getScriptTimeZone() || 'America/Caracas', 'yyyy-MM-dd');
      }
      return t;
    })
    .filter(Boolean);
}

function getDisponibilidad_(ss) {
  const ventas = sheetToObjects(ss.getSheetByName('Ventas'));
  const ocupados = {};
  const ahoraMs = Date.now();
  ventas.forEach((v) => {
    const estado = String(v.estado_pago || '').toLowerCase();
    if (estado === 'anulado' || estado === 'rechazado' || estado === 'expirado') return;
    if (estado === 'pendiente' && v.reservado_hasta) {
      const expMs = new Date(v.reservado_hasta).getTime();
      if (!isNaN(expMs) && ahoraMs > expMs) return;
    }
    const ids = normalizeEncIds_(v.encuentro_ids);
    ids.forEach((id) => {
      ocupados[id] = (ocupados[id] || 0) + 1;
    });
  });
  return {
    ok: true,
    cupo_max: CUPO_MAX_POR_ENCUENTRO,
    cupo_min: CUPO_MIN_POR_ENCUENTRO,
    ocupados
  };
}

function expirarReservas24h() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName('Ventas');
  if (!sheet) return { ok: true, expiradas: 0 };
  const rows = sheetToObjects(sheet);
  const ahoraMs = Date.now();
  let expiradas = 0;
  rows.forEach((v) => {
    if (String(v.estado_pago || '').toLowerCase() !== 'pendiente') return;
    const expMs = new Date(v.reservado_hasta).getTime();
    if (!isNaN(expMs) && ahoraMs > expMs) {
      sheet.getRange(v._row, 4).setValue('expirado');
      expiradas++;
    }
  });
  return { ok: true, expiradas };
}

function doGet(e) {
  try {
    const action = (e && e.parameter && e.parameter.action) || 'ping';
    const ss = SpreadsheetApp.getActiveSpreadsheet();

    if (action === 'ping') {
      return jsonOut({ ok: true, service: 'Reto Creativo Club API' });
    }

    if (action === 'disponibilidad') {
      return jsonOut(getDisponibilidad_(ss));
    }

    if (action === 'validar_pase_mensual') {
      const codigo = String(e.parameter.codigo || '').trim().toUpperCase();
      if (!codigo) return jsonOut({ ok: false, valido: false, error: 'codigo_club' });
      const ventas = sheetToObjects(ss.getSheetByName('Ventas'));
      const v = ventas.find((x) => String(x.codigo_qr_asignado || '').trim().toUpperCase() === codigo);
      if (!v) return jsonOut({ ok: false, valido: false, error: 'codigo_club' });
      if (String(v.estado_pago || '').trim().toLowerCase() !== 'verificado') {
        return jsonOut({ ok: false, valido: false, error: 'codigo_pendiente' });
      }
      if (String(v.tipo_ticket || '').trim().toLowerCase() !== 'pase_mensual') {
        return jsonOut({ ok: false, valido: false, error: 'codigo_no_mensual' });
      }
      return jsonOut({ ok: true, valido: true, codigo: codigo, nombre: v.nombre || '' });
    }

    if (action === 'consultar_cupo') {
      const email = String(e.parameter.email || '').trim().toLowerCase();
      const ref = String(e.parameter.ref || '').trim().toUpperCase();
      if (!email || !ref) return jsonOut({ ok: false, error: 'Ingresa tu correo electrónico y tu código de reserva (ej. RCC-AB12C).' });
      const ventas = sheetToObjects(ss.getSheetByName('Ventas'));
      const matches = ventas.filter((v) => {
        const vMail = String(v.correo || '').trim().toLowerCase();
        const vRef4 = String(v.referencia_4 || '').trim().toUpperCase();
        const vQr = String(v.codigo_qr_asignado || '').trim().toUpperCase();
        const vId = String(v.venta_id || '').trim().toUpperCase();
        return vMail === email && (vQr === ref || vId === ref || (vRef4 && vRef4 === ref));
      });
      if (!matches.length) return jsonOut({ ok: false, error: 'No encontramos una reserva con esos datos.' });
      const v = matches[matches.length - 1];
      const verificado = String(v.estado_pago || '').toLowerCase() === 'verificado';
      const cfg = getConfigMap(ss);
      const consumible = v.tipo_ticket === 'pase_mensual'
        ? (Number(v.consumo_local_real_usd || 0) >= 7 ? '$2.50 USD' : '$2 USD')
        : '$5 USD';
      return jsonOut({
        ok: true,
        ventaId: v.venta_id,
        estado_pago: v.estado_pago,
        reservado_hasta: v.reservado_hasta,
        nombre: v.nombre,
        club: 'Fucsia Creativa · Neo Café',
        tipo_ticket: v.tipo_ticket,
        encuentro_ids: v.encuentro_ids,
        consumible: consumible,
        codigo_qr: v.codigo_qr_asignado,
        guia_s1: verificado ? (cfg.guia_ene_s1 || '') : '',
        guia_s2: verificado ? (cfg.guia_ene_s2 || '') : '',
        guia_s3: verificado ? (cfg.guia_ene_s3 || '') : '',
        telegram_bot_user: PropertiesService.getScriptProperties().getProperty('TELEGRAM_BOT_USERNAME') || ''
      });
    }

    if (action === 'ventas_pendientes') {
      const cfg = getConfigMap(ss);
      const validPin = String(cfg.pin_coordinacion || DEFAULT_COORD_PIN);
      if (String(e.parameter.pin || '') !== validPin) return jsonOut({ ok: false, error: 'PIN inválido' });
      const ventas = sheetToObjects(ss.getSheetByName('Ventas'));
      const pendientes = ventas
        .filter((v) => String(v.estado_pago || '').trim().toLowerCase() === 'pendiente')
        .map((v) => ({
          venta_id: v.venta_id,
          fecha_registro: v.fecha_registro,
          reservado_hasta: v.reservado_hasta,
          tipo_ticket: v.tipo_ticket,
          encuentro_ids: v.encuentro_ids,
          nombre: v.nombre,
          correo: v.correo,
          whatsapp: v.whatsapp,
          monto_usd: v.monto_usd,
          monto_bs: v.monto_bs,
          metodo_pago: v.metodo_pago,
          referencia_4: v.referencia_4,
          fecha_pago: v.fecha_pago || '',
          codigo_qr: v.codigo_qr_asignado,
          comprobante_url: v.comprobante_url || ''
        }));
      return jsonOut({ ok: true, ventas: pendientes });
    }

    if (action === 'admin_locales_data') {
      const cfg = getConfigMap(ss);
      const validPin = String(cfg.pin_coordinacion || DEFAULT_COORD_PIN);
      if (String(e.parameter.pin || '') !== validPin) return jsonOut({ ok: false, error: 'PIN inválido' });
      setupLocales(ss);
      setupNomina(ss);
      setupPagosEmbajadores(ss);
      setupPagosNomina(ss);
      const config = {
        precio_un_encuentro: Number(cfg.precio_un_encuentro || 15),
        precio_pase_mensual: Number(cfg.precio_pase_mensual || 10),
        consumo_local_un_encuentro: Number(cfg.consumo_local_un_encuentro || 5),
        consumo_local_pase_mensual: Number(cfg.consumo_local_pase_mensual || 2),
        consumo_local_pase_mensual_stefany: Number(cfg.consumo_local_pase_mensual_stefany || 2.5)
      };
      const locales = sheetToObjects(ss.getSheetByName('Locales'))
        .filter((l) => String(l.venue || l.id || '').trim() !== '')
        .map((l) => Object.assign({}, l, {
          email_comprobante: String(l.email_comprobante || '').trim().toLowerCase()
        }));
      const ambassadors = sheetToObjects(ss.getSheetByName('Embajadores'))
        .filter((x) => String(x.email || '').trim() !== '')
        .map((x) => ({
          id: x.id || '',
          email: String(x.email || '').trim().toLowerCase(),
          nombre: x.nombre || '',
          region_id: x.region_id || 'fucsia',
          ciudad: x.ciudad || '',
          zona: x.zona || '',
          adjetivo_sede: x.adjetivo_sede || '',
          local_nombre: x.local_nombre || '',
          pm_banco: x.pm_banco || '',
          pm_cedula: x.pm_cedula || '',
          pm_telefono: x.pm_telefono || '',
          pm_titular: x.pm_titular || '',
          es_regional_40: Boolean(x.es_regional_40 === true || String(x.es_regional_40).toLowerCase() === 'true')
        }));
      const encounters = sheetToObjects(ss.getSheetByName('Encuentros')).map((enc) => {
        const normId = (normalizeEncIds_(enc.id)[0] || String(enc.id || '').trim());
        const normFecha = (normalizeEncIds_(enc.fecha)[0] || String(enc.fecha || '').trim());
        return {
          id: normId,
          embajador_email: String(enc.embajador_email || '').trim().toLowerCase(),
          titulo: enc.titulo || '',
          mes_key: enc.mes_key || '',
          sesion_idx: enc.sesion_idx || 0,
          fecha: normFecha || normId,
          hora_inicio: enc.hora_inicio || '',
          hora_fin: enc.hora_fin || '',
          local: enc.local || '',
          direccion: enc.direccion || '',
          encargado: enc.encargado || '',
          informe_local_entregado: Boolean(enc.informe_local_entregado === true || String(enc.informe_local_entregado).toLowerCase() === 'true'),
          reporte_coord_enviado: Boolean(enc.reporte_coord_enviado === true || String(enc.reporte_coord_enviado).toLowerCase() === 'true'),
          pago_lj_estado: enc.pago_lj_estado || 'pending',
          pago_lj_fecha: enc.pago_lj_fecha || '',
          pago_lj_metodo: enc.pago_lj_metodo || '',
          pago_lj_ref: enc.pago_lj_ref || ''
        };
      });
      const inscriptions = sheetToObjects(ss.getSheetByName('Inscripciones')).map((ins) => ({
        encuentro_id: (normalizeEncIds_(ins.encuentro_id)[0] || String(ins.encuentro_id || '').trim()),
        codigo_qr: String(ins.codigo_qr || '').trim().toUpperCase(),
        escaneado: Boolean(ins.escaneado === true || String(ins.escaneado).toLowerCase() === 'true')
      }));
      const ventas = sheetToObjects(ss.getSheetByName('Ventas'))
        .filter((v) => String(v.estado_pago || '').trim().toLowerCase() === 'verificado')
        .map((v) => ({
          venta_id: v.venta_id || '',
          nombre: v.nombre || '',
          tipo_ticket: v.tipo_ticket || 'un_encuentro',
          encuentro_ids: normalizeEncIds_(v.encuentro_ids),
          monto_usd: Number(v.monto_usd || 0),
          tasa_bcv: Number(String(v.tasa_bcv || 0).replace(',', '.')),
          monto_bs: Number(String(v.monto_bs || 0).replace(',', '.')),
          consumo_local_real_usd: Number(String(v.consumo_local_real_usd || 0).replace(',', '.')),
          codigo_qr_asignado: String(v.codigo_qr_asignado || '').trim().toUpperCase(),
          fecha_pago: v.fecha_pago || ''
        }));
      const ambassador_payments = sheetToObjects(ss.getSheetByName('Pagos_Embajadores'))
        .filter((p) => String(p.embajador_email || '').trim() !== '')
        .map((p) => ({
          id: String(p.id || ''),
          periodo: normPeriodo_(p.periodo),
          embajador_email: String(p.embajador_email || '').trim().toLowerCase(),
          embajador_nombre: p.embajador_nombre || '',
          monto_usd: Number(String(p.monto_usd || 0).replace(',', '.')),
          tasa_bcv: Number(String(p.tasa_bcv || 0).replace(',', '.')),
          monto_bs: Number(String(p.monto_bs || 0).replace(',', '.')),
          fecha_pago: p.fecha_pago || '',
          metodo: p.metodo || '',
          referencia: p.referencia || '',
          estado: p.estado || 'paid'
        }));
      const nomina = sheetToObjects(ss.getSheetByName('Nomina'))
        .filter((n) => String(n.nombre || n.id || '').trim() !== '')
        .map((n) => ({
          id: String(n.id || ''),
          nombre: String(n.nombre || '').trim(),
          cargo: String(n.cargo || '').trim(),
          monto_usd: Number(String(n.monto_usd || 0).replace(',', '.')),
          frecuencia: String(n.frecuencia || 'Mensual').trim(),
          dia_pago: String(n.dia_pago || '1').trim(),
          banco: String(n.banco || '').trim(),
          cedula: String(n.cedula || '').trim(),
          telefono: String(n.telefono || '').trim(),
          wa_phone: String(n.wa_phone || '').trim(),
          activo: !(n.activo === false || String(n.activo).toLowerCase() === 'false')
        }));
      const nomina_payments = sheetToObjects(ss.getSheetByName('Pagos_Nomina'))
        .filter((p) => String(p.persona_id || p.nombre || '').trim() !== '')
        .map((p) => ({
          id: String(p.id || ''),
          periodo: normPeriodo_(p.periodo),
          persona_id: String(p.persona_id || '').trim(),
          nombre: p.nombre || '',
          cargo: p.cargo || '',
          monto_usd: Number(String(p.monto_usd || 0).replace(',', '.')),
          tasa_bcv: Number(String(p.tasa_bcv || 0).replace(',', '.')),
          monto_bs: Number(String(p.monto_bs || 0).replace(',', '.')),
          fecha_pago: p.fecha_pago || '',
          metodo: p.metodo || '',
          referencia: p.referencia || '',
          estado: p.estado || 'paid'
        }));
      return jsonOut({
        ok: true,
        config,
        locales,
        ambassadors,
        encounters,
        inscriptions,
        ventas,
        ambassador_payments,
        nomina,
        nomina_payments
      });
    }

    if (action === 'list_ambassadors') {
      const cfg = getConfigMap(ss);
      const validPin = String(cfg.pin_coordinacion || DEFAULT_COORD_PIN);
      if (String(e.parameter.pin || '') !== validPin) return jsonOut({ ok: false, error: 'PIN inválido' });
      const list = sheetToObjects(ss.getSheetByName('Embajadores'))
        .filter((x) => String(x.email || '').trim() !== '')
        .map((x) => ({
          id: x.id,
          email: x.email,
          nombre: x.nombre,
          region_id: x.region_id,
          adjetivo_sede: x.adjetivo_sede,
          es_regional_40: Boolean(x.es_regional_40 === true || String(x.es_regional_40).toLowerCase() === 'true'),
          tiene_clave: Boolean(String(x.clave_acceso || '').trim())
        }));
      return jsonOut({ ok: true, ambassadors: list });
    }

    if (action === 'check_ambassador_email') {
      const normEmail = String(e.parameter.email || '').trim().toLowerCase();
      if (!normEmail) return jsonOut({ ok: false, error: 'Ingresa tu correo.' });
      const embajadores = sheetToObjects(ss.getSheetByName('Embajadores'))
        .filter((x) => String(x.email || '').trim() !== '');
      const row = embajadores.find((x) => String(x.email || '').trim().toLowerCase() === normEmail);
      if (!row) {
        return jsonOut({ ok: false, authorized: false, error: 'Este correo no está autorizado como embajador. Solicita tu acceso a Coordinación.' });
      }
      const hasPass = Boolean(String(row.clave_acceso || '').trim());
      return jsonOut({ ok: true, authorized: true, needsSetup: !hasPass });
    }

    if (action === 'ambassador_data') {
      const email = String(e.parameter.email || '').trim().toLowerCase();
      const clave = String(e.parameter.clave || '').trim();
      const auth = verifyAmbassadorAuth_(ss, email, clave);
      if (!auth.ok) return jsonOut(auth);

      const cfg = getConfigMap(ss);
      const profile = auth.profile ? Object.assign({}, auth.profile, { clave_acceso: '' }) : null;
      const encuentros = sheetToObjects(ss.getSheetByName('Encuentros'))
        .filter((x) => !email || String(x.embajador_email).toLowerCase() === email)
        .map((x) => Object.assign({}, x, {
          id: normalizeEncIds_(x.id)[0] || String(x.id || '').trim(),
          fecha: normalizeEncIds_(x.fecha)[0] || String(x.fecha || '').trim()
        }));
      const encIds = encuentros.map((x) => x.id);
      const inscripcionesRaw = sheetToObjects(ss.getSheetByName('Inscripciones'))
        .map((r) => Object.assign({}, r, {
          encuentro_id: normalizeEncIds_(r.encuentro_id)[0] || String(r.encuentro_id || '').trim()
        }));

      const inscMap = {};
      inscripcionesRaw.forEach((r) => {
        const key = String(r.encuentro_id || '').trim() + '|' + String(r.codigo_qr || '').trim().toUpperCase();
        inscMap[key] = r;
      });

      const seen = {};
      const merged = [];

      const ventas = sheetToObjects(ss.getSheetByName('Ventas'));
      ventas.forEach((v) => {
        if (String(v.estado_pago || '').trim().toLowerCase() !== 'verificado') return;
        const qr = String(v.codigo_qr_asignado || '').trim().toUpperCase();
        if (!qr) return;
        const vEncIds = normalizeEncIds_(v.encuentro_ids);
        vEncIds.forEach((encId) => {
          const key = encId + '|' + qr;
          if (seen[key]) return;
          seen[key] = true;
          const existing = inscMap[key];
          merged.push({
            id: (existing && existing.id) || (v.venta_id + '_' + encId),
            encuentro_id: encId,
            embajador_email: email || (existing && existing.embajador_email) || '',
            nombre: v.nombre,
            contacto: v.whatsapp || v.correo,
            tipo_ticket: v.tipo_ticket,
            codigo_qr: qr,
            confirmado_en: v.fecha_registro,
            escaneado: Boolean(existing && (existing.escaneado === true || String(existing.escaneado).toLowerCase() === 'true')),
            escaneado_en: (existing && existing.escaneado_en) || ''
          });
        });
      });

      inscripcionesRaw.forEach((r) => {
        if (encIds.length && encIds.indexOf(r.encuentro_id) === -1 && String(r.embajador_email || '').toLowerCase() !== email && email) return;
        const key = String(r.encuentro_id || '').trim() + '|' + String(r.codigo_qr || '').trim().toUpperCase();
        if (seen[key]) return;
        seen[key] = true;
        merged.push(r);
      });

      setupLocales(ss);
      const localRows = sheetToObjects(ss.getSheetByName('Locales'));
      const ambVenue = String((profile && profile.local_nombre) || '').trim().toLowerCase();
      const matchedLocal = localRows.find((l) =>
        (email && String(l.embajador_email || '').trim().toLowerCase() === email)
        || (ambVenue && String(l.venue || '').trim().toLowerCase() === ambVenue)
      ) || null;
      const localProfile = matchedLocal ? {
        id: matchedLocal.id || '',
        venue: matchedLocal.venue || '',
        sede: matchedLocal.sede || '',
        manager: matchedLocal.manager || '',
        address: matchedLocal.address || '',
        bank: matchedLocal.bank || '',
        rif: matchedLocal.rif || '',
        pm_phone: String(matchedLocal.pm_phone || '').trim(),
        wa_phone: String(matchedLocal.wa_phone || '').trim(),
        email_comprobante: String(matchedLocal.email_comprobante || '').trim().toLowerCase()
      } : null;

      return jsonOut({
        ok: true,
        config: {
          precio_un_encuentro: Number(cfg.precio_un_encuentro || 15),
          precio_pase_mensual: Number(cfg.precio_pase_mensual || 10)
        },
        profile,
        localProfile,
        encounters: encuentros,
        registrations: merged
      });
    }

    return jsonOut({ ok: false, error: 'Acción GET no soportada' });
  } catch (err) {
    return jsonOut({ ok: false, error: String(err) });
  }
}

function doPost(e) {
  try {
    const payload = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    // 28 dic 2026: webhook sin autenticar deshabilitado (Telegram funciona por polling en procesarMensajesTelegram).
    const action = payload.action;

    if (action === 'crear_prereserva') {
      const r0 = payload.reserva || {};
      const normPreEmail = String(r0.correo || '').trim().toLowerCase();
      if (normPreEmail) {
        const preCache = CacheService.getScriptCache();
        const ek = 'rcc_pre_e_' + normPreEmail.replace(/[^\w@.-]+/g, '').slice(0, 60);
        const ec = Number(preCache.get(ek) || 0);
        const hc = Number(preCache.get('rcc_pre_hr') || 0);
        if (ec >= 3) return jsonOut({ ok: false, error: 'Ya registramos varias solicitudes con este correo. Espera 10 minutos o escríbenos por WhatsApp.' });
        if (hc >= 40) return jsonOut({ ok: false, error: 'Hay mucha actividad en este momento. Intenta de nuevo en unos minutos.' });
        try { preCache.put(ek, String(ec + 1), 600); preCache.put('rcc_pre_hr', String(hc + 1), 3600); } catch (ce) {}
      }
      const lock = LockService.getScriptLock();
      if (!lock.tryLock(10000)) return jsonOut({ ok: false, error: 'Ocupado, intenta de nuevo.' });
      let preResp = null;
      let mailJob = null;
      try {
        const r = payload.reserva || {};
        const ids = Array.isArray(r.encuentroIds) ? r.encuentroIds : String(r.encuentroIds || '').split(',').map((s) => s.trim()).filter(Boolean);
        if (!r.nombre || !r.correo || !r.whatsapp || !ids.length) {
          return jsonOut({ ok: false, error: 'Faltan datos obligatorios.' });
        }

        const disp = getDisponibilidad_(ss);
        for (let i = 0; i < ids.length; i++) {
          if ((disp.ocupados[ids[i]] || 0) >= CUPO_MAX_POR_ENCUENTRO) {
            return jsonOut({ ok: false, error: 'Sin cupos disponibles para la fecha ' + ids[i] });
          }
        }

        if (!r.comprobanteDataUrl) {
          return jsonOut({ ok: false, error: 'Adjunta la captura o PDF de tu comprobante de pago para continuar.' });
        }

        const tipo = r.tipoTicket === 'pase_mensual' ? 'pase_mensual' : 'un_encuentro';
        const baseUsd = tipo === 'pase_mensual' ? 30 : 15;
        const montoUsd = baseUsd; // precio fijado exclusivamente en servidor
        const isStefany = isStefanyClub_(r.embajadorEmail, r.sede);
        const consumoMensualPorSesion = isStefany ? 2.5 : 2;
        const consumoReal = tipo === 'pase_mensual' ? (consumoMensualPorSesion * ids.length) : 5;
        const tasa = Number(r.tasaBcv || 0);
        const montoBs = tasa ? Number((baseUsd * tasa).toFixed(2)) : '';
        const ventaId = 'V-' + Date.now().toString(36).toUpperCase();
        const ahora = new Date();
        const hasta24h = new Date(ahora.getTime() + 24 * 3600 * 1000);

        setupVentas(ss);
        const ventasSheet = ss.getSheetByName('Ventas');
        ensureVentasCols_(ventasSheet);
        const code = generateUniqueClubCode_(ventasSheet);
        const comprobanteUrl = saveComprobanteToDrive_(
          r.comprobanteDataUrl,
          'Comprobante_' + code + '_' + (r.comprobanteNombre || 'pago')
        );
        if (!comprobanteUrl) {
          return jsonOut({ ok: false, error: 'El comprobante no es válido o supera el límite permitido (máx. 5 MB).' });
        }
        const fechaPago = String(r.fechaPago || '').trim();
        const notasVal = (r.notas && r.notas !== ('Fecha de pago: ' + fechaPago)) ? r.notas : '';
        ventasSheet.appendRow([
          ventaId,
          ahora.toISOString(),
          hasta24h.toISOString(),
          'pendiente',
          tipo,
          safeCell_(ids.join(', ')),
          safeCell_(r.nombre),
          safeCell_(r.correo),
          safeCell_(r.whatsapp),
          safeCell_(r.edadRango || ''),
          safeCell_(r.tecnica || ''),
          safeCell_(r.nivel || ''),
          montoUsd,
          tasa || '',
          montoBs,
          safeCell_(r.metodoPago || ''),
          '',
          consumoReal,
          code,
          safeCell_(notasVal),
          safeCell_(fechaPago),
          '',
          '',
          '',
          comprobanteUrl
        ]);

        const cfgNotif = getConfigMap(ss);
        mailJob = {
          correo: String(r.correo || '').trim().toLowerCase(),
          nombre: String(r.nombre || ''),
          whatsapp: String(r.whatsapp || ''),
          tipo,
          ids: ids.join(', '),
          metodoPago: String(r.metodoPago || ''),
          fechaPago,
          montoUsd,
          montoBs,
          comprobanteUrl,
          code,
          hastaIso: hasta24h.toISOString(),
          destino: String(cfgNotif.correo_notificacion || Session.getEffectiveUser().getEmail() || '').trim(),
          ssUrl: ss.getUrl()
        };

        preResp = {
          ok: true,
          ventaId,
          code,
          reservadoHasta: hasta24h.toISOString(),
          consumible: tipo === 'pase_mensual' ? (isStefany ? '$2.50 USD' : '$2 USD') : '$5 USD',
          comprobanteUrl
        };
      } finally {
        lock.releaseLock();
      }
      if (preResp && mailJob) {
        let correoEnviado = false;
        try {
          correoEnviado = enviarCorreoCodigoClub_(mailJob.correo, mailJob.nombre, [{
            code: mailJob.code,
            estado_pago: 'pendiente',
            tipo_ticket: mailJob.tipo,
            encuentro_ids: mailJob.ids,
            metodo_pago: mailJob.metodoPago
          }], false);
        } catch (partMailErr) {}
        try {
          if (mailJob.destino && MailApp.getRemainingDailyQuota() > 5) {
            const ticketLbl = mailJob.tipo === 'pase_mensual' ? 'Pase mensual ($30 USD)' : 'Una sesión ($15 USD)';
            MailApp.sendEmail({
              to: mailJob.destino,
              subject: '[RCC] Nueva inscripción · ' + mailJob.nombre + ' (' + mailJob.code + ')',
              body: [
                'Nueva preinscripción en Reto Creativo Club (Fucsia Creativa · Neo Café):',
                '',
                'Nombre: ' + mailJob.nombre,
                'Correo: ' + mailJob.correo,
                'WhatsApp: ' + mailJob.whatsapp,
                'Ticket: ' + ticketLbl,
                'Fechas: ' + mailJob.ids,
                'Método de pago: ' + mailJob.metodoPago,
                'Fecha del pago: ' + (mailJob.fechaPago || 'No indicada'),
                'Monto USD: $' + mailJob.montoUsd + (mailJob.montoBs ? ' (Bs. ' + mailJob.montoBs + ')' : ''),
                'Comprobante de pago: ' + mailJob.comprobanteUrl,
                'Código de reserva: ' + mailJob.code,
                'Reserva válida hasta (24 h): ' + mailJob.hastaIso,
                '',
                'Abre la hoja para verificar el pago:',
                mailJob.ssUrl
              ].join('\n')
            });
          }
        } catch (mailErr) {}
        preResp.correoEnviado = correoEnviado;
        return jsonOut(preResp);
      }
    }

    if (action === 'recuperar_codigo') {
      const email = String(payload.email || '').trim().toLowerCase();
      if (!email || email.indexOf('@') === -1 || email.indexOf('.') === -1) {
        return jsonOut({ ok: false, error: 'Escribe un correo electrónico válido.' });
      }
      const cache = CacheService.getScriptCache();
      const rateKey = 'rcc_rec_' + email;
      if (cache.get(rateKey)) {
        return jsonOut({ ok: false, error: 'Ya enviamos tu código hace un momento. Revisa tu bandeja de entrada (y Spam) o espera 2 minutos para intentarlo de nuevo.' });
      }
      const ventas = sheetToObjects(ss.getSheetByName('Ventas'));
      const todas = ventas.filter((v) => String(v.correo || '').trim().toLowerCase() === email && String(v.codigo_qr_asignado || '').trim() !== '');
      if (!todas.length) {
        return jsonOut({ ok: false, error: 'No encontramos una inscripción registrada con ese correo. Verifica que esté escrito igual que al inscribirte.' });
      }
      const activas = todas.filter((v) => {
        const est = String(v.estado_pago || '').trim().toLowerCase();
        return est !== 'anulado' && est !== 'rechazado' && est !== 'expirado';
      });
      const elegidas = (activas.length ? activas : todas.slice(-1)).slice(-3).reverse().map((v) => ({
        code: String(v.codigo_qr_asignado || '').trim().toUpperCase(),
        estado_pago: String(v.estado_pago || 'pendiente'),
        tipo_ticket: String(v.tipo_ticket || 'un_encuentro'),
        encuentro_ids: String(v.encuentro_ids || ''),
        metodo_pago: String(v.metodo_pago || '')
      }));
      if (MailApp.getRemainingDailyQuota() <= 5) {
        return jsonOut({ ok: false, error: 'El envío de correos está temporalmente saturado. Escríbenos por WhatsApp (0412-0390423) con tu correo para darte tu código.' });
      }
      try {
        const enviado = enviarCorreoCodigoClub_(email, (todas[todas.length - 1] || {}).nombre || '', elegidas, true);
        if (!enviado) {
          return jsonOut({ ok: false, error: 'No pudimos enviar el correo en este momento. Intenta de nuevo más tarde.' });
        }
        cache.put(rateKey, '1', 120);
        return jsonOut({ ok: true, message: 'Listo: te enviamos tu código de reserva a ' + email + '. Revisa también tu carpeta de Spam o Promociones.' });
      } catch (mailErr) {
        return jsonOut({ ok: false, error: 'No pudimos enviar el correo en este momento. Escríbenos por WhatsApp (0412-0390423) para ayudarte.' });
      }
    }

    if (action === 'reportar_embajador') {
      const r = payload.reporte || {};
      const motivo = String(r.motivo || '').trim().slice(0, 160);
      const detalle = String(r.detalle || '').trim().slice(0, 2000);
      const sedeEmbajador = String(r.sedeEmbajador || '').trim().slice(0, 160) || 'Fucsia Creativa · Neo Café (@mentemilenial)';
      let fechaEncuentro = String(r.fechaEncuentro || '').trim().slice(0, 40);
      const codigoReserva = String(r.codigoReserva || '').trim().toUpperCase().slice(0, 40);
      const esMenor = Boolean(r.esMenor);
      const confidencial = r.confidencial !== false;
      const nombreRep = String(r.nombre || '').trim().slice(0, 120);
      const contactoRep = String(r.contacto || '').trim().slice(0, 160);

      if (!motivo) {
        return jsonOut({ ok: false, error: 'Selecciona el motivo del reporte.' });
      }
      if (detalle.length < 10) {
        return jsonOut({ ok: false, error: 'Cuéntanos con un poco más de detalle qué ocurrió (mínimo 10 caracteres).' });
      }

      const cache = CacheService.getScriptCache();
      const repKey = 'rcc_rep_' + (codigoReserva || contactoRep || 'anon').toLowerCase().replace(/[^\w@.-]+/g, '').slice(0, 60);
      if (cache.get(repKey)) {
        return jsonOut({ ok: false, error: 'Ya recibimos tu reporte hace un momento. Espera un minuto antes de enviar otro.' });
      }
      const hrCount = Number(cache.get('rcc_rep_hr') || 0);
      if (hrCount >= 20) {
        return jsonOut({ ok: false, error: 'Se alcanzó el límite temporal de envíos. Intenta de nuevo más tarde o escríbenos a retocreativofest@gmail.com.' });
      }

      const lock = LockService.getScriptLock();
      if (!lock.tryLock(10000)) return jsonOut({ ok: false, error: 'Sistema ocupado, intenta de nuevo en unos segundos.' });
      try {
        setupReportesEmbajadores(ss);
        const repSheet = ss.getSheetByName('Reportes_Embajadores');
        const reporteId = 'REP-' + Date.now().toString(36).toUpperCase().slice(-6);

        let verificado = codigoReserva ? 'Código no encontrado' : 'Anónimo / sin código';
        if (codigoReserva) {
          const ventas = sheetToObjects(ss.getSheetByName('Ventas'));
          const v = ventas.find((x) => {
            const vQr = String(x.codigo_qr_asignado || '').trim().toUpperCase();
            const vId = String(x.venta_id || '').trim().toUpperCase();
            return vQr === codigoReserva || vId === codigoReserva;
          });
          if (v) {
            verificado = 'Sí (' + String(v.nombre || '') + ' · ' + String(v.estado_pago || '') + ')';
            if (!fechaEncuentro && v.encuentro_ids) fechaEncuentro = String(v.encuentro_ids);
          }
        }

        const prioridad = (esMenor || /cobro directo|acoso|menores|irrespetuoso|lopnna/i.test(motivo)) ? 'URGENTE' : 'NORMAL';

        let evidenciaUrl = '';
        if (r.evidenciaDataUrl) {
          evidenciaUrl = saveEvidenciaReporteToDrive_(
            r.evidenciaDataUrl,
            'Evidencia_' + reporteId + '_' + (r.evidenciaNombre || 'prueba')
          );
          if (!evidenciaUrl) {
            return jsonOut({ ok: false, error: 'El archivo de prueba no es válido o supera el límite permitido (máx. 5 MB).' });
          }
        }

        repSheet.appendRow([
          reporteId,
          new Date().toISOString(),
          prioridad,
          safeCell_(sedeEmbajador),
          safeCell_(fechaEncuentro),
          safeCell_(codigoReserva),
          safeCell_(verificado),
          safeCell_(motivo),
          safeCell_(detalle),
          esMenor ? 'Sí' : 'No',
          confidencial ? 'Sí' : 'No',
          safeCell_(nombreRep || 'Anónimo'),
          safeCell_(contactoRep || 'No indicado'),
          evidenciaUrl,
          'Nuevo'
        ]);

        cache.put(repKey, '1', 60);
        cache.put('rcc_rep_hr', String(hrCount + 1), 3600);

        try {
          const cfgNotif = getConfigMap(ss);
          const destino = String(cfgNotif.correo_notificacion || Session.getEffectiveUser().getEmail() || '').trim();
          if (destino && MailApp.getRemainingDailyQuota() > 2) {
            MailApp.sendEmail({
              to: destino,
              name: 'Buzón Confidencial RCC',
              subject: (prioridad === 'URGENTE' ? '[URGENTE · RCC] ' : '[RCC] ') + 'Reporte confidencial · ' + motivo + ' (' + reporteId + ')',
              body: [
                'Nuevo reporte confidencial en Reto Creativo Club (solo visible para Dirección):',
                '',
                'ID: ' + reporteId,
                'Prioridad: ' + prioridad,
                'Sede / Embajador: ' + sedeEmbajador,
                'Fecha del encuentro: ' + (fechaEncuentro || 'No indicada'),
                'Código de reserva: ' + (codigoReserva || 'No indicado'),
                'Verificado como participante: ' + verificado,
                'Motivo: ' + motivo,
                'Menor involucrado (16-17): ' + (esMenor ? 'Sí (atender con representante · LOPNNA)' : 'No'),
                'Confidencialidad frente al embajador: ' + (confidencial ? 'Sí (no revelar al embajador)' : 'No requerida'),
                'Nombre del reportante: ' + (nombreRep || 'Anónimo'),
                'Contacto: ' + (contactoRep || 'No indicado'),
                '',
                'Detalle:',
                detalle,
                '',
                'Evidencia privada en Drive: ' + (evidenciaUrl || 'Sin archivo adjunto'),
                '',
                'Hoja privada (pestaña Reportes_Embajadores):',
                ss.getUrl()
              ].join('\n')
            });
          }
        } catch (mailErr) {}

        return jsonOut({
          ok: true,
          reporteId: reporteId,
          message: 'Recibimos tu reporte de forma confidencial (' + reporteId + '). Solo Dirección tiene acceso a esta información.'
        });
      } finally {
        lock.releaseLock();
      }
    }

    if (action === 'verificar_venta') {
      const cfg = getConfigMap(ss);
      const validPin = String(cfg.pin_coordinacion || DEFAULT_COORD_PIN);
      if (String(payload.pin) !== validPin) return jsonOut({ ok: false, error: 'PIN inválido' });

      const vLock = LockService.getScriptLock();
      if (!vLock.tryLock(10000)) return jsonOut({ ok: false, error: 'Ocupado, intenta de nuevo.' });
      try {
        const ventasSheet = ss.getSheetByName('Ventas');
        const rows = sheetToObjects(ventasSheet);
        const v = rows.find((x) => x.venta_id === payload.ventaId);
        if (!v) return jsonOut({ ok: false, error: 'Venta no encontrada' });
        if (String(v.estado_pago).toLowerCase() === 'verificado') {
          return jsonOut({ ok: true, alreadyVerified: true, qrCode: v.codigo_qr_asignado });
        }

        const qrCode = v.codigo_qr_asignado || ('RCC-' + Utilities.getUuid().replace(/-/g, '').slice(0, 5).toUpperCase());
        ventasSheet.getRange(v._row, 4).setValue('verificado');
        ventasSheet.getRange(v._row, 19).setValue(qrCode);

        const inscSheet = ss.getSheetByName('Inscripciones');
        const encIds = normalizeEncIds_(v.encuentro_ids);
        const nowIso = new Date().toISOString();

        encIds.forEach((encId) => {
          inscSheet.appendRow([
            'reg-' + Date.now().toString(36) + '-' + Utilities.getUuid().slice(0, 5),
            safeCell_(encId),
            safeCell_(payload.embajadorEmail || ''),
            safeCell_(v.nombre),
            safeCell_(v.whatsapp || v.correo),
            safeCell_(v.tipo_ticket),
            safeCell_(qrCode),
            nowIso,
            false,
            ''
          ]);
        });

        return jsonOut({ ok: true, qrCode, encuentros: encIds });
      } finally {
        vLock.releaseLock();
      }
    }

    if (action === 'rechazar_venta') {
      const cfg = getConfigMap(ss);
      const validPin = String(cfg.pin_coordinacion || DEFAULT_COORD_PIN);
      if (String(payload.pin) !== validPin) return jsonOut({ ok: false, error: 'PIN inválido' });

      const ventasSheet = ss.getSheetByName('Ventas');
      const rows = sheetToObjects(ventasSheet);
      const v = rows.find((x) => x.venta_id === payload.ventaId);
      if (!v) return jsonOut({ ok: false, error: 'Venta no encontrada' });
      ventasSheet.getRange(v._row, 4).setValue('rechazado');
      return jsonOut({ ok: true });
    }

    if (action === 'upsert_ambassador') {
      const cfg = getConfigMap(ss);
      const validPin = String(cfg.pin_coordinacion || DEFAULT_COORD_PIN);
      if (String(payload.pin) !== validPin) return jsonOut({ ok: false, error: 'PIN inválido' });

      const normEmail = String(payload.email || '').trim().toLowerCase();
      const claveAcceso = String(payload.claveAcceso || '').trim();
      if (!normEmail) return jsonOut({ ok: false, error: 'El correo del embajador es obligatorio.' });

      const sheet = ss.getSheetByName('Embajadores');
      if (sheet.getLastRow() >= 1 && sheet.getLastColumn() < 20) {
        sheet.getRange(1, 20).setValue('clave_acceso');
      }
      const rows = sheetToObjects(sheet);
      const existing = rows.find((r) => String(r.email || '').trim().toLowerCase() === normEmail);
      const nowIso = new Date().toISOString();

      if (existing) {
        if (payload.nombre !== undefined && String(payload.nombre || '').trim()) sheet.getRange(existing._row, 3).setValue(safeCell_(payload.nombre));
        if (payload.regionId !== undefined && String(payload.regionId || '').trim()) sheet.getRange(existing._row, 4).setValue(safeCell_(payload.regionId));
        if (payload.sedeAdjective !== undefined && String(payload.sedeAdjective || '').trim()) sheet.getRange(existing._row, 7).setValue(safeCell_(payload.sedeAdjective));
        sheet.getRange(existing._row, 19).setValue(nowIso);
        if (claveAcceso) sheet.getRange(existing._row, 20).setValue(claveAcceso);
        return jsonOut({ ok: true, updated: true });
      }

      sheet.appendRow([
        'emb-' + Date.now().toString(36),
        safeCell_(normEmail),
        safeCell_(payload.nombre || ''),
        safeCell_(payload.regionId || 'fucsia'),
        '', '',
        safeCell_(payload.sedeAdjective || ''),
        '', '', '', '', '', '', '', '', '', '',
        false,
        nowIso,
        claveAcceso
      ]);
      return jsonOut({ ok: true, created: true });
    }

    if (action === 'setup_ambassador_password') {
      const normEmail = String(payload.email || '').trim().toLowerCase();
      const clave = String(payload.clave || '').trim();
      if (!normEmail || clave.length < 6) {
        return jsonOut({ ok: false, error: 'Ingresa tu correo y una clave de al menos 6 caracteres.' });
      }
      const sheet = ss.getSheetByName('Embajadores');
      if (sheet.getLastRow() >= 1 && sheet.getLastColumn() < 20) {
        sheet.getRange(1, 20).setValue('clave_acceso');
      }
      const rows = sheetToObjects(sheet);
      const row = rows.find((r) => String(r.email || '').trim().toLowerCase() === normEmail);
      if (!row) {
        return jsonOut({ ok: false, error: 'Este correo no está autorizado como embajador. Solicita tu acceso a Coordinación.' });
      }
      if (String(row.clave_acceso || '').trim()) {
        return jsonOut({ ok: false, error: 'Esta cuenta ya tiene una clave activa. Inicia sesión normalmente.' });
      }
      sheet.getRange(row._row, 20).setValue(clave);
      sheet.getRange(row._row, 19).setValue(new Date().toISOString());
      return jsonOut({ ok: true });
    }

    if (action === 'request_password_reset') {
      const normEmail = String(payload.email || '').trim().toLowerCase();
      if (!normEmail || normEmail.indexOf('@') === -1) {
        return jsonOut({ ok: false, error: 'Ingresa un correo electrónico válido.' });
      }
      const cache = CacheService.getScriptCache();
      const cdKey = 'rcc_rst_cd_' + normEmail.replace(/[^\w@.-]+/g, '').slice(0, 60);
      if (cache.get(cdKey)) {
        return jsonOut({ ok: false, error: 'Ya enviamos un código hace poco. Espera 2 minutos antes de pedir otro.' });
      }
      if (MailApp.getRemainingDailyQuota() <= 10) {
        return jsonOut({ ok: false, error: 'El envío de correos está temporalmente saturado. Pide ayuda a Coordinación.' });
      }
      const sheet = ss.getSheetByName('Embajadores');
      const rows = sheetToObjects(sheet);
      const row = rows.find((r) => String(r.email || '').trim().toLowerCase() === normEmail);
      if (!row) {
        return jsonOut({ ok: false, error: 'Este correo no está autorizado como embajador. Solicita tu acceso a Coordinación.' });
      }
      const dg = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid() + '|' + Date.now() + '|' + normEmail);
      const num = (((dg[0] & 255) << 24) | ((dg[1] & 255) << 16) | ((dg[2] & 255) << 8) | (dg[3] & 255)) >>> 0;
      const code = String(100000 + (num % 900000));
      const exp = Date.now() + 15 * 60 * 1000;
      const rstKey = 'rcc_reset_' + normEmail.replace(/[^\w@.-]+/g, '').slice(0, 60);
      cache.put(rstKey, JSON.stringify({ code: code, exp: exp, tries: 0 }), 900);
      cache.put(cdKey, '1', 120);
      try {
        MailApp.sendEmail({
          to: normEmail,
          subject: '[Reto Creativo Club] Código para recuperar tu clave',
          body: [
            'Hola' + (row.nombre ? ' ' + row.nombre : '') + ',',
            '',
            'Recibimos una solicitud para restablecer tu clave de la App de Embajadores del Reto Creativo Club.',
            '',
            'Tu código de verificación es: ' + code,
            '',
            'Este código vence en 15 minutos y es de un solo uso.',
            'Si no hiciste esta solicitud, puedes ignorar este correo.',
            '',
            '— Equipo Reto Creativo Club'
          ].join('\n')
        });
      } catch (mailErr) {
        cache.remove(rstKey);
        cache.remove(cdKey);
        return jsonOut({ ok: false, error: 'No se pudo enviar el correo en este momento. Pide a Coordinación que reinicie tu clave.' });
      }
      return jsonOut({ ok: true, message: 'Te enviamos un código de 6 dígitos a tu correo (válido por 15 minutos).' });
    }

    if (action === 'confirm_password_reset') {
      const normEmail = String(payload.email || '').trim().toLowerCase();
      const code = String(payload.code || '').trim();
      const clave = String(payload.clave || '').trim();
      if (!normEmail || !code || clave.length < 6) {
        return jsonOut({ ok: false, error: 'Ingresa tu correo, el código de 6 dígitos y una nueva clave de al menos 6 caracteres.' });
      }
      const cache = CacheService.getScriptCache();
      const rstKey = 'rcc_reset_' + normEmail.replace(/[^\w@.-]+/g, '').slice(0, 60);
      const raw = cache.get(rstKey);
      if (!raw) {
        return jsonOut({ ok: false, error: 'No hay un código activo para este correo. Solicita uno nuevo.' });
      }
      let saved;
      try { saved = JSON.parse(raw); } catch (e) { saved = null; }
      if (!saved || Date.now() > Number(saved.exp || 0)) {
        cache.remove(rstKey);
        return jsonOut({ ok: false, error: 'El código venció. Solicita uno nuevo.' });
      }
      if (String(saved.code) !== code) {
        const tries = Number(saved.tries || 0) + 1;
        if (tries >= 5) {
          cache.remove(rstKey);
          return jsonOut({ ok: false, error: 'Demasiados intentos fallidos. Solicita un nuevo código.' });
        }
        saved.tries = tries;
        cache.put(rstKey, JSON.stringify(saved), 900);
        return jsonOut({ ok: false, error: 'El código no es correcto. Revísalo en tu correo.' });
      }
      const sheet = ss.getSheetByName('Embajadores');
      if (sheet.getLastRow() >= 1 && sheet.getLastColumn() < 20) {
        sheet.getRange(1, 20).setValue('clave_acceso');
      }
      const rows = sheetToObjects(sheet);
      const row = rows.find((r) => String(r.email || '').trim().toLowerCase() === normEmail);
      if (!row) {
        return jsonOut({ ok: false, error: 'No se encontró tu cuenta de embajador.' });
      }
      sheet.getRange(row._row, 20).setValue(clave);
      sheet.getRange(row._row, 19).setValue(new Date().toISOString());
      cache.remove(rstKey);
      return jsonOut({ ok: true });
    }

    if (action === 'reset_ambassador_password') {
      const cfg = getConfigMap(ss);
      const validPin = String(cfg.pin_coordinacion || DEFAULT_COORD_PIN);
      if (String(payload.pin) !== validPin) return jsonOut({ ok: false, error: 'PIN inválido' });
      const normEmail = String(payload.email || '').trim().toLowerCase();
      if (!normEmail) return jsonOut({ ok: false, error: 'Falta el correo del embajador.' });
      const sheet = ss.getSheetByName('Embajadores');
      if (sheet.getLastRow() >= 1 && sheet.getLastColumn() < 20) {
        sheet.getRange(1, 20).setValue('clave_acceso');
      }
      const rows = sheetToObjects(sheet);
      const row = rows.find((r) => String(r.email || '').trim().toLowerCase() === normEmail);
      if (!row) return jsonOut({ ok: false, error: 'No se encontró ese embajador.' });
      sheet.getRange(row._row, 20).setValue('');
      sheet.getRange(row._row, 19).setValue(new Date().toISOString());
      PropertiesService.getScriptProperties().deleteProperty('rcc_reset_' + normEmail);
      return jsonOut({ ok: true });
    }

    if (action === 'save_profile') {
      const p = payload.profile || {};
      const auth = verifyAmbassadorAuth_(ss, p.email, payload.clave);
      if (!auth.ok) return jsonOut(auth);

      const sheet = ss.getSheetByName('Embajadores');
      if (sheet.getLastRow() >= 1 && sheet.getLastColumn() < 20) {
        sheet.getRange(1, 20).setValue('clave_acceso');
      }
      const rows = sheetToObjects(sheet);
      const existing = rows.find((r) => String(r.email).toLowerCase() === String(p.email || '').toLowerCase());
      const rifUrl = p.rifDataUrl ? saveBase64ToDrive(p.rifDataUrl, 'RIF_' + (p.email || 'embajador') + '_' + (p.rifName || 'rif')) : (existing ? existing.rif_url : '');

      const rowData = [
        existing ? existing.id : ('emb-' + Date.now().toString(36)),
        safeCell_(p.email || ''),
        safeCell_(p.name || ''),
        safeCell_(p.regionId || 'fucsia'),
        safeCell_(p.city || ''),
        safeCell_(p.zone || ''),
        safeCell_(p.sedeAdjective || ''),
        safeCell_(p.defaultVenue || ''),
        safeCell_(p.defaultAddress || ''),
        safeCell_(p.defaultTimeStart || ''),
        safeCell_(p.defaultTimeEnd || ''),
        safeCell_((p.pagoMovil && p.pagoMovil.bank) || ''),
        safeCell_((p.pagoMovil && p.pagoMovil.idNumber) || ''),
        safeCell_((p.pagoMovil && p.pagoMovil.phone) || ''),
        safeCell_((p.pagoMovil && p.pagoMovil.holder) || ''),
        safeCell_(p.rifName || (existing ? existing.rif_nombre : '')),
        rifUrl,
        existing ? existing.es_regional_40 : false,
        new Date().toISOString(),
        existing ? (existing.clave_acceso || '') : String(payload.clave || '').trim()
      ];

      if (existing) {
        sheet.getRange(existing._row, 1, 1, rowData.length).setValues([rowData]);
      } else {
        sheet.appendRow(rowData);
      }

      if (p.defaultVenue || p.localPaymentInfo) {
        setupLocales(ss);
        const localSheet = ss.getSheetByName('Locales');
        const localRows = sheetToObjects(localSheet);
        const normEmail = String(p.email || '').trim().toLowerCase();
        const venueName = String(p.defaultVenue || '').trim() || 'Local aliado';
        const existingLocal = localRows.find((r) =>
          (normEmail && String(r.embajador_email || '').trim().toLowerCase() === normEmail)
          || (venueName && String(r.venue || '').trim().toLowerCase() === venueName.toLowerCase())
        );
        const lp = p.localPaymentInfo || {};
        const sedeVal = String(p.sedeName || '').trim()
          || (existingLocal ? String(existingLocal.sede || '').trim() : '')
          || String(p.regionId || 'fucsia');
        const localId = existingLocal && existingLocal.id
          ? String(existingLocal.id)
          : venueName.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
        const localValues = [
          localId,
          venueName,
          sedeVal,
          normEmail,
          String(lp.manager || '').trim() || (existingLocal ? String(existingLocal.manager || '') : ''),
          String(p.defaultAddress || '').trim() || (existingLocal ? String(existingLocal.address || '') : ''),
          String(lp.bank || '').trim() || (existingLocal ? String(existingLocal.bank || '') : ''),
          String(lp.rif || '').trim() || (existingLocal ? String(existingLocal.rif || '') : ''),
          String(lp.pmPhone || '').trim() || (existingLocal ? String(existingLocal.pm_phone || '') : ''),
          String(lp.waPhone || '').trim() || (existingLocal ? String(existingLocal.wa_phone || '') : ''),
          new Date().toISOString(),
          String(lp.receiptEmail || '').trim().toLowerCase() || (existingLocal ? String(existingLocal.email_comprobante || '').trim().toLowerCase() : '')
        ];
        if (existingLocal) {
          localSheet.getRange(existingLocal._row, 1, 1, localValues.length).setValues([localValues]);
        } else {
          localSheet.appendRow(localValues);
        }
      }

      return jsonOut({ ok: true, rifUrl });
    }

    if (action === 'save_encounter') {
      const auth = verifyAmbassadorAuth_(ss, payload.email, payload.clave);
      if (!auth.ok) return jsonOut(auth);

      const enc = payload.encounter || {};
      const sheet = ss.getSheetByName('Encuentros');
      const rows = sheetToObjects(sheet);
      const existing = rows.find((r) => r.id === enc.id);
      if (existing && existing.embajador_email && String(existing.embajador_email).trim().toLowerCase() !== String(payload.email || '').trim().toLowerCase()) {
        return jsonOut({ ok: false, error: 'No autorizado para editar este encuentro.' });
      }
      const photoUrl = enc.reportPhotoDataUrl && enc.reportPhotoDataUrl.indexOf('base64,') !== -1
        ? saveBase64ToDrive(enc.reportPhotoDataUrl, 'Reporte_' + enc.id + '.jpg')
        : (existing ? existing.foto_reporte_url : '');

      const rowData = [
        safeCell_(enc.id),
        safeCell_(payload.email || ''),
        safeCell_(enc.title || ''),
        safeCell_(enc.monthKey || 'ene'),
        Number(enc.sessionIndex || 0),
        safeCell_(enc.date || ''),
        safeCell_(enc.timeStart || ''),
        safeCell_(enc.timeEnd || ''),
        safeCell_(enc.venue || ''),
        safeCell_(enc.address || ''),
        safeCell_(enc.managerName || ''),
        safeCell_(enc.observations || ''),
        safeCell_(enc.conformity || 'conforme'),
        Boolean(enc.practicesReady),
        Boolean(enc.localReportDelivered),
        Boolean(enc.reportSubmitted),
        safeCell_(enc.reportSubmittedAt || ''),
        photoUrl,
        existing ? existing.pago_lj_estado : safeCell_((enc.localPayment && enc.localPayment.status) || 'pending'),
        existing ? existing.pago_lj_fecha : safeCell_((enc.localPayment && enc.localPayment.date) || ''),
        existing ? existing.pago_lj_metodo : safeCell_((enc.localPayment && enc.localPayment.method) || ''),
        existing ? existing.pago_lj_ref : safeCell_((enc.localPayment && enc.localPayment.reference) || '')
      ];

      if (existing) {
        sheet.getRange(existing._row, 1, 1, rowData.length).setValues([rowData]);
      } else {
        sheet.appendRow(rowData);
      }
      return jsonOut({ ok: true, photoUrl });
    }

    if (action === 'public_signup') {
      const auth = verifyAmbassadorAuth_(ss, payload.email, payload.clave);
      if (!auth.ok) return jsonOut(auth);
      const reg = payload.registration || {};
      const sheet = ss.getSheetByName('Inscripciones');
      sheet.appendRow([
        safeCell_(reg.id),
        safeCell_(reg.encounterId),
        safeCell_(payload.email || ''),
        safeCell_(reg.name || ''),
        safeCell_(reg.contact || ''),
        safeCell_(reg.ticketType || 'un_encuentro'),
        safeCell_(reg.qrCode || ''),
        reg.confirmedAt || new Date().toISOString(),
        false,
        ''
      ]);
      return jsonOut({ ok: true });
    }

    if (action === 'scan_qr') {
      const auth = verifyAmbassadorAuth_(ss, payload.email, payload.clave);
      if (!auth.ok) return jsonOut(auth);

      const sheet = ss.getSheetByName('Inscripciones');
      const rows = sheetToObjects(sheet);
      const reqEncId = String(payload.encounterId || '').trim();
      const reqQr = String(payload.qrCode || '').trim().toUpperCase();
      const nowIso = new Date().toISOString();
      const target = rows.find((r) => String(r.encuentro_id || '').trim() === reqEncId && String(r.codigo_qr || '').trim().toUpperCase() === reqQr);
      if (target) {
        sheet.getRange(target._row, 9, 1, 2).setValues([[true, nowIso]]);
        return jsonOut({ ok: true });
      }
      const ventas = sheetToObjects(ss.getSheetByName('Ventas'));
      const verifiedSale = ventas.find((v) => {
        if (String(v.estado_pago || '').trim().toLowerCase() !== 'verificado') return false;
        if (String(v.codigo_qr_asignado || '').trim().toUpperCase() !== reqQr) return false;
        const encIds = normalizeEncIds_(v.encuentro_ids);
        return encIds.indexOf(reqEncId) !== -1;
      });
      if (!verifiedSale) return jsonOut({ ok: false, error: 'QR no encontrado o pago no verificado' });
      sheet.appendRow([
        'reg-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 5),
        reqEncId,
        payload.email || '',
        verifiedSale.nombre,
        verifiedSale.whatsapp || verifiedSale.correo,
        verifiedSale.tipo_ticket,
        reqQr,
        verifiedSale.fecha_registro || nowIso,
        true,
        nowIso
      ]);
      return jsonOut({ ok: true });
    }

    if (action === 'save_local_profile') {
      const cfg = getConfigMap(ss);
      const validPin = String(cfg.pin_coordinacion || DEFAULT_COORD_PIN);
      if (String(payload.pin) !== validPin) {
        return jsonOut({ ok: false, error: 'PIN inválido' });
      }
      setupLocales(ss);
      const localSheet = ss.getSheetByName('Locales');
      const lp = payload.local || {};
      const venueName = String(lp.venue || '').trim();
      if (!venueName) return jsonOut({ ok: false, error: 'Escribe el nombre del local.' });
      const rawId = String(lp.id || venueName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''));
      const rows = sheetToObjects(localSheet);
      const existing = rows.find((r) => String(r.id || '').trim().toLowerCase() === rawId.toLowerCase()
        || String(r.venue || '').trim().toLowerCase() === venueName.toLowerCase());
      const nowIso = new Date().toISOString();
      const values = [
        rawId,
        venueName,
        String(lp.sede || '').trim(),
        String(lp.embajador_email || '').trim().toLowerCase(),
        String(lp.manager || '').trim(),
        String(lp.address || '').trim(),
        String(lp.bank || '').trim(),
        String(lp.rif || '').trim(),
        String(lp.pm_phone || '').trim(),
        String(lp.wa_phone || '').trim(),
        nowIso,
        String(lp.email_comprobante || '').trim().toLowerCase()
      ];
      if (existing) {
        localSheet.getRange(existing._row, 1, 1, values.length).setValues([values]);
      } else {
        localSheet.appendRow(values);
      }
      return jsonOut({ ok: true, id: rawId });
    }

    if (action === 'save_ambassador_payment') {
      const cfg = getConfigMap(ss);
      const validPin = String(cfg.pin_coordinacion || DEFAULT_COORD_PIN);
      if (String(payload.pin) !== validPin) {
        return jsonOut({ ok: false, error: 'PIN inválido' });
      }
      setupPagosEmbajadores(ss);
      const sheet = ss.getSheetByName('Pagos_Embajadores');
      const p = payload.payment || {};
      const periodo = normPeriodo_(p.periodo);
      const embEmail = String(p.embajador_email || '').trim().toLowerCase();
      if (!periodo || !embEmail) {
        return jsonOut({ ok: false, error: 'Falta periodo o correo del embajador.' });
      }
      const id = periodo + '|' + embEmail;
      const rows = sheetToObjects(sheet);
      const existing = rows.find((r) => String(r.id || '') === id
        || (normPeriodo_(r.periodo) === periodo && String(r.embajador_email || '').trim().toLowerCase() === embEmail));
      const nowIso = new Date().toISOString();
      const values = [
        id,
        "'" + periodo,
        embEmail,
        String(p.embajador_nombre || '').trim(),
        Number(p.monto_usd || 0),
        Number(p.tasa_bcv || 0),
        Number(p.monto_bs || 0),
        String(p.fecha_pago || '').trim(),
        String(p.metodo || 'Pago Móvil').trim(),
        String(p.referencia || '').trim(),
        'paid',
        nowIso
      ];
      if (existing) {
        sheet.getRange(existing._row, 1, 1, values.length).setValues([values]);
      } else {
        sheet.appendRow(values);
      }
      return jsonOut({ ok: true, id });
    }

    if (action === 'save_nomina_member') {
      const cfg = getConfigMap(ss);
      const validPin = String(cfg.pin_coordinacion || DEFAULT_COORD_PIN);
      if (String(payload.pin) !== validPin) {
        return jsonOut({ ok: false, error: 'PIN inválido' });
      }
      setupNomina(ss);
      const sheet = ss.getSheetByName('Nomina');
      const m = payload.member || {};
      const nombre = String(m.nombre || '').trim();
      if (!nombre) return jsonOut({ ok: false, error: 'Escribe el nombre.' });
      const rawId = String(m.id || nombre.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''));
      const rows = sheetToObjects(sheet);
      const existing = rows.find((r) => String(r.id || '').trim().toLowerCase() === rawId.toLowerCase());
      const nowIso = new Date().toISOString();
      const values = [
        rawId,
        nombre,
        String(m.cargo || '').trim(),
        Number(m.monto_usd || 0),
        String(m.frecuencia || 'Mensual').trim(),
        String(m.dia_pago || '1').trim(),
        String(m.banco || '').trim(),
        String(m.cedula || '').trim(),
        String(m.telefono || '').trim(),
        String(m.wa_phone || '').trim(),
        m.activo !== false && String(m.activo).toLowerCase() !== 'false',
        nowIso
      ];
      if (existing) {
        sheet.getRange(existing._row, 1, 1, values.length).setValues([values]);
      } else {
        sheet.appendRow(values);
      }
      return jsonOut({ ok: true, id: rawId });
    }

    if (action === 'save_nomina_payment') {
      const cfg = getConfigMap(ss);
      const validPin = String(cfg.pin_coordinacion || DEFAULT_COORD_PIN);
      if (String(payload.pin) !== validPin) {
        return jsonOut({ ok: false, error: 'PIN inválido' });
      }
      setupPagosNomina(ss);
      const sheet = ss.getSheetByName('Pagos_Nomina');
      const p = payload.payment || {};
      const periodo = normPeriodo_(p.periodo);
      const personaId = String(p.persona_id || '').trim();
      if (!periodo || !personaId) {
        return jsonOut({ ok: false, error: 'Falta periodo o persona.' });
      }
      const id = periodo + '|' + personaId;
      const rows = sheetToObjects(sheet);
      const existing = rows.find((r) => String(r.id || '') === id
        || (normPeriodo_(r.periodo) === periodo && String(r.persona_id || '').trim() === personaId));
      const nowIso = new Date().toISOString();
      const values = [
        id,
        "'" + periodo,
        personaId,
        String(p.nombre || '').trim(),
        String(p.cargo || '').trim(),
        Number(p.monto_usd || 0),
        Number(p.tasa_bcv || 0),
        Number(p.monto_bs || 0),
        String(p.fecha_pago || '').trim(),
        String(p.metodo || 'Pago Móvil').trim(),
        String(p.referencia || '').trim(),
        'paid',
        nowIso
      ];
      if (existing) {
        sheet.getRange(existing._row, 1, 1, values.length).setValues([values]);
      } else {
        sheet.appendRow(values);
      }
      return jsonOut({ ok: true, id });
    }

    if (action === 'coord_update') {
      const cfg = getConfigMap(ss);
      const validPin = String(cfg.pin_coordinacion || DEFAULT_COORD_PIN);
      if (String(payload.pin) !== validPin) {
        return jsonOut({ ok: false, error: 'PIN inválido' });
      }
      if (payload.isRegional !== undefined && payload.email) {
        const embSheet = ss.getSheetByName('Embajadores');
        const rows = sheetToObjects(embSheet);
        const emb = rows.find((r) => String(r.email).toLowerCase() === String(payload.email).toLowerCase());
        if (emb) embSheet.getRange(emb._row, 18).setValue(Boolean(payload.isRegional));
      }
      if (payload.localPayment && payload.encounterId) {
        const encSheet = ss.getSheetByName('Encuentros');
        const rows = sheetToObjects(encSheet);
        const targetId = (normalizeEncIds_(payload.encounterId)[0] || String(payload.encounterId).trim());
        const enc = rows.find((r) => {
          const rid = normalizeEncIds_(r.id)[0] || String(r.id || '').trim();
          const rf = normalizeEncIds_(r.fecha)[0] || String(r.fecha || '').trim();
          return rid === targetId || rf === targetId;
        });
        if (enc) {
          encSheet.getRange(enc._row, 19, 1, 4).setValues([[
            'synced',
            payload.localPayment.date || '',
            payload.localPayment.method || '',
            payload.localPayment.reference || ''
          ]]);
        } else {
          encSheet.appendRow([
            targetId,
            String(payload.embajadorEmail || '').trim().toLowerCase(),
            String(payload.encounterTitle || 'Encuentro Club'),
            '',
            0,
            targetId,
            '17:30',
            '19:30',
            String(payload.venue || ''),
            String(payload.address || ''),
            String(payload.manager || ''),
            '',
            'conforme',
            false,
            false,
            false,
            '',
            '',
            'synced',
            payload.localPayment.date || '',
            payload.localPayment.method || '',
            payload.localPayment.reference || ''
          ]);
        }
      }
      if (payload.ticketPrices) {
        const cfgSheet = ss.getSheetByName('Configuracion');
        const rows = sheetToObjects(cfgSheet);
        rows.forEach((r) => {
          if (r.clave === 'precio_un_encuentro') cfgSheet.getRange(r._row, 2).setValue(Number(payload.ticketPrices.un_encuentro));
          if (r.clave === 'precio_pase_mensual') cfgSheet.getRange(r._row, 2).setValue(Number(payload.ticketPrices.pase_mensual));
        });
      }
      return jsonOut({ ok: true });
    }

    return jsonOut({ ok: false, error: 'Acción POST no soportada' });
  } catch (err) {
    return jsonOut({ ok: false, error: String(err) });
  }
}

// ============================================================================
// AUTOMATIZACIÓN TELEGRAM (Pase mensual $30 · Link 1 solo uso + Baja a 30 días)
// ============================================================================

function ensureTelegramCols_(sheet) {
  if (!sheet) return;
  const cols = sheet.getLastColumn();
  if (cols < 24) {
    sheet.getRange(1, 22, 1, 3).setValues([['telegram_user_id', 'telegram_vence', 'telegram_estado']]);
  }
}

function tgApi_(method, body) {
  const token = PropertiesService.getScriptProperties().getProperty('TELEGRAM_BOT_TOKEN');
  if (!token) throw new Error('Falta TELEGRAM_BOT_TOKEN en Propiedades del script.');
  const res = UrlFetchApp.fetch('https://api.telegram.org/bot' + token + '/' + method, {
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify(body || {}),
    muteHttpExceptions: true
  });
  try { return JSON.parse(res.getContentText() || '{}'); } catch (e) { return { ok: false }; }
}

function getTelegramChatIdForClub_(clubName) {
  const props = PropertiesService.getScriptProperties();
  const s = String(clubName || '').toLowerCase();
  if (s.indexOf('naranja') !== -1 && props.getProperty('TELEGRAM_CHAT_ID_NARANJA')) return props.getProperty('TELEGRAM_CHAT_ID_NARANJA');
  if (s.indexOf('amarilla') !== -1 && props.getProperty('TELEGRAM_CHAT_ID_AMARILLA')) return props.getProperty('TELEGRAM_CHAT_ID_AMARILLA');
  if (s.indexOf('verde') !== -1 && props.getProperty('TELEGRAM_CHAT_ID_VERDE')) return props.getProperty('TELEGRAM_CHAT_ID_VERDE');
  if (s.indexOf('azul') !== -1 && props.getProperty('TELEGRAM_CHAT_ID_AZUL')) return props.getProperty('TELEGRAM_CHAT_ID_AZUL');
  if (s.indexOf('morada') !== -1 && props.getProperty('TELEGRAM_CHAT_ID_MORADA')) return props.getProperty('TELEGRAM_CHAT_ID_MORADA');
  return props.getProperty('TELEGRAM_CHAT_ID_FUCSIA') || '';
}

function handleTelegramWebhook_(ss, update) {
  const msg = update.message;
  if (!msg || !msg.chat || !msg.from) return;
  const chatId = msg.chat.id;
  const chatType = msg.chat.type;
  const text = String(msg.text || '').trim();

  if (text.indexOf('/chatid') === 0) {
    tgApi_('sendMessage', {
      chat_id: chatId,
      text: 'CHAT_ID de este grupo: ' + chatId
    });
    return;
  }

  if (chatType !== 'private') return;

  let code = '';
  const startMatch = text.match(/^\/start(?:@\w+)?\s+([A-Za-z0-9_-]+)/);
  const rawMatch = text.match(/^(RCC-[A-Z0-9]{4,10})$/i);
  if (startMatch) code = String(startMatch[1]).trim().toUpperCase();
  else if (rawMatch) code = String(rawMatch[1]).trim().toUpperCase();

  if (!code) {
    tgApi_('sendMessage', {
      chat_id: chatId,
      text: 'Hola! Para recibir tu enlace personal al grupo de tu sede, envíame tu código de Pase mensual (ejemplo: RCC-AB12C) o entra desde el botón en retocreativofest.com/club/'
    });
    return;
  }

  const sheet = ss.getSheetByName('Ventas');
  if (!sheet) return;
  ensureTelegramCols_(sheet);
  const rows = sheetToObjects(sheet);
  const venta = rows.find((v) => String(v.codigo_qr_asignado || '').trim().toUpperCase() === code);

  if (!venta) {
    tgApi_('sendMessage', {
      chat_id: chatId,
      text: 'No encontramos una inscripción con el código ' + code + '. Verifica que esté bien escrito.'
    });
    return;
  }

  if (String(venta.estado_pago || '').toLowerCase() !== 'verificado') {
    tgApi_('sendMessage', {
      chat_id: chatId,
      text: 'Tu pago (' + code + ') aún está en verificación. Intenta nuevamente apenas aparezca como Pago verificado en la web.'
    });
    return;
  }

  if (String(venta.tipo_ticket || '').toLowerCase() !== 'pase_mensual') {
    tgApi_('sendMessage', {
      chat_id: chatId,
      text: 'El chat privado de Telegram es un beneficio exclusivo del Pase mensual ($30). Tu ticket actual es de un encuentro.'
    });
    return;
  }

  const groupId = getTelegramChatIdForClub_(venta.sede || 'fucsia');
  if (!groupId) {
    tgApi_('sendMessage', {
      chat_id: chatId,
      text: 'El grupo de tu sede aún está terminando de configurarse. Escríbenos por el canal oficial para darte acceso.'
    });
    return;
  }

  const now = Date.now();
  let venceIso = String(venta.telegram_vence || '').trim();
  if (!venceIso || isNaN(Date.parse(venceIso))) {
    venceIso = new Date(now + 30 * 24 * 3600 * 1000).toISOString();
  }
  if (now > Date.parse(venceIso)) {
    tgApi_('sendMessage', {
      chat_id: chatId,
      text: 'Tu acceso de 30 días del código ' + code + ' ya venció. Renueva tu Pase mensual en retocreativofest.com/club/ para volver a entrar.'
    });
    return;
  }

  const existingTgId = String(venta.telegram_user_id || '').trim();
  if (existingTgId && existingTgId !== String(msg.from.id)) {
    tgApi_('sendMessage', {
      chat_id: chatId,
      text: 'Este código (' + code + ') ya está vinculado a otra cuenta de Telegram. Si cambiaste de cuenta, escríbele a Coordinación.'
    });
    return;
  }

  const inv = tgApi_('createChatInviteLink', {
    chat_id: groupId,
    name: code + ' · ' + String(venta.nombre || '').slice(0, 20),
    member_limit: 1,
    expire_date: Math.floor(now / 1000) + 3600
  });

  if (!inv || !inv.ok || !inv.result || !inv.result.invite_link) {
    tgApi_('sendMessage', {
      chat_id: chatId,
      text: 'No pude generar tu enlace en este momento. Verifica que el bot sea Administrador con permiso "Invitar usuarios mediante enlace".'
    });
    return;
  }

  sheet.getRange(venta._row, 22, 1, 3).setValues([[String(msg.from.id), venceIso, 'activo']]);
  const venceFecha = venceIso.slice(0, 10).split('-').reverse().join('/');
  tgApi_('sendMessage', {
    chat_id: chatId,
    text: 'Aquí tienes tu enlace personal (1 solo uso, vence en 1 hora) para entrar al grupo privado de tu sede:\n\n' +
      inv.result.invite_link +
      '\n\nTu acceso al chat estará activo hasta el ' + venceFecha + ' (no compartas este enlace).'
  });
}

function limpiarVencidosTelegram() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName('Ventas');
  if (!sheet) return;
  ensureTelegramCols_(sheet);
  const rows = sheetToObjects(sheet);
  const now = Date.now();

  rows.forEach((v) => {
    const estado = String(v.telegram_estado || '').trim().toLowerCase();
    const tgUserId = String(v.telegram_user_id || '').trim();
    const venceMs = Date.parse(String(v.telegram_vence || '').trim());
    if (estado !== 'activo' || !tgUserId || isNaN(venceMs) || now <= venceMs) return;

    const email = String(v.correo || '').trim().toLowerCase();
    const renewed = rows.some((o) => {
      if (o._row === v._row) return false;
      if (String(o.estado_pago || '').toLowerCase() !== 'verificado') return false;
      if (String(o.tipo_ticket || '').toLowerCase() !== 'pase_mensual') return false;
      const samePerson = String(o.telegram_user_id || '').trim() === tgUserId ||
        (email && String(o.correo || '').trim().toLowerCase() === email);
      if (!samePerson) return false;
      const oVence = Date.parse(String(o.telegram_vence || '').trim());
      return (!isNaN(oVence) && oVence > now) || String(o.telegram_estado || '').trim() === '';
    });

    if (renewed) {
      sheet.getRange(v._row, 24).setValue('renovado');
      return;
    }

    const groupId = getTelegramChatIdForClub_(v.sede || 'fucsia');
    if (!groupId) return;
    tgApi_('banChatMember', { chat_id: groupId, user_id: Number(tgUserId) });
    tgApi_('unbanChatMember', { chat_id: groupId, user_id: Number(tgUserId), only_if_banned: true });
    tgApi_('sendMessage', {
      chat_id: Number(tgUserId),
      text: 'Tu Pase mensual del Reto Creativo Club llegó al cierre de sus 30 días, por lo que tu acceso al grupo privado se pausó. Cuando renueves en retocreativofest.com/club/ podrás volver a entrar de inmediato.'
    });
    sheet.getRange(v._row, 24).setValue('retirado');
  });
}

function procesarMensajesTelegram() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return;
  try {
    const props = PropertiesService.getScriptProperties();
    const lastId = Number(props.getProperty('TELEGRAM_LAST_UPDATE_ID') || 0);
    const res = tgApi_('getUpdates', {
      offset: lastId ? (lastId + 1) : 0,
      timeout: 0,
      limit: 30,
      allowed_updates: ['message']
    });
    if (!res || !res.ok || !Array.isArray(res.result) || !res.result.length) return;
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const maxId = res.result[res.result.length - 1].update_id;
    props.setProperty('TELEGRAM_LAST_UPDATE_ID', String(maxId));
    res.result.forEach((u) => {
      try { handleTelegramWebhook_(ss, u); } catch (err) {}
    });
  } finally {
    lock.releaseLock();
  }
}

function activarBotTelegram() {
  const props = PropertiesService.getScriptProperties();
  const token = props.getProperty('TELEGRAM_BOT_TOKEN');
  if (!token) throw new Error('Primero agrega TELEGRAM_BOT_TOKEN en Configuración del proyecto > Propiedades del script.');
  const me = tgApi_('getMe', {});
  if (!me || !me.ok || !me.result) throw new Error('Token inválido: ' + JSON.stringify(me));
  props.setProperty('TELEGRAM_BOT_USERNAME', me.result.username || '');

  // Apps Script siempre devuelve 302 en doPost y Telegram no sigue redirecciones 302.
  // Por eso eliminamos el webhook y usamos getUpdates cada 1 minuto (100% confiable y $0).
  tgApi_('deleteWebhook', { drop_pending_updates: false });

  const triggers = ScriptApp.getProjectTriggers();
  triggers.filter((t) => t.getHandlerFunction() === 'procesarMensajesTelegram').forEach((t) => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('procesarMensajesTelegram').timeBased().everyMinutes(5).create();
  const hasCleaner = triggers.some((t) => t.getHandlerFunction() === 'limpiarVencidosTelegram');
  if (!hasCleaner) {
    ScriptApp.newTrigger('limpiarVencidosTelegram').timeBased().everyDays(1).atHour(9).create();
  }

  procesarMensajesTelegram();
  return { ok: true, bot: '@' + me.result.username, mode: 'polling_5min', triggerDiario: true };
}