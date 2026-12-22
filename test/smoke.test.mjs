// Opens the editor in front of a tiny site and goes through one request, start to finish.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const BIN = fileURLToPath(new URL('../bin/editor.js', import.meta.url));

test('opens on top of the site and keeps the request in the project', async t => {
  const carpeta = mkdtempSync(join(tmpdir(), 'editor-'));
  const sitio = createServer((_, res) => res.setHeader('content-type', 'text/html').end('<!doctype html><html><body><h1>Hello</h1></body></html>'));
  await new Promise(r => sitio.listen(0, '127.0.0.1', r));
  const editor = spawn(process.execPath, [BIN, String(sitio.address().port), '--no-open'], { cwd: carpeta });
  let salida = '';
  editor.stdout.on('data', d => (salida += d));
  editor.stderr.on('data', d => (salida += d));
  t.after(async () => {
    editor.kill();
    sitio.closeAllConnections();
    sitio.close();
    await new Promise(r => (editor.exitCode === null && editor.signalCode === null ? editor.once('exit', r) : r()));
    rmSync(carpeta, { recursive: true, force: true, maxRetries: 5 });
  });

  let url;
  for (let i = 0; i < 100 && !url; i++) {
    url = salida.match(/http:\/\/localhost:47\d\d/)?.[0];
    if (!url) await new Promise(r => setTimeout(r, 100));
  }
  assert.ok(url, salida);

  const pagina = await (await fetch(url, { headers: { accept: 'text/html' } })).text();
  assert.match(pagina, /<h1>Hello<\/h1>/);
  assert.match(pagina, /__retoque/);
  assert.equal((await fetch(`${url}/__retoque/editor.js`)).status, 200);

  const enviado = await fetch(`${url}/__retoque`, { method: 'POST', headers: { origin: url }, body: '### 1. Heading\n' });
  assert.equal(enviado.status, 200);
  const pedido = join(carpeta, '.retoque', 'pedido.md');
  assert.match(readFileSync(pedido, 'utf8'), /Heading/);
  assert.equal((await (await fetch(`${url}/__retoque`)).json()).pendiente, true);

  rmSync(pedido);
  assert.equal((await (await fetch(`${url}/__retoque`)).json()).pendiente, false);
  assert.equal(existsSync(pedido), false);
});
