import { buildSedeName, slugifySede } from './curriculum.js';

const STORAGE_KEY = 'rcc_embajadores_state_v5';

export const COORDINATION_PIN = '2026';
export const MIN_PARTICIPANTS = 8;

export const LOCAL_CONSUMPTION = {
  un_encuentro: 5,
  pase_mensual: 2,
  pase_mensual_stefany: 2.5
};

export function isStefanyAmbassador(profile) {
  const email = String(profile?.email || '').trim().toLowerCase();
  const name = String(profile?.name || '').trim().toLowerCase();
  const venue = String(profile?.defaultVenue || '').trim().toLowerCase();
  return /stefany|mentemilenial|retocreativofest|retocreativoclub/.test(email)
    || /stefany|mente\s*milenial/.test(name)
    || /neo\s*caf/.test(venue);
}

export function getMonthlyLocalRate(profile) {
  return isStefanyAmbassador(profile)
    ? LOCAL_CONSUMPTION.pase_mensual_stefany
    : LOCAL_CONSUMPTION.pase_mensual;
}

function createInitialState() {
  return {
    profile: {
      name: '',
      email: '',
      regionId: 'fucsia',
      city: 'Caracas',
      zone: 'Chacao',
      sedeAdjective: 'Creativa',
      defaultVenue: 'Neo Café',
      defaultAddress: 'C.C. San Ignacio, Chacao, Caracas',
      defaultTimeStart: '17:30',
      defaultTimeEnd: '19:30',
      pagoMovil: {
        bank: '0172 - Bancamiga',
        idNumber: '',
        phone: '',
        holder: ''
      },
      localPaymentInfo: {
        manager: '',
        bank: '0172 - Bancamiga',
        rif: '',
        pmPhone: '',
        waPhone: '',
        receiptEmail: ''
      },
      rifFile: {
        name: '',
        dataUrl: '',
        uploadedAt: null
      },
      isRegional: false,
      registered: false,
      ticketPrices: {
        un_encuentro: 15,
        pase_mensual: 10
      }
    },
    encounters: [
      {
        id: '2027-01-13',
        title: 'Acrílicos y color expresivo · S1',
        monthKey: 'ene',
        sessionIndex: 0,
        date: '2027-01-13',
        timeStart: '17:30',
        timeEnd: '19:30',
        venue: 'Neo Café',
        address: 'C.C. San Ignacio, Chacao, Caracas',
        managerName: 'Neo Café',
        observations: '',
        conformity: 'conforme',
        practicesReady: false,
        localReportDelivered: false,
        reportSubmitted: false,
        reportSubmittedAt: null,
        reportPhotoDataUrl: null,
        localPayment: {
          status: 'pending',
          date: '',
          method: '',
          reference: ''
        }
      },
      {
        id: '2027-01-20',
        title: 'Acrílicos y color expresivo · S2',
        monthKey: 'ene',
        sessionIndex: 1,
        date: '2027-01-20',
        timeStart: '17:30',
        timeEnd: '19:30',
        venue: 'Neo Café',
        address: 'C.C. San Ignacio, Chacao, Caracas',
        managerName: 'Neo Café',
        observations: '',
        conformity: 'conforme',
        practicesReady: false,
        localReportDelivered: false,
        reportSubmitted: false,
        reportSubmittedAt: null,
        reportPhotoDataUrl: null,
        localPayment: {
          status: 'pending',
          date: '',
          method: '',
          reference: ''
        }
      },
      {
        id: '2027-01-27',
        title: 'Acrílicos y color expresivo · S3',
        monthKey: 'ene',
        sessionIndex: 2,
        date: '2027-01-27',
        timeStart: '17:30',
        timeEnd: '19:30',
        venue: 'Neo Café',
        address: 'C.C. San Ignacio, Chacao, Caracas',
        managerName: 'Neo Café',
        observations: '',
        conformity: 'conforme',
        practicesReady: false,
        localReportDelivered: false,
        reportSubmitted: false,
        reportSubmittedAt: null,
        reportPhotoDataUrl: null,
        localPayment: {
          status: 'pending',
          date: '',
          method: '',
          reference: ''
        }
      }
    ],
    registrations: []
  };
}

const EN_MONTHS = {
  jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06',
  jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12'
};

export function normalizeEncounterId(raw) {
  if (raw instanceof Date && !isNaN(raw.getTime())) {
    const y = raw.getFullYear();
    const m = String(raw.getMonth() + 1).padStart(2, '0');
    const d = String(raw.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  const s = String(raw || '').trim();
  if (!s) return '';
  const isoMatch = s.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
  const dmyMatch = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (dmyMatch) {
    return `${dmyMatch[3]}-${dmyMatch[2].padStart(2, '0')}-${dmyMatch[1].padStart(2, '0')}`;
  }
  const enMatch = s.match(/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+(\d{1,2}),?\s+(\d{4})\b/i);
  if (enMatch) {
    const mm = EN_MONTHS[enMatch[1].slice(0, 3).toLowerCase()];
    const dd = String(enMatch[2]).padStart(2, '0');
    return `${enMatch[3]}-${mm}-${dd}`;
  }
  return s;
}

export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const initial = createInitialState();
      saveState(initial);
      return initial;
    }
    const parsed = JSON.parse(raw);
    if (parsed && Array.isArray(parsed.encounters)) {
      parsed.encounters = parsed.encounters.map((enc) => ({
        ...enc,
        id: normalizeEncounterId(enc.id) || enc.id,
        date: normalizeEncounterId(enc.date) || enc.date
      }));
    }
    if (parsed && Array.isArray(parsed.registrations)) {
      parsed.registrations = parsed.registrations.map((reg) => ({
        ...reg,
        encounterId: normalizeEncounterId(reg.encounterId) || reg.encounterId
      }));
    }
    return parsed;
  } catch {
    const initial = createInitialState();
    saveState(initial);
    return initial;
  }
}

export function saveState(state) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

export function resetDemoState() {
  const initial = createInitialState();
  saveState(initial);
  return initial;
}

export function getCommissionRate(profile) {
  return profile.isRegional ? 0.40 : 0.35;
}

export function getProfileSedeName(profile) {
  return buildSedeName(profile.regionId, profile.sedeAdjective);
}

export function getProfileSedeSlug(profile) {
  return slugifySede(getProfileSedeName(profile));
}

export function isEncounterUnlocked(encounter) {
  return Boolean(encounter?.reportSubmitted && encounter?.localReportDelivered);
}

export function getEncounterRegistrations(state, encounterOrId) {
  const encObj = typeof encounterOrId === 'object' && encounterOrId !== null
    ? encounterOrId
    : (state.encounters || []).find((e) =>
        normalizeEncounterId(e.id) === normalizeEncounterId(encounterOrId)
        || normalizeEncounterId(e.date) === normalizeEncounterId(encounterOrId)
      );
  const matchKeys = new Set();
  if (typeof encounterOrId === 'string') {
    const n = normalizeEncounterId(encounterOrId);
    if (n) matchKeys.add(n);
    if (encounterOrId.trim()) matchKeys.add(encounterOrId.trim());
  }
  if (encObj) {
    const nid = normalizeEncounterId(encObj.id);
    const ndate = normalizeEncounterId(encObj.date);
    if (nid) matchKeys.add(nid);
    if (ndate) matchKeys.add(ndate);
  }
  return (state.registrations || []).filter((r) => {
    const rn = normalizeEncounterId(r.encounterId);
    return matchKeys.has(rn) || matchKeys.has(String(r.encounterId || '').trim());
  });
}

export function calculateEncounterFinance(state, encounterId) {
  const regs = getEncounterRegistrations(state, encounterId);
  const scannedRegs = regs.filter((r) => r.scanned);

  const singleScanned = scannedRegs.filter((r) => r.ticketType === 'un_encuentro').length;
  const monthlyScanned = scannedRegs.filter((r) => r.ticketType === 'pase_mensual').length;

  const singleConfirmed = regs.filter((r) => r.ticketType === 'un_encuentro').length;
  const monthlyConfirmed = regs.filter((r) => r.ticketType === 'pase_mensual').length;

  const monthlyLocalRate = getMonthlyLocalRate(state.profile);
  const singleLocalTotal = singleScanned * LOCAL_CONSUMPTION.un_encuentro;
  const monthlyLocalTotal = monthlyScanned * monthlyLocalRate;
  const localPayTotal = singleLocalTotal + monthlyLocalTotal;

  const confirmedSingleLocalTotal = singleConfirmed * LOCAL_CONSUMPTION.un_encuentro;
  const confirmedMonthlyLocalTotal = monthlyConfirmed * monthlyLocalRate;
  const confirmedLocalPayTotal = confirmedSingleLocalTotal + confirmedMonthlyLocalTotal;

  const singleGross = singleScanned * Number(state.profile.ticketPrices.un_encuentro || 0);
  const monthlyGross = monthlyScanned * Number(state.profile.ticketPrices.pase_mensual || 0);
  const grossTotal = singleGross + monthlyGross;

  const netAfterLocal = Math.max(0, grossTotal - localPayTotal);
  const rate = getCommissionRate(state.profile);
  const ambassadorUsd = netAfterLocal * rate;

  return {
    totalConfirmed: regs.length,
    totalScanned: scannedRegs.length,
    singleScanned,
    monthlyScanned,
    singleConfirmed,
    monthlyConfirmed,
    singleLocalTotal,
    monthlyLocalTotal,
    confirmedSingleLocalTotal,
    confirmedMonthlyLocalTotal,
    confirmedLocalPayTotal,
    monthlyLocalRate,
    localPayTotal,
    grossTotal,
    netAfterLocal,
    rate,
    ambassadorUsd
  };
}

export function calculateMonthlyTotals(state) {
  const now = new Date();
  const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

  let availableUsd = 0;
  let blockedUsd = 0;
  let totalQr = 0;
  let totalLocalUsd = 0;
  let encountersWithAttendance = 0;

  for (const enc of state.encounters) {
    if (!enc.date.startsWith(ym)) continue;
    const fin = calculateEncounterFinance(state, enc.id);
    if (fin.totalScanned > 0) encountersWithAttendance += 1;
    if (isEncounterUnlocked(enc)) {
      availableUsd += fin.ambassadorUsd;
    } else {
      blockedUsd += fin.ambassadorUsd;
    }
    totalQr += fin.totalScanned;
    totalLocalUsd += fin.localPayTotal;
  }

  return {
    monthKey: ym,
    availableUsd,
    blockedUsd,
    totalUsd: availableUsd + blockedUsd,
    totalQr,
    totalLocalUsd,
    encountersWithAttendance
  };
}

export function get72hWindowStatus(encounter) {
  const startIso = `${encounter.date}T${encounter.timeStart || '15:00'}:00`;
  const startMs = new Date(startIso).getTime();
  const nowMs = Date.now();
  const diffHours = (startMs - nowMs) / 3600000;

  if (diffHours < -4) {
    return {
      status: 'finished',
      label: 'Encuentro finalizado',
      pillClass: 'status-pill--done',
      canViewRealtime: true,
      hoursLeft: diffHours
    };
  }
  if (diffHours <= 72) {
    const hrs = Math.max(0, Math.round(diffHours));
    return {
      status: 'active_72h',
      label: diffHours <= 0 ? 'Encuentro en curso' : `Ventana 72h activa (${hrs}h)`,
      pillClass: 'status-pill--active',
      canViewRealtime: true,
      hoursLeft: diffHours
    };
  }
  const hrsUntilWindow = Math.round(diffHours - 72);
  return {
    status: 'before_72h',
    label: `Se abre en ${hrsUntilWindow}h (72h antes)`,
    pillClass: 'status-pill--warn',
    canViewRealtime: false,
    hoursLeft: diffHours
  };
}

export function getMinParticipantsAlert(state, encounter) {
  const win = get72hWindowStatus(encounter);
  const confirmed = state.registrations.filter((r) => r.encounterId === encounter.id).length;
  const missing = Math.max(0, MIN_PARTICIPANTS - confirmed);
  const pct = Math.min(100, Math.round((confirmed / MIN_PARTICIPANTS) * 100));

  if (win.status === 'finished') {
    return { level: 'none', confirmed, missing, pct, hoursLeft: win.hoursLeft };
  }
  if (confirmed >= MIN_PARTICIPANTS) {
    return {
      level: 'ok',
      title: `Mínimo de ${MIN_PARTICIPANTS} participantes alcanzado`,
      desc: `Tienes ${confirmed} inscritos confirmados. Recuerda escanear sus QR presencialmente al llegar al local.`,
      pill: 'Quórum OK',
      confirmed,
      missing: 0,
      pct: 100,
      hoursLeft: win.hoursLeft
    };
  }
  if (win.hoursLeft <= 24) {
    const hrs = Math.max(0, Math.round(win.hoursLeft));
    return {
      level: 'urgent',
      title: `Urgente: faltan ${missing} inscritos y quedan ${hrs}h`,
      desc: `Llevas ${confirmed}/${MIN_PARTICIPANTS} participantes mínimos para "${encounter.title}". Envía tu link ahora para completar el grupo.`,
      pill: `Faltan ${hrs}h`,
      confirmed,
      missing,
      pct,
      hoursLeft: win.hoursLeft
    };
  }
  if (win.hoursLeft <= 72) {
    const hrs = Math.max(0, Math.round(win.hoursLeft));
    return {
      level: 'warn',
      title: `Faltan ${missing} inscritos para el mínimo (${MIN_PARTICIPANTS})`,
      desc: `Tu encuentro es en ${hrs} horas y llevas ${confirmed}/${MIN_PARTICIPANTS} confirmados. Comparte tu link personalizado.`,
      pill: `Faltan ${hrs}h`,
      confirmed,
      missing,
      pct,
      hoursLeft: win.hoursLeft
    };
  }
  return {
    level: 'info',
    title: `Meta de quórum: ${confirmed}/${MIN_PARTICIPANTS} participantes`,
    desc: `Aún faltan ${missing} inscritos para asegurar el mínimo de ${MIN_PARTICIPANTS}.`,
    pill: 'En convocatoria',
    confirmed,
    missing,
    pct,
    hoursLeft: win.hoursLeft
  };
}

export function buildPersonalLink(profile, encounterId) {
  const params = new URLSearchParams({
    sede: getProfileSedeSlug(profile),
    encuentro: encounterId || ''
  });
  return `https://retocreativofest.com/club/?${params.toString()}#sedes`;
}

export function formatDateES(isoDate) {
  if (!isoDate) return '';
  const [y, m, d] = isoDate.split('-');
  return `${d}/${m}/${y}`;
}

export function formatTime12h(hhmm) {
  if (!hhmm) return '';
  const [hStr, mStr] = hhmm.split(':');
  let h = Number(hStr);
  const ampm = h >= 12 ? 'p. m.' : 'a. m.';
  h = h % 12 || 12;
  return `${h}:${mStr} ${ampm}`;
}

/**
 * A partir del día 10 de cada mes, recuerda al embajador confirmar las 3 nuevas fechas
 * del siguiente mes si aún no las ha cargado.
 */
export function getNextMonthDatesAlert(state) {
  const now = new Date();
  if (now.getDate() < 10) {
    return { show: false };
  }

  const nextMonthDate = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  const nextYm = `${nextMonthDate.getFullYear()}-${String(nextMonthDate.getMonth() + 1).padStart(2, '0')}`;
  const monthNames = [
    'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
    'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
  ];
  const nextMonthName = monthNames[nextMonthDate.getMonth()];
  const loadedCount = state.encounters.filter((e) => String(e.date || '').startsWith(nextYm)).length;

  if (loadedCount >= 3) {
    return { show: false };
  }

  return {
    show: true,
    loadedCount,
    missing: 3 - loadedCount,
    nextYm,
    nextMonthName
  };
}