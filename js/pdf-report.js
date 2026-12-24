import {
  calculateEncounterFinance,
  getEncounterRegistrations,
  LOCAL_CONSUMPTION,
  getProfileSedeName,
  formatDateES,
  formatTime12h
} from './store.js';

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatMoneyComma(num) {
  return Number(num || 0).toFixed(2).replace('.', ',');
}

export function buildLocalReportHtml(state, encounter) {
  const fin = calculateEncounterFinance(state, encounter.id);
  const regs = getEncounterRegistrations(state, encounter);
  const isEstimate = fin.totalScanned === 0 && fin.totalConfirmed > 0;
  const showSingleQty = isEstimate ? fin.singleConfirmed : fin.singleScanned;
  const showMonthlyQty = isEstimate ? fin.monthlyConfirmed : fin.monthlyScanned;
  const showSingleLocal = isEstimate ? fin.confirmedSingleLocalTotal : fin.singleLocalTotal;
  const showMonthlyLocal = isEstimate ? fin.confirmedMonthlyLocalTotal : fin.monthlyLocalTotal;
  const showTotalQty = isEstimate ? fin.totalConfirmed : fin.totalScanned;
  const showTotalLocal = isEstimate ? fin.confirmedLocalPayTotal : fin.localPayTotal;

  const dateStr = formatDateES(encounter.date);
  const scheduleStr = `${formatTime12h(encounter.timeStart)} a ${formatTime12h(encounter.timeEnd)}`;
  const isConforme = encounter.conformity !== 'observaciones';
  const sedeName = getProfileSedeName(state.profile);
  const pay = encounter.localPayment || {};
  const isSynced = pay.status === 'synced';
  const singlePrice = Number(state.profile?.ticketPrices?.un_encuentro || 15);
  const monthlyPrice = Number(state.profile?.ticketPrices?.pase_mensual || 10);

  const detailRowsHtml = regs.length
    ? regs.map((reg, idx) => {
        const isSingle = reg.ticketType === 'un_encuentro';
        const paidLabel = isSingle
          ? `$${formatMoneyComma(singlePrice)} · Un encuentro`
          : `$${formatMoneyComma(monthlyPrice)} · Pase mensual`;
        const localCredit = isSingle
          ? LOCAL_CONSUMPTION.un_encuentro
          : Number(fin.monthlyLocalRate ?? 2);
        const statusLabel = reg.scanned ? 'QR Escaneado' : 'Confirmado';
        return `
          <tr>
            <td style="text-align:center;">${idx + 1}</td>
            <td><strong>${escapeHtml(reg.name || 'Participante')}</strong></td>
            <td style="font-family:monospace;font-size:11px;">${escapeHtml(reg.qrCode || '—')}</td>
            <td>${paidLabel}</td>
            <td><strong>$${formatMoneyComma(localCredit)}</strong></td>
            <td>${statusLabel}</td>
          </tr>
        `;
      }).join('')
    : `
      <tr>
        <td colspan="6" style="text-align:center;color:#6B7280;padding:10px;">
          Aún no hay participantes verificados para esta fecha.
        </td>
      </tr>
    `;

  return `
    <div class="pdf-sheet">
      <div class="pdf-header">
        <div class="pdf-header__pill">Reto Creativo Club · Para el local aliado</div>
        <h1>INFORME DEL ENCUENTRO</h1>
        <p>
          El embajador lo entrega al local el mismo día, al terminar el encuentro.<br />
          Todo sale de la app del embajador: quién vino y cuánto consumo le paga el Club al local.
        </p>
      </div>

      <div class="pdf-body">
        <section class="pdf-section">
          <div class="pdf-section__title">
            <span class="pdf-num">1</span>
            <span>DATOS DEL ENCUENTRO</span>
          </div>
          <div class="pdf-grid-3">
            <div>
              <div class="pdf-field-label">FECHA</div>
              <div class="pdf-field-box">${escapeHtml(dateStr)}</div>
            </div>
            <div>
              <div class="pdf-field-label">HORARIO</div>
              <div class="pdf-field-box">${escapeHtml(scheduleStr)}</div>
            </div>
            <div>
              <div class="pdf-field-label">LOCAL ALIADO</div>
              <div class="pdf-field-box">${escapeHtml(encounter.venue)}</div>
            </div>
          </div>
          <div class="pdf-grid-2">
            <div>
              <div class="pdf-field-label">EMBAJADOR · SEDE</div>
              <div class="pdf-field-box">${escapeHtml(state.profile.name)} (${escapeHtml(sedeName)})</div>
            </div>
            <div>
              <div class="pdf-field-label">ENCARGADO DEL LOCAL</div>
              <div class="pdf-field-box">${escapeHtml(encounter.managerName || '________________________')}</div>
            </div>
          </div>
        </section>

        <section class="pdf-section">
          <div class="pdf-section__title">
            <span class="pdf-num">2</span>
            <span>ASISTENTES REGISTRADOS EN LA APP</span>
          </div>
          ${isEstimate ? `<div class="pdf-estimate-banner"><strong>Estimación previa por inscritos confirmados</strong> · Aún no se han escaneado QR en puerta; el total final puede ajustarse el día del encuentro.</div>` : ''}
          <table class="pdf-table">
            <thead>
              <tr>
                <th>Ticket</th>
                <th>Consumo incluido por persona</th>
                <th>${isEstimate ? 'Confirmados' : 'QR escaneados'}</th>
                <th>Consumo a pagar ($)</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>
                  <strong>Un encuentro</strong><br />
                  <small>Para una sola fecha</small>
                </td>
                <td><strong>5 $</strong></td>
                <td><span class="pdf-cell-box">${showSingleQty}</span></td>
                <td><span class="pdf-cell-box">${formatMoneyComma(showSingleLocal)}</span></td>
              </tr>
              <tr>
                <td>
                  <strong>Pase mensual</strong><br />
                  <small>Cada encuentro del pase de 3</small>
                </td>
                <td><strong>${String(fin.monthlyLocalRate ?? 2).replace('.', ',')} $</strong></td>
                <td><span class="pdf-cell-box">${showMonthlyQty}</span></td>
                <td><span class="pdf-cell-box">${formatMoneyComma(showMonthlyLocal)}</span></td>
              </tr>
              <tr class="pdf-total-row">
                <td><strong>Total</strong></td>
                <td></td>
                <td><span class="pdf-cell-box">${showTotalQty}</span></td>
                <td><span class="pdf-cell-box">${formatMoneyComma(showTotalLocal)}</span></td>
              </tr>
            </tbody>
          </table>

          <div class="pdf-field-label" style="margin-top:10px;">DETALLE PARA VERIFICACIÓN EN LOCAL (SIN TELÉFONOS NI CORREOS)</div>
          <table class="pdf-table pdf-detail-table">
            <thead>
              <tr>
                <th style="width:28px;">#</th>
                <th>Participante</th>
                <th>Código QR</th>
                <th>Pagó (Ticket)</th>
                <th>Consumo disponible en local</th>
                <th>Estado</th>
              </tr>
            </thead>
            <tbody>
              ${detailRowsHtml}
            </tbody>
          </table>
          <p class="pdf-privacy-note">
            El local usa esta lista para validar cuánto consumo incluye cada participante según su ticket. No incluye teléfonos, correos ni datos personales sensibles.
          </p>
        </section>

        <section class="pdf-section">
          <div class="pdf-section__title">
            <span class="pdf-num">3</span>
            <span>PAGO AL LOCAL</span>
          </div>
          <div class="pdf-pay-row">
            <div>
              <strong>${isEstimate ? 'Estimación previa a pagar al local' : 'El Club le paga al local'}</strong><br />
              <small>${isEstimate ? 'Basado en inscritos confirmados (para locales que solicitan pago previo).' : 'El total de la sección 2. Es el consumo incluido en los tickets, que el Club guarda hasta el encuentro.'}</small>
            </div>
            <div class="pdf-pay-total">${formatMoneyComma(showTotalLocal)}</div>
          </div>
          <p class="pdf-privacy-note" style="margin: 0 0 8px;">
            Si un asistente pide algo más del menú, lo paga él directamente al local. Eso no entra en este informe.
          </p>
          <div class="pdf-grid-3">
            <div>
              <div class="pdf-field-label">FECHA DEL PAGO (LA LLENA EL CLUB)</div>
              <div class="pdf-field-box">${isSynced ? escapeHtml(pay.date) : ''}</div>
            </div>
            <div>
              <div class="pdf-field-label">MÉTODO</div>
              <div class="pdf-field-box">${isSynced ? escapeHtml(pay.method) : ''}</div>
            </div>
            <div>
              <div class="pdf-field-label">REFERENCIA</div>
              <div class="pdf-field-box">${isSynced ? escapeHtml(pay.reference) : ''}</div>
            </div>
          </div>
        </section>

        <section class="pdf-section">
          <div class="pdf-section__title">
            <span class="pdf-num">4</span>
            <span>CONFIRMACIÓN</span>
          </div>
          <div class="pdf-field-label">OBSERVACIONES DEL LOCAL O DEL EMBAJADOR (OPCIONAL)</div>
          <div class="pdf-obs-box">${escapeHtml(encounter.observations || 'Sin observaciones adicionales.')}</div>
          <div class="pdf-sign-grid">
            <div class="pdf-sign-box">
              <strong>EMBAJADOR DEL CLUB</strong>
              <div class="pdf-sign-line">Firma</div>
            </div>
            <div class="pdf-sign-box">
              <strong>ENCARGADO DEL LOCAL</strong>
              <div class="pdf-sign-line">Firma y sello</div>
              <div class="pdf-checks">
                <span>${isConforme ? '☑' : '☐'} Conforme</span>
                <span>${!isConforme ? '☑' : '☐'} Con observaciones</span>
              </div>
            </div>
          </div>
        </section>
      </div>

      <div class="pdf-footer">
        <strong>Reto Creativo Club · Reto Creativo Fest</strong> · Dudas sobre este informe o el pago: retocreativofest@gmail.com<br />
        El local guarda una copia y el embajador envía otra al equipo del Club el mismo día.
      </div>
      <div class="pdf-colorbar">
        <span></span><span></span><span></span><span></span>
      </div>
    </div>
  `;
}

export async function downloadLocalReportPdf(state, encounter) {
  const html = buildLocalReportHtml(state, encounter);
  const filename = `Informe_Encuentro_${encounter.date}_${(encounter.venue || 'Local').replace(/\s+/g, '_')}.pdf`;

  if (typeof window.html2pdf !== 'undefined') {
    const wrapper = document.createElement('div');
    wrapper.innerHTML = html;
    const sheet = wrapper.firstElementChild;
    await window.html2pdf()
      .set({
        margin: [6, 6, 6, 6],
        filename,
        image: { type: 'jpeg', quality: 0.98 },
        html2canvas: { scale: 2, useCORS: true },
        jsPDF: { unit: 'mm', format: 'letter', orientation: 'portrait' }
      })
      .from(sheet)
      .save();
    return;
  }

  printLocalReport(state, encounter);
}

export function printLocalReport(state, encounter) {
  const mount = document.getElementById('pdf-print-mount');
  mount.innerHTML = buildLocalReportHtml(state, encounter);
  window.print();
}
