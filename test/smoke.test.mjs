// Opens the editor in front of a tiny site and goes through one request, start to finish.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, request } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const BIN = fileURLToPath(new URL('../bin/editor.js', import.meta.url));
const CSP = "default-src 'self'";
const PERMISOS = 'camera=(), microphone=()';
const SW = 'self.addEventListener("fetch", () => {});';

// The site has a service worker and strict headers, like many real ones.
function pagina(req, res) {
  res.setHeader('content-security-policy', CSP);
  res.setHeader('permissions-policy', PERMISOS);
  // A stream that never ends: it only closes when the browser goes away.
  if (req.url === '/vivo') {
    req.on('close', () => (pagina.cortado = true));
    return res.setHeader('content-type', 'text/event-stream').write('data: 1\n\n');
  }
  if (req.url === '/sw.js') return res.setHeader('content-type', 'text/javascript').setHeader('service-worker-allowed', '/').end(SW);
  res.setHeader('content-type', 'text/html').end('<!doctype html><html><body><h1>Hello</h1></body></html>');
}

async function abrir(t) {
  const carpeta = realpathSync(mkdtempSync(join(tmpdir(), 'editor-')));
  const buzon = realpathSync(mkdtempSync(join(tmpdir(), 'editor-buzon-')));
  writeFileSync(join(carpeta, 'package.json'), '{"name":"sitio"}');
  const sitio = createServer(pagina);
  await new Promise(r => sitio.listen(0, '127.0.0.1', r));
  const editor = spawn(process.execPath, [BIN, String(sitio.address().port), '--no-open'], { cwd: carpeta, env: { ...process.env, RETOQUE_DIR: join(buzon, 'retoque') } });
  let salida = '';
  editor.stdout.on('data', d => (salida += d));
  editor.stderr.on('data', d => (salida += d));
  t.after(async () => {
    editor.kill();
    sitio.closeAllConnections();
    sitio.close();
    await new Promise(r => (editor.exitCode === null && editor.signalCode === null ? editor.once('exit', r) : r()));
    for (const c of [carpeta, buzon]) rmSync(c, { recursive: true, force: true, maxRetries: 5 });
  });

  let url;
  for (let i = 0; i < 100 && !url; i++) {
    url = salida.match(/http:\/\/localhost:47\d\d(?=\/)/)?.[0];
    if (!url) await new Promise(r => setTimeout(r, 100));
  }
  assert.ok(url, salida);
  return { url, carpeta, buzon };
}

test('opens on top of the site and keeps the request outside the project', async t => {
  const { url, carpeta, buzon } = await abrir(t);
  const antes = readdirSync(carpeta);
  const estado = async () => (await fetch(`${url}/__retoque`)).json();

  const html = await (await fetch(url, { headers: { accept: 'text/html' } })).text();
  assert.match(html, /<h1>Hello<\/h1>/);
  assert.match(html, /__retoque/);
  assert.equal((await fetch(`${url}/__retoque/editor.js`)).status, 200);
  assert.deepEqual(await estado(), { pendiente: false, perdido: true });

  const mandar = () => fetch(`${url}/__retoque`, { method: 'POST', headers: { origin: url }, body: '### 1. Heading\n' });
  const enviado = await mandar();
  assert.equal(enviado.status, 200);
  const { archivo } = await enviado.json();
  assert.ok(archivo.startsWith(join(buzon, 'retoque')), archivo);
  assert.match(readFileSync(archivo, 'utf8'), /Heading/);
  assert.deepEqual(await estado(), { pendiente: true, perdido: false });

  rmSync(archivo);
  assert.deepEqual(await estado(), { pendiente: false, perdido: false });

  await mandar();
  assert.equal((await fetch(`${url}/__retoque`, { method: 'DELETE', headers: { origin: url } })).status, 200);
  assert.deepEqual(await estado(), { pendiente: false, perdido: false });

  await mandar();
  rmSync(dirname(archivo), { recursive: true });
  assert.deepEqual(await estado(), { pendiente: false, perdido: true });

  const datos = await (await fetch(`${url}/__retoque/proyecto`)).json();
  assert.deepEqual([datos.raiz, datos.nombre, datos.pedido], [carpeta, 'sitio', archivo]);
  assert.deepEqual(readdirSync(carpeta), antes);
});

test('other sites cannot read or write anything', async t => {
  const { url } = await abrir(t);
  const pedir = (ruta, metodo, headers) => new Promise((ok, mal) => {
    const r = request(url + ruta, { method: metodo, headers }, res => res.resume().on('end', () => ok(res.statusCode)));
    r.on('error', mal).end(metodo === 'POST' ? 'x' : undefined);
  });
  for (const ruta of ['/__retoque', '/__retoque/proyecto', '/__retoque/editor.js']) {
    assert.equal(await pedir(ruta, 'GET', { 'sec-fetch-site': 'same-origin' }), 200);
    assert.equal(await pedir(ruta, 'GET', { 'sec-fetch-site': 'cross-site' }), 404);
    assert.equal(await pedir(ruta, 'GET', { 'sec-fetch-site': 'same-site' }), 404);
    assert.equal(await pedir(ruta, 'GET', { host: 'evil.test' }), 404);
  }
  assert.equal(await pedir('/__retoque', 'POST', { origin: 'http://evil.test' }), 404);
  assert.equal(await pedir('/__retoque', 'POST', {}), 404);
  assert.equal(await pedir('/__retoque', 'DELETE', { origin: url, 'sec-fetch-site': 'cross-site' }), 404);
});

test('strips the CSP from pages only and leaves the rest as it came', async t => {
  const { url } = await abrir(t);
  const html = await fetch(url, { headers: { accept: 'text/html' } });
  assert.equal(html.headers.get('content-security-policy'), null);
  assert.equal(html.headers.get('permissions-policy'), PERMISOS);
  const sw = await fetch(`${url}/sw.js`, { headers: { 'service-worker': 'script' } });
  assert.equal(await sw.text(), SW);
  assert.equal(sw.headers.get('service-worker-allowed'), '/');
  assert.equal(sw.headers.get('content-security-policy'), CSP);
  assert.equal(sw.headers.get('permissions-policy'), PERMISOS);
});

test('answers --help and --version, and rejects unknown options', () => {
  const correr = (...args) => spawnSync(process.execPath, [BIN, ...args], { encoding: 'utf8' });
  const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.equal(correr('--version').stdout.trim(), version);
  for (const o of ['--help', '-h']) {
    const { status, stdout } = correr(o);
    assert.equal(status, 0);
    assert.match(stdout, /--no-open/);
  }
  const rara = correr('3000', '--abrir');
  assert.equal(rara.status, 1);
  assert.match(rara.stderr, /--abrir/);
});

test('a page left open from another project cannot save here, and streams end with the browser', async t => {
  const { url } = await abrir(t);
  const clave = (await (await fetch(`${url}/__retoque/editor.js`)).text()).match(/__retoqueClave="([0-9a-f]+)"/)[1];
  const mandar = de => fetch(`${url}/__retoque`, { method: 'POST', headers: { origin: url, 'x-retoque': de }, body: 'x' });
  assert.equal((await mandar('otra')).status, 409);
  assert.equal((await fetch(`${url}/__retoque`, { headers: { 'x-retoque': 'otra' } })).status, 409);
  assert.equal((await mandar(clave)).status, 200);

  const corte = new AbortController();
  const vivo = await fetch(`${url}/vivo`, { signal: corte.signal });
  await vivo.body.getReader().read();
  corte.abort();
  for (let i = 0; i < 40 && !pagina.cortado; i++) await new Promise(r => setTimeout(r, 50));
  assert.ok(pagina.cortado);
});
