const fs = require('node:fs/promises');
const http = require('node:http');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
require('dotenv').config({ quiet: true });
const { buildDashboardData } = require('./dashboard-data');
const { loadTodayRunningBlasts, loadWeeklyBlasts } = require('../blasts/today-blasts');

const projectRoot = path.resolve(__dirname, '../..');
const runsDirectory = path.join(projectRoot, 'evidence', 'runs');
const manualChecksFile = path.join(projectRoot, 'evidence', 'manual-checks.json');
const dashboardDirectory = path.join(projectRoot, 'dashboard');
const host = '127.0.0.1';
const port = Number(process.env.DASHBOARD_PORT || 4174);
const blastQueryCache = new Map();
const BLAST_QUERY_CACHE_TTL_MS = 30_000;
const staticFiles = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/app.js', ['app.js', 'text/javascript; charset=utf-8']],
  ['/styles.css', ['styles.css', 'text/css; charset=utf-8']],
]);

async function loadManifests() {
  let entries;
  try {
    entries = await fs.readdir(runsDirectory, { withFileTypes: true });
  } catch (error) {
    if (error.code === 'ENOENT') {
      return buildDashboardData([], ['Aún no existe evidence/runs; ejecuta una matriz de dominios para cargar resultados.']);
    }
    throw error;
  }

  const manifests = [];
  const warnings = [];
  const runDirectories = entries.filter((entry) => entry.isDirectory());

  for (const entry of runDirectories) {
    const manifestPath = path.join(runsDirectory, entry.name, 'manifest.json');
    try {
      manifests.push(JSON.parse(await fs.readFile(manifestPath, 'utf8')));
    } catch (error) {
      if (error.code === 'ENOENT') {
        continue;
      } else if (error instanceof SyntaxError) {
        warnings.push(`El manifiesto de ${entry.name} no contiene JSON válido.`);
      } else {
        throw error;
      }
    }
  }

  return buildDashboardData(manifests, warnings);
}

async function loadManualChecks() {
  try {
    const records = JSON.parse(await fs.readFile(manualChecksFile, 'utf8'));
    return Array.isArray(records) ? records : [];
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
}

async function readJsonBody(request) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > 16_384) {
      const error = new Error('La solicitud excede el tamaño permitido.');
      error.statusCode = 413;
      throw error;
    }
    chunks.push(chunk);
  }

  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    const error = new Error('El contenido enviado no es JSON válido.');
    error.statusCode = 400;
    throw error;
  }
}

async function saveManualCheck(payload) {
  const domain = String(payload?.domain || '').trim().toLowerCase();
  const formType = String(payload?.formType || '').trim().toUpperCase();
  const result = String(payload?.result || '').trim().toUpperCase();
  const notes = String(payload?.notes || '').trim();
  const domainPattern = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

  if (!domainPattern.test(domain)) throw Object.assign(new Error('Escribe un dominio válido, por ejemplo ejemplo.com.'), { statusCode: 400 });
  if (!['BOI', 'RENEW', 'MCA', 'OTRO'].includes(formType)) throw Object.assign(new Error('Selecciona un flujo válido.'), { statusCode: 400 });
  if (!['PASSED', 'FAILED', 'BLOCKED'].includes(result)) throw Object.assign(new Error('Selecciona un resultado válido.'), { statusCode: 400 });
  if (notes.length > 1000) throw Object.assign(new Error('La observación no puede superar 1000 caracteres.'), { statusCode: 400 });

  const records = await loadManualChecks();
  records.unshift({ id: randomUUID(), domain, formType, result, notes, recordedAt: new Date().toISOString() });
  await fs.mkdir(path.dirname(manualChecksFile), { recursive: true });
  const temporaryFile = `${manualChecksFile}.${randomUUID()}.tmp`;
  await fs.writeFile(temporaryFile, `${JSON.stringify(records, null, 2)}\n`, { mode: 0o600 });
  await fs.rename(temporaryFile, manualChecksFile);
  return records;
}

async function loadCachedBlastData(cacheKey, loader) {
  const cached = blastQueryCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return cached.promise;
  if (cached) blastQueryCache.delete(cacheKey);

  const promise = loader()
    .then((data) => {
      blastQueryCache.set(cacheKey, {
        expiresAt: Date.now() + BLAST_QUERY_CACHE_TTL_MS,
        promise: Promise.resolve(data),
      });
      return data;
    })
    .catch((error) => {
      blastQueryCache.delete(cacheKey);
      throw error;
    });

  blastQueryCache.set(cacheKey, { expiresAt: Date.now() + BLAST_QUERY_CACHE_TTL_MS, promise });
  return promise;
}

function send(response, statusCode, contentType, body) {
  response.writeHead(statusCode, {
    'Content-Type': contentType,
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'no-store',
    'Content-Security-Policy': "default-src 'self'; style-src 'self'; script-src 'self'; connect-src 'self'; img-src 'self' data:",
    'Referrer-Policy': 'no-referrer',
  });
  response.end(body);
}

const server = http.createServer(async (request, response) => {
  const requestUrl = new URL(request.url, `http://${host}`);
  if (requestUrl.pathname === '/api/manual-checks') {
    if (request.method === 'GET') {
      try {
        const records = await loadManualChecks();
        send(response, 200, 'application/json; charset=utf-8', JSON.stringify({ records }));
      } catch (error) {
        console.error('Manual checks could not be loaded:', error.message);
        send(response, 500, 'application/json; charset=utf-8', JSON.stringify({ error: 'No fue posible cargar las pruebas manuales.' }));
      }
      return;
    }

    if (request.method === 'POST') {
      try {
        const origin = request.headers.origin ? new URL(request.headers.origin) : null;
        if (origin && (
          origin.protocol !== 'http:'
          || !['localhost', '127.0.0.1'].includes(origin.hostname)
          || origin.port !== String(port)
        )) {
          send(response, 403, 'application/json; charset=utf-8', JSON.stringify({ error: 'Origen no permitido.' }));
          return;
        }
        if (!String(request.headers['content-type'] || '').toLowerCase().startsWith('application/json')) {
          send(response, 415, 'application/json; charset=utf-8', JSON.stringify({ error: 'El contenido debe enviarse como JSON.' }));
          return;
        }
        const payload = await readJsonBody(request);
        const records = await saveManualCheck(payload);
        send(response, 201, 'application/json; charset=utf-8', JSON.stringify({ records }));
      } catch (error) {
        const statusCode = error.statusCode || 500;
        if (statusCode >= 500) console.error('Manual check could not be saved:', error.message);
        send(response, statusCode, 'application/json; charset=utf-8', JSON.stringify({
          error: statusCode >= 500 ? 'No fue posible guardar la prueba manual.' : error.message,
        }));
      }
      return;
    }

    send(response, 405, 'application/json; charset=utf-8', JSON.stringify({ error: 'Método no permitido.' }));
    return;
  }

  if (request.method !== 'GET') {
    send(response, 405, 'text/plain; charset=utf-8', 'Method not allowed');
    return;
  }

  if (requestUrl.pathname === '/api/dashboard') {
    try {
      const data = await loadManifests();
      send(response, 200, 'application/json; charset=utf-8', JSON.stringify(data));
    } catch (error) {
      console.error('Dashboard data could not be loaded:', error);
      send(response, 500, 'application/json; charset=utf-8', JSON.stringify({
        error: 'No fue posible cargar los manifiestos de la matriz.',
      }));
    }
    return;
  }

  if (requestUrl.pathname === '/api/blasts/today-running') {
    try {
      const data = await loadCachedBlastData('today-running', loadTodayRunningBlasts);
      send(response, 200, 'application/json; charset=utf-8', JSON.stringify(data));
    } catch (error) {
      console.error('Running blasts could not be loaded:', error.message);
      send(response, 200, 'application/json; charset=utf-8', JSON.stringify({
        records: [],
        updatedAt: new Date().toISOString(),
        warning: 'No fue posible consultar los blasts. Revisa la conexión y la configuración de acceso.',
      }));
    }
    return;
  }

  if (requestUrl.pathname === '/api/blasts/weekly') {
    try {
      const data = await loadCachedBlastData('weekly', loadWeeklyBlasts);
      send(response, 200, 'application/json; charset=utf-8', JSON.stringify(data));
    } catch (error) {
      console.error('Weekly blasts could not be loaded:', error.message);
      send(response, 200, 'application/json; charset=utf-8', JSON.stringify({
        records: [],
        updatedAt: new Date().toISOString(),
        warning: 'No fue posible consultar los blasts de la semana. Revisa la conexión y la configuración de acceso.',
      }));
    }
    return;
  }

  const file = staticFiles.get(requestUrl.pathname);
  if (!file) {
    send(response, 404, 'text/plain; charset=utf-8', 'Not found');
    return;
  }

  try {
    const contents = await fs.readFile(path.join(dashboardDirectory, file[0]));
    send(response, 200, file[1], contents);
  } catch (error) {
    console.error(`Dashboard asset could not be loaded (${file[0]}):`, error);
    send(response, 500, 'text/plain; charset=utf-8', 'Dashboard asset could not be loaded');
  }
});

server.listen(port, host, () => {
  console.log(`QA dashboard listening at http://${host}:${port}`);
});

server.on('error', (error) => {
  console.error('QA dashboard server failed to start:', error);
  process.exitCode = 1;
});
