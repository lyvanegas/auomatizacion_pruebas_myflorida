const MANUALLY_CONFIRMED_BOI_DOMAINS = [
  'corporateusafilings.com',
  'corporateusafiling.com',
  'corpusafilings.com',
];

const runSelect = document.querySelector('#run-select');
const searchInput = document.querySelector('#domain-search');
const statusFilter = document.querySelector('#status-filter');
const tableBody = document.querySelector('#domain-rows');
const loadState = document.querySelector('#load-state');
const refreshButton = document.querySelector('#refresh-button');
const todayBlastRows = document.querySelector('#today-blast-rows');
const todayBlastTotalsDate = document.querySelector('#today-blast-totals-date');
const blastTotalsChart = document.querySelector('#blast-totals-chart');
const matrixQualityChart = document.querySelector('#matrix-quality-chart');
const weeklyTrendChart = document.querySelector('#weekly-trend-chart');
const campaignTrendChart = document.querySelector('#campaign-trend-chart');
const campaignTrendCaption = document.querySelector('#campaign-trend-caption');
const manualCheckForm = document.querySelector('#manual-check-form');
const manualFormStatus = document.querySelector('#manual-form-status');
const manualCheckList = document.querySelector('#manual-check-list');
const weeklyRunSelect = document.querySelector('#weekly-run-select');
const weeklyDomainRows = document.querySelector('#weekly-domain-rows');
const todayMatrixTotal = document.querySelector('#today-matrix-total');
const todayMatrixDetail = document.querySelector('#today-matrix-detail');
const todayWeeklyTotal = document.querySelector('#today-weekly-total');
const todayWeeklyDetail = document.querySelector('#today-weekly-detail');
const todayBlastsTotal = document.querySelector('#today-blasts-total');
const todayBlastsDetail = document.querySelector('#today-blasts-detail');
const todayQualityTotal = document.querySelector('#today-quality-total');
const todayQualityDetail = document.querySelector('#today-quality-detail');
const BLASTS_QUERY_TIMEOUT_MS = 45000;
let dashboardData = null;
let selectedMatrix = null;

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character]);
}

function formatDate(value) {
  if (!value) return 'Fecha no disponible';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Fecha no disponible' : new Intl.DateTimeFormat('es', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

function getDashboardDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Bogota',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

function manualResultLabel(result) {
  return ({ PASSED: 'Aprobado', FAILED: 'Fallido', BLOCKED: 'Bloqueado' })[result] || 'Otro';
}

function renderManualChecks(records) {
  if (!records.length) {
    manualCheckList.innerHTML = '<p class="chart-empty">Todavía no hay pruebas manuales registradas.</p>';
    return;
  }

  manualCheckList.innerHTML = `<table class="manual-record-table">
    <thead><tr><th>Dominio</th><th>Flujo</th><th>Resultado</th><th>Fecha</th><th>Observación</th></tr></thead>
    <tbody>${records.map((record) => {
      const result = ['PASSED', 'FAILED', 'BLOCKED'].includes(record.result) ? record.result : 'BLOCKED';
      return `<tr>
        <td>${escapeHtml(record.domain)}</td>
        <td>${escapeHtml(record.formType)}</td>
        <td><span class="status-pill status-${result.toLowerCase()}">${manualResultLabel(result)}</span></td>
        <td class="manual-record-time">${escapeHtml(formatDate(record.recordedAt))}</td>
        <td>${escapeHtml(record.notes || '—')}</td>
      </tr>`;
    }).join('')}</tbody>
  </table>`;
}

async function loadManualChecks() {
  try {
    const response = await fetch('/api/manual-checks', { cache: 'no-store' });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'No fue posible cargar los registros.');
    renderManualChecks(Array.isArray(data.records) ? data.records : []);
  } catch (error) {
    manualCheckList.innerHTML = `<p class="chart-empty">${escapeHtml(error.message)}</p>`;
  }
}

manualCheckForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const submitButton = manualCheckForm.querySelector('button[type="submit"]');
  const values = Object.fromEntries(new FormData(manualCheckForm));
  submitButton.disabled = true;
  manualFormStatus.classList.remove('error');
  manualFormStatus.textContent = 'Guardando…';

  try {
    const response = await fetch('/api/manual-checks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(values),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'No fue posible guardar la prueba.');
    manualCheckForm.reset();
    manualFormStatus.textContent = 'Prueba manual guardada.';
    renderManualChecks(data.records);
  } catch (error) {
    manualFormStatus.classList.add('error');
    manualFormStatus.textContent = error.message;
  } finally {
    submitButton.disabled = false;
  }
});

function getStatus(test) {
  return test?.status || 'missing';
}

function statusLabel(status) {
  return ({
    passed: 'Aprobado',
    failed: 'Fallido',
    skipped: 'Omitido',
    missing: 'Sin resultado',
  })[status] || 'Otro';
}

function renderStatus(test) {
  const status = getStatus(test);
  const safeStatus = ['passed', 'failed', 'skipped', 'missing'].includes(status) ? status : 'other';
  const failure = status === 'failed'
    ? (test?.failure || 'No se guardó el motivo del fallo en el manifiesto.')
    : '';
  const title = failure ? ` title="${escapeHtml(failure)}"` : '';
  const reason = failure ? `<span class="failure-reason">${escapeHtml(failure)}</span>` : '';
  return `<div class="status-cell"><span class="status-pill status-${safeStatus}"${title}>${statusLabel(status)}</span>${reason}</div>`;
}

function getDomainRows() {
  const byDomain = new Map();
  for (const test of selectedMatrix?.cases || []) {
    const row = byDomain.get(test.domain) || { domain: test.domain };
    row[test.formType.toLowerCase()] = test;
    byDomain.set(test.domain, row);
  }
  return [...byDomain.values()].sort((left, right) => left.domain.localeCompare(right.domain));
}

function rowMatchesStatus(row, filter) {
  const statuses = [getStatus(row.boi), getStatus(row.renew)];
  if (filter === 'failed') return statuses.includes('failed');
  if (filter === 'passed') return statuses.includes('passed') && !statuses.includes('failed');
  if (filter === 'missing') return statuses.includes('missing');
  return true;
}

function renderRows() {
  const resultSummary = document.querySelector('#matrix-result-summary');
  if (!selectedMatrix) {
    tableBody.innerHTML = '<tr><td class="empty-row" colspan="4">No hay manifiestos de matriz disponibles. Ejecuta una matriz de dominios y actualiza.</td></tr>';
    document.querySelector('#table-count').textContent = '0 dominios';
    resultSummary.textContent = 'No hay casos evaluados.';
    return;
  }

  const search = searchInput.value.trim().toLocaleLowerCase();
  const filter = statusFilter.value;
  const visibleRows = getDomainRows().filter((row) => row.domain.toLocaleLowerCase().includes(search)
    && rowMatchesStatus(row, filter));

  if (visibleRows.length === 0) {
    tableBody.innerHTML = '<tr><td class="empty-row" colspan="4">No hay dominios que coincidan con estos filtros.</td></tr>';
  } else {
    tableBody.innerHTML = visibleRows.map((row) => {
      const tests = [row.boi, row.renew].filter(Boolean);
      const hasFailure = tests.some(({ status }) => status === 'failed');
      const allPassed = tests.length === 2 && tests.every(({ status }) => status === 'passed');
      const automationLabel = hasFailure
        ? 'Requiere diagnóstico'
        : allPassed
          ? 'Cobertura completa'
          : 'Cobertura parcial';

      return `<tr>
        <td>${escapeHtml(row.domain)}</td>
        <td>${renderStatus(row.boi)}</td>
        <td>${renderStatus(row.renew)}</td>
        <td class="automation-cell">${automationLabel}</td>
      </tr>`;
    }).join('');
  }
  document.querySelector('#table-count').textContent = `${visibleRows.length} de ${getDomainRows().length} dominios`;
  const { total, passed, failed, skipped, other } = selectedMatrix.summary;
  const pendingReview = failed ? ` · ${failed} fallidos pendientes de revisión` : '';
  const remaining = skipped + other;
  resultSummary.textContent = `${total}/${selectedMatrix.expectedCases} casos evaluados · ${passed} aprobados${pendingReview}${remaining ? ` · ${remaining} omitidos u otros` : ''}`;
}

function updateMetrics(matrix) {
  document.querySelector('#table-count').textContent = `${getDomainRows().length} dominios`;
  renderMatrixQualityChart(matrix);
}

function renderMatrixQualityChart(matrix) {
  if (!matrix) {
    matrixQualityChart.innerHTML = '<p class="chart-empty">No hay una corrida seleccionada.</p>';
    document.querySelector('#quality-chart-caption').textContent = 'Sin corrida seleccionada';
    return;
  }

  const domains = new Set((matrix.cases || []).map(({ domain }) => domain)).size;
  document.querySelector('#quality-chart-caption').textContent = `${domains} dominios evaluados`;

  const summary = matrix.summary;
  const total = summary.total || 0;
  const boi = summary.boi || { passed: 0, failed: 0 };
  const renew = summary.renew || { passed: 0, failed: 0 };
  const pending = Math.max(0, total - boi.passed - boi.failed - renew.passed - renew.failed);
  const segments = [
    { label: 'BOI aprobados', value: boi.passed, color: '#43d6a0', colorClass: 'boi-passed' },
    { label: 'RENEW aprobados', value: renew.passed, color: '#229b75', colorClass: 'renew-passed' },
    { label: 'BOI fallidos', value: boi.failed, color: '#ff7488', colorClass: 'boi-failed' },
    { label: 'RENEW fallidos', value: renew.failed, color: '#d94f68', colorClass: 'renew-failed' },
    { label: 'Pendientes u otros', value: pending, color: '#718198', colorClass: 'pending' },
  ];
  let cursor = 0;
  const visibleSegments = segments.filter(({ value }) => value > 0);
  const paths = visibleSegments.length === 1
    ? `<circle cx="90" cy="90" r="55" fill="none" stroke="${visibleSegments[0].color}" stroke-width="30"/>`
    : visibleSegments.map(({ value, color }) => {
    const start = (cursor / total) * 360;
    cursor += value;
    const end = (cursor / total) * 360;
    return `<path d="${getDonutSegmentPath(start, end)}" fill="${color}" stroke="#101827" stroke-width="2"/>`;
  }).join('');
  const legend = segments.map(({ label, value, colorClass }) => {
    const percent = total ? Math.round((value / total) * 100) : 0;
    return `<div class="matrix-donut-row"><span><i class="matrix-donut-dot ${colorClass}"></i>${label}</span><strong>${value.toLocaleString('es-CO')} <small>${percent}%</small></strong></div>`;
  }).join('');
  const approved = boi.passed + renew.passed;
  const failed = boi.failed + renew.failed;
  matrixQualityChart.innerHTML = `<div class="matrix-donut-wrap">
    <svg class="matrix-donut-svg" viewBox="0 0 180 180" role="img" aria-label="${approved} aprobados, ${failed} fallidos y ${pending} pendientes u otros, total ${total} casos">
      <circle cx="90" cy="90" r="70" fill="none" stroke="#24344b" stroke-width="30"/>${paths}
      <circle cx="90" cy="90" r="38" fill="#101827"/>
      <text x="90" y="88" class="donut-total-label">${total.toLocaleString('es-CO')}</text>
      <text x="90" y="104" class="donut-center-caption">Casos</text>
    </svg>
    <div class="matrix-donut-legend">${legend}<div class="matrix-domains"><span>Dominios evaluados</span><strong>${domains}</strong></div></div>
  </div>`;
}

function renderWeeklyRun(run) {
  if (!run) {
    weeklyDomainRows.innerHTML = '<tr><td class="empty-row" colspan="5">No hay corridas semanales disponibles.</td></tr>';
    document.querySelector('#weekly-count').textContent = '0 dominios';
    ['weekly-passed', 'weekly-failed', 'weekly-scroll', 'weekly-status'].forEach((id) => {
      document.querySelector(`#${id}`).textContent = '—';
    });
    return;
  }

  const { summary } = run;
  document.querySelector('#weekly-passed').textContent = `${summary.passed} / ${summary.total}`;
  document.querySelector('#weekly-failed').textContent = summary.failed;
  document.querySelector('#weekly-scroll').textContent = `${summary.passed} / ${summary.total}`;
  document.querySelector('#weekly-status').textContent = run.status === 'passed' ? 'Aprobada' : 'Con fallos';
  document.querySelector('#weekly-status').className = run.status === 'passed' ? 'weekly-good' : 'weekly-bad';
  weeklyDomainRows.innerHTML = run.cases.map((test) => {
    const passed = test.status === 'passed';
    return `<tr>
      <td>${escapeHtml(test.domain)}</td>
      <td>${renderStatus(test)}</td>
      <td><span class="status-pill status-${passed ? 'passed' : 'failed'}">${passed ? 'Validado' : 'No validado'}</span></td>
      <td>${Math.round(test.durationMs / 1000)} s</td>
      <td class="weekly-failure">${escapeHtml(test.failure || 'Homepage cargada y scroll completo verificado')}</td>
    </tr>`;
  }).join('');
  document.querySelector('#weekly-count').textContent = `${summary.total} dominios · ${formatDate(run.startedAt)}`;
}

function renderWeeklyHistory() {
  const history = dashboardData.weeklyHistory || [];
  weeklyRunSelect.innerHTML = history.length
    ? history.map((run, index) => `<option value="${escapeHtml(run.runId)}"${index === 0 ? ' selected' : ''}>${escapeHtml(formatDate(run.startedAt))} · ${run.summary.passed}/${run.summary.total} aprobados</option>`).join('')
    : '<option value="">Sin corridas semanales</option>';
  weeklyRunSelect.disabled = history.length === 0;
  renderWeeklyRun(dashboardData.latestWeekly);
}

function formatTrendDate(value) {
  const date = new Date(`${value}T12:00:00`);
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat('es', {
    day: '2-digit',
    month: 'short',
  }).format(date).replace('.', '');
}

function renderTrendChart(container, points, ariaLabel) {
  if (!points.length) {
    container.innerHTML = '<p class="chart-empty">Todavía no hay suficientes corridas para mostrar esta tendencia.</p>';
    return;
  }

  const width = 560;
  const height = 220;
  const left = 38;
  const right = 18;
  const top = 18;
  const bottom = 36;
  const plotWidth = width - left - right;
  const plotHeight = height - top - bottom;
  const maxValue = Math.max(1, ...points.map(({ total }) => total));
  const x = (index) => points.length === 1
    ? left + plotWidth / 2
    : left + (plotWidth * index) / (points.length - 1);
  const y = (value) => top + plotHeight - (value / maxValue) * plotHeight;
  const grid = [0, .5, 1].map((ratio) => {
    const value = Math.round(maxValue * ratio);
    const position = y(value);
    return `<line x1="${left}" y1="${position}" x2="${width - right}" y2="${position}" class="trend-grid-line"/>
      <text x="${left - 7}" y="${position + 3}" text-anchor="end" class="trend-axis-label">${value}</text>`;
  }).join('');
  const labels = points.map((point, index) => `<text x="${x(index)}" y="${height - 12}" text-anchor="middle" class="trend-axis-label">${escapeHtml(formatTrendDate(point.date))}</text>`).join('');
  const line = (key, className) => {
    const path = points.map((point, index) => `${index ? 'L' : 'M'} ${x(index)} ${y(point[key])}`).join(' ');
    const dots = points.map((point, index) => `<circle cx="${x(index)}" cy="${y(point[key])}" r="4" class="trend-point ${className}"><title>${point[key]} ${className === 'trend-passed' ? 'aprobadas' : 'fallidas'} · ${point.date}</title></circle>`).join('');
    return `<path d="${path}" class="trend-line ${className}"/>${dots}`;
  };
  const bars = points.map((point, index) => {
    const barWidth = Math.min(42, (plotWidth / Math.max(points.length, 2)) * .42);
    const passedHeight = (point.passed / maxValue) * plotHeight;
    const failedHeight = (point.failed / maxValue) * plotHeight;
    const barX = x(index) - barWidth / 2;
    return `<rect x="${barX}" y="${y(point.passed)}" width="${barWidth}" height="${passedHeight}" rx="4" class="trend-bar-passed"><title>${point.passed} aprobadas</title></rect>
      <rect x="${barX}" y="${y(point.passed + point.failed)}" width="${barWidth}" height="${failedHeight}" rx="4" class="trend-bar-failed"><title>${point.failed} fallidas</title></rect>`;
  }).join('');

  container.innerHTML = `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeHtml(ariaLabel)}">
    ${grid}${bars}${line('passed', 'trend-passed')}${line('failed', 'trend-failed')}${labels}
  </svg>`;
}

function renderTrends(trends) {
  renderTrendChart(weeklyTrendChart, trends?.weekly || [], 'Resultados de revisiones semanales aprobados y fallidos');
}

function parseBlastDate(value) {
  const match = String(value || '').match(/^(\d{1,4})[/.\-](\d{1,2})[/.\-](\d{1,4})/);
  if (!match) return null;

  let year;
  let month;
  let day;
  if (match[1].length === 4) {
    [, year, month, day] = match;
  } else {
    const first = Number(match[1]);
    const second = Number(match[2]);
    year = match[3];
    if (first > 12) [day, month] = [match[1], match[2]];
    else if (second > 12) [month, day] = [match[1], match[2]];
    else [day, month] = [match[1], match[2]];
  }

  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  if (date.getUTCFullYear() !== Number(year)
    || date.getUTCMonth() + 1 !== Number(month)
    || date.getUTCDate() !== Number(day)) return null;
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function getCurrentWeekDateKeys() {
  const today = new Date();
  const todayKey = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Bogota',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(today);
  const [year, month, day] = todayKey.split('-').map(Number);
  const daysSinceMonday = (new Date(Date.UTC(year, month - 1, day)).getUTCDay() + 6) % 7;
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(Date.UTC(year, month - 1, day - daysSinceMonday + index));
    return date.toISOString().slice(0, 10);
  });
}

function formatCampaignWeekday(dateKey) {
  const date = new Date(`${dateKey}T12:00:00Z`);
  if (Number.isNaN(date.getTime())) return dateKey;
  const parts = new Intl.DateTimeFormat('es-CO', {
    timeZone: 'UTC',
    weekday: 'long',
    day: '2-digit',
    month: '2-digit',
  }).formatToParts(date);
  const values = Object.fromEntries(parts
    .filter(({ type }) => type !== 'literal')
    .map(({ type, value }) => [type, value]));
  return `${values.weekday} ${values.day}/${values.month}`;
}

function renderCampaignTrend(data) {
  const records = data?.records || [];
  const dateKeys = getCurrentWeekDateKeys();
  if (data?.warning) {
    campaignTrendChart.innerHTML = `<p class="chart-empty">${escapeHtml(data?.warning || 'No hay blasts registrados esta semana.')}</p>`;
    campaignTrendCaption.textContent = 'Sin datos disponibles';
    return;
  }

  const byDate = new Map(dateKeys.map((date) => [date, {
    date, boi: 0, renew: 0, boiBlastCount: 0, renewBlastCount: 0,
  }]));
  for (const record of records) {
    const date = parseBlastDate(record.createdAt);
    const current = byDate.get(date);
    if (current && String(record.status || '').toUpperCase() === 'RUNNING') {
      const type = String(record.type || '').trim().toUpperCase();
      if (type.startsWith('BOI')) {
        current.boi += parseBlastQuantity(record.quantity);
        current.boiBlastCount += 1;
      } else if (type.startsWith('RENEW')) {
        current.renew += parseBlastQuantity(record.quantity);
        current.renewBlastCount += 1;
      }
    }
  }

  const points = [...byDate.values()];

  const width = 900;
  const height = 290;
  const left = 58;
  const right = 18;
  const top = 30;
  const bottom = 50;
  const plotWidth = width - left - right;
  const plotHeight = height - top - bottom;
  const maxValue = Math.max(1, ...points.flatMap(({ boi, renew }) => [boi, renew]));
  const tickStep = Math.max(10000, Math.ceil(maxValue / 4 / 10000) * 10000);
  const scaleMax = Math.max(tickStep, Math.ceil(maxValue / tickStep) * tickStep);
  const x = (index) => points.length === 1 ? left + plotWidth / 2 : left + (plotWidth * index) / (points.length - 1);
  const y = (value) => top + plotHeight - (value / scaleMax) * plotHeight;
  const groupWidth = plotWidth / Math.max(points.length, 1);
  const barWidth = Math.min(26, groupWidth * .22);
  const barOffset = barWidth / 2 + 4;
  const grid = Array.from({ length: Math.round(scaleMax / tickStep) + 1 }, (_, index) => {
    const value = index * tickStep;
    return `<line x1="${left}" y1="${y(value)}" x2="${width - right}" y2="${y(value)}" class="campaign-trend-grid"/>
      <text x="${left - 8}" y="${y(value) + 3}" class="campaign-trend-axis">${value.toLocaleString('es-CO')}</text>`;
  }).join('');
  const series = [
    { key: 'boi', blastCountKey: 'boiBlastCount', label: 'BOI', color: '#9474ec', side: -1 },
    { key: 'renew', blastCountKey: 'renewBlastCount', label: 'RENEW', color: '#e97832', side: 1 },
  ];
  const bars = points.map((point, index) => series.map((item) => {
    const value = point[item.key];
    const center = x(index) + item.side * barOffset;
    const barX = center - barWidth / 2;
    const barY = y(value);
    const barHeight = value === 0 ? 2 : top + plotHeight - barY;
    const labelX = center + item.side * (barWidth / 2 + 3);
    const labelY = value === 0 ? height - bottom - 7 : Math.max(top + 10, barY - 6);
    const labelClass = item.side < 0 ? 'campaign-trend-value-left' : 'campaign-trend-value-right';
    const blastCount = point[item.blastCountKey];
    return `<g aria-label="${item.label}: ${value.toLocaleString('es-CO')} destinatarios">
      <rect x="${barX}" y="${height - bottom - barHeight}" width="${barWidth}" height="${barHeight}" rx="3" fill="${item.color}" class="campaign-trend-bar">
        <title>${item.label} · ${value.toLocaleString('es-CO')} destinatarios · ${blastCount} blasts RUNNING · ${point.date}</title>
      </rect>
      <text x="${labelX}" y="${labelY}" class="campaign-trend-value ${labelClass}">${value.toLocaleString('es-CO')}</text>
    </g>`;
  }).join('')).join('');
  const labels = points.map((point, index) => `<text x="${x(index)}" y="${height - 16}" class="campaign-trend-date">${escapeHtml(formatCampaignWeekday(point.date))}</text>`).join('');
  campaignTrendChart.innerHTML = `<div class="campaign-trend-legend">
    <span><i class="campaign-legend-boi"></i>BOI</span>
    <span><i class="campaign-legend-renew"></i>RENEW</span>
  </div><svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Cantidad de destinatarios BOI y RENEW en blasts RUNNING por día">${grid}${bars}${labels}</svg>`;
  const runningRecords = records.filter(({ status }) => String(status).toUpperCase() === 'RUNNING');
  const boiRecords = runningRecords.filter(({ type }) => String(type || '').trim().toUpperCase().startsWith('BOI'));
  const renewRecords = runningRecords.filter(({ type }) => String(type || '').trim().toUpperCase().startsWith('RENEW'));
  const boiTotal = boiRecords.reduce((sum, record) => sum + parseBlastQuantity(record.quantity), 0);
  const renewTotal = renewRecords.reduce((sum, record) => sum + parseBlastQuantity(record.quantity), 0);
  campaignTrendCaption.textContent = data?.warning
    ? 'Datos no disponibles'
    : `BOI ${boiTotal.toLocaleString('es-CO')} · RENEW ${renewTotal.toLocaleString('es-CO')} destinatarios RUNNING`;
}

function renderHistory() {
  const history = dashboardData.matrixHistory;
  const accumulated = dashboardData.latestMatrix;
  const accumulatedOption = accumulated
    ? `<option value="${escapeHtml(accumulated.runId)}" selected>Acumulado de hoy · ${accumulated.summary.passed}/${accumulated.summary.total} aprobados · ${accumulated.summary.failed} fallidos</option>`
    : '<option value="" selected>Sin corridas de matriz hoy</option>';
  runSelect.innerHTML = accumulatedOption + history.map((matrix) => {
    const completeness = matrix.isComplete
      ? 'matriz completa'
      : `parcial · ${matrix.evaluatedCases}/${matrix.expectedCases} casos`;
    const label = `${formatDate(matrix.startedAt)} · ${matrix.summary.passed}/${matrix.summary.total} aprobados · ${completeness}`;
    return `<option value="${escapeHtml(matrix.runId)}">${escapeHtml(label)}</option>`;
  }).join('');
  runSelect.disabled = history.length === 0;
  selectedMatrix = accumulated || null;
  if (selectedMatrix) {
    updateMetrics(selectedMatrix);
    const matrixLabel = 'Resultados acumulados de hoy';
    loadState.textContent = `${matrixLabel}: ${formatDate(selectedMatrix.startedAt)} · ${selectedMatrix.runId}`;
  } else {
    renderMatrixQualityChart(null);
    loadState.textContent = history.length
      ? 'Hoy todavía no hay corridas de matriz. Las corridas anteriores siguen en el selector.'
      : 'No se encontró una matriz de dominios en evidence/runs.';
  }

  loadState.classList.toggle('error', !selectedMatrix);
  renderRows();
}

function getTodayRunningBlasts(data) {
  return (data?.records || []).filter((blast) => String(blast.status || '').trim().toUpperCase() === 'RUNNING');
}

function groupEquivalentBlasts(records) {
  const groups = new Map();
  for (const blast of records) {
    const state = getStateFromDataFrom(blast.dataFrom) || blast.state || '';
    const type = String(blast.type || 'No disponible').replace(/\s+EMAIL$/i, '');
    const grade = getGradeFromDataFrom(blast.dataFrom);
    const createdAt = String(blast.createdAt || 'No disponible');
    const createdDate = createdAt.match(/^\d{1,2}[/.\-]\d{1,2}[/.\-]\d{4}/)?.[0] || createdAt;
    const key = JSON.stringify([
      String(blast.domain || '').trim().toLowerCase(),
      String(blast.status || '').trim().toUpperCase(),
      String(state).trim().toUpperCase(),
      type.trim().toUpperCase(),
      grade.trim().toUpperCase(),
      createdDate,
    ]);
    let group = groups.get(key);
    if (!group) {
      group = { ...blast, state, type, grade, createdDate, blastCount: 0, quantityTotal: 0, createdTimes: new Set() };
      groups.set(key, group);
    }
    group.blastCount += 1;
    group.quantityTotal += parseBlastQuantity(blast.quantity);
    const time = createdAt.match(/\b\d{1,2}:\d{2}(?::\d{2})?\b/)?.[0];
    if (time) group.createdTimes.add(time);
  }

  return [...groups.values()].map((group) => {
    const times = [...group.createdTimes].sort();
    const timeLabel = times.length > 1 ? `${times[0]}–${times[times.length - 1]}` : times[0];
    return {
      ...group,
      quantity: group.quantityTotal.toLocaleString('es-CO'),
      createdAt: `${group.createdDate}${timeLabel ? ` ${timeLabel}` : ''}${group.blastCount > 1 ? ` (${group.blastCount} blasts)` : ''}`,
    };
  });
}

function renderTodayBlasts(data) {
  const count = document.querySelector('#today-blast-count');
  const updated = document.querySelector('#blasts-updated');
  const records = getTodayRunningBlasts(data);
  const groups = groupEquivalentBlasts(records);
  updated.textContent = data?.updatedAt ? `Actualizado ${formatDate(data.updatedAt)}` : 'Sin actualización';

  if (data?.warning) {
    todayBlastRows.innerHTML = `<tr><td class="empty-row" colspan="6">${escapeHtml(data.warning)}</td></tr>`;
  } else if (!groups.length) {
    todayBlastRows.innerHTML = '<tr><td class="empty-row" colspan="6">No hay blasts RUNNING creados hoy.</td></tr>';
  } else {
    todayBlastRows.innerHTML = groups.map((blast) => `<tr>
      <td>${escapeHtml(blast.domain || 'No disponible')}</td>
      <td>${escapeHtml(blast.state || 'No disponible')}</td>
      <td>${escapeHtml(blast.type || 'No disponible')}</td>
      <td>${escapeHtml(blast.grade || 'No disponible')}</td>
      <td>${escapeHtml(blast.quantity || 'No disponible')}</td>
      <td>${escapeHtml(blast.createdAt || 'No disponible')}</td>
    </tr>`).join('');
  }
  count.textContent = groups.length === records.length
    ? `${records.length} ${records.length === 1 ? 'blast' : 'blasts'} RUNNING`
    : `${groups.length} grupos · ${records.length} blasts RUNNING`;
}

function renderTodaySummary(data, blastsData) {
  const matrix = data?.latestMatrix;
  const weekly = data?.latestWeekly
    && getDashboardDate(data.latestWeekly.startedAt) === getDashboardDate(data.generatedAt)
    ? data.latestWeekly
    : null;
  const matrixSummary = matrix?.summary || { total: 0, passed: 0, failed: 0 };
  const weeklySummary = weekly?.summary || { total: 0, passed: 0, failed: 0 };
  const blastCount = getTodayRunningBlasts(blastsData).length;
  const evaluated = matrixSummary.total + weeklySummary.total;
  const passed = matrixSummary.passed + weeklySummary.passed;
  const quality = evaluated ? Math.round((passed / evaluated) * 100) : 0;

  todayMatrixTotal.textContent = matrix ? `${matrixSummary.passed}/${matrixSummary.total}` : '—';
  todayMatrixDetail.textContent = matrix
    ? `${matrixSummary.failed} fallidos · ${matrixSummary.boi.total} BOI · ${matrixSummary.renew.total} RENEW`
    : 'No hay matriz ejecutada hoy';

  todayWeeklyTotal.textContent = weekly ? `${weeklySummary.passed}/${weeklySummary.total}` : '—';
  todayWeeklyDetail.textContent = weekly
    ? `${weeklySummary.failed} fallidos · scroll completo`
    : 'No hay revisión semanal hoy';

  todayBlastsTotal.textContent = String(blastCount);
  todayBlastsDetail.textContent = blastsData?.warning
    ? 'Consulta no disponible'
    : `${blastCount === 1 ? 'blast RUNNING' : 'blasts RUNNING'} encontrados`;

  todayQualityTotal.textContent = evaluated ? `${quality}%` : '—';
  todayQualityDetail.textContent = evaluated
    ? `${passed} aprobadas · ${evaluated - passed} con fallo`
    : 'Sin pruebas evaluadas hoy';
}

async function fetchJsonWithTimeout(url, timeoutMs) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { cache: 'no-store', signal: controller.signal });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || `No fue posible cargar ${url}.`);
    return data;
  } finally {
    clearTimeout(timeout);
  }
}

const BLAST_TOTAL_ROWS = [
  { label: 'BOI TX', type: 'BOI', state: 'TX' },
  { label: 'BOI WA', type: 'BOI', state: 'WA' },
  { label: 'BOI MS', type: 'BOI', state: 'MS' },
  { label: 'BOI FL', type: 'BOI', state: 'FL' },
  { label: 'RENEW', type: 'RENEW' },
  { label: 'MCA', type: 'MCA' },
  { label: 'RENEW WA', type: 'RENEW', state: 'WA' },
];

function normalizeStateCode(value) {
  const state = String(value || '').trim().toUpperCase();
  const aliases = {
    TX: 'TX', TEXAS: 'TX',
    WA: 'WA', WASHINGTON: 'WA',
    MS: 'MS', MISSISSIPPI: 'MS',
    FL: 'FL', FLORIDA: 'FL',
  };
  return aliases[state] || state;
}

function getStateFromDataFrom(value) {
  const source = String(value || '').toUpperCase();
  const fullNameMatch = source.match(/(?:^|[^A-Z])(TEXAS|WASHINGTON|MISSISSIPPI|FLORIDA)(?=$|[^A-Z])/);
  if (fullNameMatch) return normalizeStateCode(fullNameMatch[1]);
  const codeMatch = source.match(/(?:^|[^A-Z])(TX|WA|MS|FL)(?=$|[^A-Z])/);
  return codeMatch ? codeMatch[1] : '';
}

function getGradeFromDataFrom(value) {
  const match = String(value || '').match(/(?:^|[_\s-])(Grade[_\s-]?\d+)(?=$|[_\s-])/i);
  return match ? match[1].replace(/[_\s-]+/i, '_') : String(value || 'No disponible');
}

function getBlastTotalRow(blast) {
  const type = String(blast.type || '').trim().toUpperCase();
  // DATA FROM identifica el estado del conjunto de leads del blast, incluso
  // cuando la campaña no expone un estado en sus metadatos.
  const state = getStateFromDataFrom(blast.dataFrom) || normalizeStateCode(blast.state);
  if (type.startsWith('BOI')) {
    return BLAST_TOTAL_ROWS.find((row) => row.type === 'BOI' && row.state === state) || null;
  }
  if (type.startsWith('RENEW') && state === 'WA') {
    return BLAST_TOTAL_ROWS.find((row) => row.label === 'RENEW WA');
  }
  if (type.startsWith('RENEW')) return BLAST_TOTAL_ROWS.find((row) => row.label === 'RENEW');
  if (type.startsWith('MCA')) return BLAST_TOTAL_ROWS.find((row) => row.label === 'MCA');
  return null;
}

function parseBlastQuantity(value) {
  const digits = String(value ?? '').replace(/[^\d-]/g, '');
  const quantity = Number(digits);
  return Number.isSafeInteger(quantity) && quantity > 0 ? quantity : 0;
}

function formatBlastTotalDate(value, timeZone) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Fecha no disponible';
  return new Intl.DateTimeFormat('es-CO', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: timeZone || 'America/Bogota',
  }).format(date);
}

function getDonutPoint(radius, angle) {
  const radians = ((angle - 90) * Math.PI) / 180;
  return { x: 90 + radius * Math.cos(radians), y: 90 + radius * Math.sin(radians) };
}

function getDonutSegmentPath(startAngle, endAngle) {
  const outerStart = getDonutPoint(70, startAngle);
  const outerEnd = getDonutPoint(70, endAngle);
  const innerEnd = getDonutPoint(40, endAngle);
  const innerStart = getDonutPoint(40, startAngle);
  const largeArc = endAngle - startAngle > 180 ? 1 : 0;
  return `M ${outerStart.x} ${outerStart.y} A 70 70 0 ${largeArc} 1 ${outerEnd.x} ${outerEnd.y} L ${innerEnd.x} ${innerEnd.y} A 40 40 0 ${largeArc} 0 ${innerStart.x} ${innerStart.y} Z`;
}

function renderTodayBlastTotals(data) {
  const records = getTodayRunningBlasts(data);
  const zeroVisibleLabels = ['BOI TX', 'BOI WA', 'BOI MS', 'MCA', 'RENEW WA'];
  todayBlastTotalsDate.textContent = data?.updatedAt
    ? formatBlastTotalDate(data.updatedAt, data.timeZone)
    : 'Fecha no disponible';

  if (data?.warning) {
    blastTotalsChart.innerHTML = `<p class="chart-empty">${escapeHtml(data.warning)}</p>`;
    document.querySelector('#blast-chart-total').textContent = 'Total no disponible';
    return;
  }

  const totals = new Map(BLAST_TOTAL_ROWS.map((row) => [row.label, 0]));
  let otherTotal = 0;
  for (const blast of records) {
    const row = getBlastTotalRow(blast);
    if (row) totals.set(row.label, totals.get(row.label) + parseBlastQuantity(blast.quantity));
    else otherTotal += parseBlastQuantity(blast.quantity);
  }

  const chartItems = BLAST_TOTAL_ROWS
    .map(({ label }) => ({ label, value: totals.get(label) }))
    .filter(({ label, value }) => value > 0 || zeroVisibleLabels.includes(label));
  if (otherTotal > 0) chartItems.push({ label: 'OTROS', value: otherTotal });
  const chartTotal = chartItems.reduce((sum, { value }) => sum + value, 0);
  const chartColors = {
    'BOI TX': '#7656d6',
    'BOI WA': '#9474ec',
    'BOI MS': '#ad91f5',
    'BOI FL': '#c5adff',
    RENEW: '#e97832',
    MCA: '#35c98a',
    'RENEW WA': '#f3a342',
    OTROS: '#8290a6',
  };
  const chartMax = Math.max(...chartItems.map(({ value }) => value), 0);
  const tickStep = 40000;
  const scaleMax = Math.max(tickStep, Math.ceil(chartMax / tickStep) * tickStep);
  const ticks = Array.from({ length: scaleMax / tickStep + 1 }, (_, index) => index * tickStep);
  const svgWidth = Math.max(460, chartItems.length * 78 + 64);
  const svgHeight = 250;
  const plotLeft = 54;
  const plotRight = svgWidth - 14;
  const plotTop = 27;
  const plotBottom = 207;
  const plotHeight = plotBottom - plotTop;
  const plotWidth = plotRight - plotLeft;
  const categoryWidth = chartItems.length ? plotWidth / chartItems.length : plotWidth;
  const barWidth = Math.min(40, categoryWidth * 0.48);
  const gridLines = ticks.map((value) => {
    const y = plotBottom - (value / scaleMax) * plotHeight;
    return `<line x1="${plotLeft}" y1="${y}" x2="${plotRight}" y2="${y}" class="campaign-grid-line"/>`;
  }).join('');
  const axisLabels = ticks.map((value) => {
    const y = plotBottom - (value / scaleMax) * plotHeight + 3;
    return `<text x="${plotLeft - 7}" y="${y}" class="campaign-axis-label">${value.toLocaleString('es-CO')}</text>`;
  }).join('');
  const bars = chartItems.map(({ label, value }, index) => {
    const color = chartColors[label] || '#8290a6';
    const height = value === 0 ? 2 : (value / scaleMax) * plotHeight;
    const x = plotLeft + categoryWidth * index + (categoryWidth - barWidth) / 2;
    const y = plotBottom - height;
    const center = x + barWidth / 2;
    const valueY = Math.max(plotTop - 2, y - 7);
    const description = value === 0 && zeroVisibleLabels.includes(label)
      ? `${label}: 0 destinatarios; sin blasts RUNNING hoy`
      : `${label}: ${value.toLocaleString('es-CO')} destinatarios`;
    return `<g aria-label="${escapeHtml(description)}">
      <rect x="${x}" y="${y}" width="${barWidth}" height="${height}" rx="5" fill="${color}"/>
      <text x="${center}" y="${valueY}" class="campaign-value-label">${value.toLocaleString('es-CO')}</text>
      <text x="${center}" y="${plotBottom + 19}" class="campaign-category-label">${escapeHtml(label)}</text>
    </g>`;
  }).join('');
  blastTotalsChart.innerHTML = chartItems.length
    ? `<div class="campaign-bar-chart"><svg viewBox="0 0 ${svgWidth} ${svgHeight}" role="img" aria-label="Cantidades de campañas RUNNING creadas hoy. Eje vertical en incrementos de 40.000">
        <title>Campañas corriendo hoy por tipo</title>
        ${gridLines}${axisLabels}${bars}
      </svg></div>`
    : '<p class="chart-empty">Todavía no hay cantidades para graficar.</p>';
  document.querySelector('#blast-chart-total').textContent = `Total: ${chartTotal.toLocaleString('es-CO')}`;
}

async function loadDashboard() {
  refreshButton.disabled = true;
  loadState.textContent = 'Actualizando manifiestos locales…';
  loadState.classList.remove('error');
  try {
    const data = await fetchJsonWithTimeout('/api/dashboard', 10000);
    dashboardData = data;
    renderHistory();
    renderWeeklyHistory();
    renderTrends(data.trends);
    if (data.warnings.length) {
      loadState.textContent += ` · Avisos: ${data.warnings.join(' ')}`;
    }

    let blastsData;
    try {
      blastsData = await fetchJsonWithTimeout('/api/blasts/today-running', BLASTS_QUERY_TIMEOUT_MS);
    } catch (error) {
      const message = error.name === 'AbortError'
        ? 'La consulta de blasts de hoy está tardando demasiado.'
        : error.message;
      blastsData = { records: [], warning: `${message} Los manifiestos locales sí están disponibles.` };
    }
    renderTodayBlastTotals(blastsData);
    renderTodayBlasts(blastsData);
    renderTodaySummary(data, blastsData);

    try {
      const weeklyBlastsData = await fetchJsonWithTimeout('/api/blasts/weekly', BLASTS_QUERY_TIMEOUT_MS);
      renderCampaignTrend(weeklyBlastsData);
    } catch (error) {
      const message = error.name === 'AbortError'
        ? 'La consulta semanal está tardando demasiado.'
        : error.message;
      renderCampaignTrend({ warning: `${message} El resto del dashboard sí está disponible.` });
    }
  } catch (error) {
    loadState.textContent = `Error: ${error.message}`;
    loadState.classList.add('error');
  } finally {
    refreshButton.disabled = false;
  }
}

weeklyRunSelect.addEventListener('change', () => {
  const run = dashboardData?.weeklyHistory?.find(({ runId }) => runId === weeklyRunSelect.value);
  renderWeeklyRun(run || null);
});

runSelect.addEventListener('change', () => {
  selectedMatrix = !runSelect.value
    ? null
    : dashboardData.latestMatrix?.runId === runSelect.value
    ? dashboardData.latestMatrix
    : dashboardData.matrixHistory.find(({ runId }) => runId === runSelect.value) || null;
  if (!selectedMatrix) renderMatrixQualityChart(null);
  if (selectedMatrix) updateMetrics(selectedMatrix);
  renderRows();
});
searchInput.addEventListener('input', renderRows);
statusFilter.addEventListener('change', renderRows);
refreshButton.addEventListener('click', loadDashboard);

document.querySelector('#manual-domains').innerHTML = MANUALLY_CONFIRMED_BOI_DOMAINS
  .map((domain) => `<span class="manual-domain">${escapeHtml(domain)}</span>`)
  .join('');

loadDashboard();
loadManualChecks();
