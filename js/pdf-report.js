import {
  calculateEncounterFinance,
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
  const dateStr = formatDateES(encounter.date);
  const scheduleStr = `${formatTime12h(encounter.timeStart)} a ${formatTime12h(encounter.timeEnd)}`;
  const isConforme = encounter.conformity !== 'observaciones';
  const sedeName = getProfileSedeName(state.profile);
  const pay = encounter.localPayment || {};
  const isSynced = pay.status === 'synced';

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
          <table class="pdf-table">
            <thead>
              <tr>
                <th>Ticket</th>
                <th>Consumo incluido por persona</th>
                <th>QR escaneados</th>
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
                <td><span class="pdf-cell-box">${fin.singleScanned}</span></td>
                <td><span class="pdf-cell-box">${formatMoneyComma(fin.singleLocalTotal)}</span></td>
              </tr>
              <tr>
                <td>
                  <strong>Pase mensual</strong><br />
                  <small>Cada encuentro del pase de 3</small>
                </td>
                <td><strong>${String(fin.monthlyLocalRate ?? 2).replace('.', ',')} $</strong></td>
                <td><span class="pdf-cell-box">${fin.monthlyScanned}</span></td>
                <td><span class="pdf-cell-box">${formatMoneyComma(fin.monthlyLocalTotal)}</span></td>
              </tr>
              <tr class="pdf-total-row">
                <td><strong>Total</strong></td>
                <td></td>
                <td><span class="pdf-cell-box">${fin.totalScanned}</span></td>
                <td><span class="pdf-cell-box">${formatMoneyComma(fin.localPayTotal)}</span></td>
              </tr>
            </tbody>
          </table>
          <p class="pdf-privacy-note">
            Solo cuentan los QR escaneados en la app durante el encuentro. Sin nombres, edades ni datos de los asistentes.
          </p>
        </section>

        <section class="pdf-section">
          <div class="pdf-section__title">
            <span class="pdf-num">3</span>
            <span>PAGO AL LOCAL</span>
          </div>
          <div class="pdf-pay-row">
            <div>
              <strong>El Club le paga al local</strong><br />
              <small>El total de la sección 2. Es el consumo incluido en los tickets, que el Club guarda hasta el encuentro.</small>
            </div>
            <div class="pdf-pay-total">${formatMoneyComma(fin.localPayTotal)}</div>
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
