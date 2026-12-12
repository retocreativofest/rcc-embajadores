/**
 * Reto Creativo Club — Backend en Google Apps Script (Sheets + Drive)
 * 1. Crea una Hoja de Cálculo en Google Sheets.
 * 2. Abre Extensiones > Apps Script y pega este código en Code.gs.
 * 3. Ejecuta la función setup() una vez para crear las pestañas y la carpeta de Drive.
 * 4. Implementar > Nueva implementación > Aplicación web:
 *    - Ejecutar como: Yo
 *    - Quién tiene acceso: Cualquier usuario
 * 5. Copia la URL (/exec) y pégala en la app (Panel de Coordinación > Conexión Apps Script).
 */

const DRIVE_FOLDER_NAME = 'RCC_Embajadores_Archivos';
const DEFAULT_COORD_PIN = '2026';

function setup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  ensureSheet(ss, 'Configuracion', ['clave', 'valor'], [
    ['precio_un_encuentro', 15],
    ['precio_pase_mensual', 12],
    ['pin_coordinacion', DEFAULT_COORD_PIN]
  ]);
  ensureSheet(ss, 'Embajadores', [
    'id', 'email', 'nombre', 'region_id', 'ciudad', 'zona', 'adjetivo_sede',
    'local_nombre', 'local_direccion', 'hora_inicio', 'hora_fin',
    'pm_banco', 'pm_cedula', 'pm_telefono', 'pm_titular',
    'rif_nombre', 'rif_url', 'es_regional_40', 'actualizado_en'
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
  getOrCreateDriveFolder();
  return { ok: true, message: 'Hojas y carpeta de Drive listas.' };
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
  if (!base64DataUrl || base64DataUrl.indexOf('base64,') === -1) return '';
  const parts = base64DataUrl.split(',');
  const mimeMatch = parts[0].match(/data:(.*?);base64/);
  const mime = mimeMatch ? mimeMatch[1] : 'application/octet-stream';
  const bytes = Utilities.base64Decode(parts[1]);
  const blob = Utilities.newBlob(bytes, mime, filename || ('archivo_' + Date.now()));
  const folder = getOrCreateDriveFolder();
  const file = folder.createFile(blob);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return file.getUrl();
}

function jsonOut(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function sheetToObjects(sheet) {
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

function doGet(e) {
  try {
    const action = (e && e.parameter && e.parameter.action) || 'ping';
    const ss = SpreadsheetApp.getActiveSpreadsheet();

    if (action === 'ping') {
      return jsonOut({ ok: true, service: 'Reto Creativo Club API' });
    }

    if (action === 'ambassador_data') {
      const email = String(e.parameter.email || '').trim().toLowerCase();
      const cfg = getConfigMap(ss);
      const embajadores = sheetToObjects(ss.getSheetByName('Embajadores'));
      const profile = embajadores.find((x) => String(x.email).toLowerCase() === email) || null;
      const encuentros = sheetToObjects(ss.getSheetByName('Encuentros'))
        .filter((x) => !email || String(x.embajador_email).toLowerCase() === email);
      const encIds = encuentros.map((x) => x.id);
      const inscripciones = sheetToObjects(ss.getSheetByName('Inscripciones'))
        .filter((x) => encIds.indexOf(x.encuentro_id) !== -1);

      return jsonOut({
        ok: true,
        config: {
          precio_un_encuentro: Number(cfg.precio_un_encuentro || 15),
          precio_pase_mensual: Number(cfg.precio_pase_mensual || 12)
        },
        profile,
        encounters: encuentros,
        registrations: inscripciones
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
    const action = payload.action;
    const ss = SpreadsheetApp.getActiveSpreadsheet();

    if (action === 'save_profile') {
      const p = payload.profile || {};
      const sheet = ss.getSheetByName('Embajadores');
      const rows = sheetToObjects(sheet);
      const existing = rows.find((r) => String(r.email).toLowerCase() === String(p.email || '').toLowerCase());
      const rifUrl = p.rifDataUrl ? saveBase64ToDrive(p.rifDataUrl, 'RIF_' + (p.email || 'embajador') + '_' + (p.rifName || 'rif')) : (existing ? existing.rif_url : '');

      const rowData = [
        existing ? existing.id : ('emb-' + Date.now().toString(36)),
        p.email || '',
        p.name || '',
        p.regionId || 'fucsia',
        p.city || '',
        p.zone || '',
        p.sedeAdjective || '',
        p.defaultVenue || '',
        p.defaultAddress || '',
        p.defaultTimeStart || '',
        p.defaultTimeEnd || '',
        (p.pagoMovil && p.pagoMovil.bank) || '',
        (p.pagoMovil && p.pagoMovil.idNumber) || '',
        (p.pagoMovil && p.pagoMovil.phone) || '',
        (p.pagoMovil && p.pagoMovil.holder) || '',
        p.rifName || (existing ? existing.rif_nombre : ''),
        rifUrl,
        existing ? existing.es_regional_40 : false,
        new Date().toISOString()
      ];

      if (existing) {
        sheet.getRange(existing._row, 1, 1, rowData.length).setValues([rowData]);
      } else {
        sheet.appendRow(rowData);
      }
      return jsonOut({ ok: true, rifUrl });
    }

    if (action === 'save_encounter') {
      const enc = payload.encounter || {};
      const sheet = ss.getSheetByName('Encuentros');
      const rows = sheetToObjects(sheet);
      const existing = rows.find((r) => r.id === enc.id);
      const photoUrl = enc.reportPhotoDataUrl && enc.reportPhotoDataUrl.indexOf('base64,') !== -1
        ? saveBase64ToDrive(enc.reportPhotoDataUrl, 'Reporte_' + enc.id + '.jpg')
        : (existing ? existing.foto_reporte_url : '');

      const rowData = [
        enc.id,
        payload.email || '',
        enc.title || '',
        enc.monthKey || 'jun',
        Number(enc.sessionIndex || 0),
        enc.date || '',
        enc.timeStart || '',
        enc.timeEnd || '',
        enc.venue || '',
        enc.address || '',
        enc.managerName || '',
        enc.observations || '',
        enc.conformity || 'conforme',
        Boolean(enc.practicesReady),
        Boolean(enc.localReportDelivered),
        Boolean(enc.reportSubmitted),
        enc.reportSubmittedAt || '',
        photoUrl,
        existing ? existing.pago_lj_estado : ((enc.localPayment && enc.localPayment.status) || 'pending'),
        existing ? existing.pago_lj_fecha : ((enc.localPayment && enc.localPayment.date) || ''),
        existing ? existing.pago_lj_metodo : ((enc.localPayment && enc.localPayment.method) || ''),
        existing ? existing.pago_lj_ref : ((enc.localPayment && enc.localPayment.reference) || '')
      ];

      if (existing) {
        sheet.getRange(existing._row, 1, 1, rowData.length).setValues([rowData]);
      } else {
        sheet.appendRow(rowData);
      }
      return jsonOut({ ok: true, photoUrl });
    }

    if (action === 'public_signup') {
      const reg = payload.registration || {};
      const sheet = ss.getSheetByName('Inscripciones');
      sheet.appendRow([
        reg.id,
        reg.encounterId,
        payload.email || '',
        reg.name || '',
        reg.contact || '',
        reg.ticketType || 'un_encuentro',
        reg.qrCode || '',
        reg.confirmedAt || new Date().toISOString(),
        false,
        ''
      ]);
      return jsonOut({ ok: true });
    }

    if (action === 'scan_qr') {
      const sheet = ss.getSheetByName('Inscripciones');
      const rows = sheetToObjects(sheet);
      const target = rows.find((r) => r.encuentro_id === payload.encounterId && String(r.codigo_qr).toUpperCase() === String(payload.qrCode).toUpperCase());
      if (!target) return jsonOut({ ok: false, error: 'QR no encontrado' });
      sheet.getRange(target._row, 9, 1, 2).setValues([[true, new Date().toISOString()]]);
      return jsonOut({ ok: true });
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
        const enc = rows.find((r) => r.id === payload.encounterId);
        if (enc) {
          encSheet.getRange(enc._row, 19, 1, 4).setValues([[
            'synced',
            payload.localPayment.date || '',
            payload.localPayment.method || '',
            payload.localPayment.reference || ''
          ]]);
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
