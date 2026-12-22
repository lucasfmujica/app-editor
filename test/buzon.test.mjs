// The request's mailbox: where it lives, who may touch it and what each state means.
import assert from 'node:assert/strict';
import { chmodSync, chownSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import test from 'node:test';
import { borrar, dejar, estado, MAXIMO, permitido, ruta } from '../lib/buzon.mjs';

const posix = { skip: process.platform === 'win32' };
const root = { skip: process.getuid?.() !== 0 && 'needs root to create files of another user' };
const modo = r => lstatSync(r).mode & 0o777;
const PERDIDO = { pendiente: false, perdido: true };
const APLICADO = { pendiente: false, perdido: false };

// A project and an empty mailbox of its own for each test.
function preparar(t) {
  const todo = realpathSync(mkdtempSync(join(tmpdir(), 'buzon-')));
  const raiz = join(todo, 'a', 'Mi Páginá');
  mkdirSync(raiz, { recursive: true });
  writeFileSync(join(raiz, 'index.html'), 'hola');
  const antes = process.env.RETOQUE_DIR;
  const base = (process.env.RETOQUE_DIR = join(todo, 'retoque'));
  t.after(() => {
    if (antes === undefined) delete process.env.RETOQUE_DIR;
    else process.env.RETOQUE_DIR = antes;
    rmSync(todo, { recursive: true, force: true });
  });
  return { todo, raiz, base };
}

test('stores the request outside the project, readable only by its owner', async t => {
  const { raiz, base } = preparar(t);
  const archivo = await dejar(raiz, 'uno');
  assert.equal(archivo, await ruta(raiz));
  assert.equal(dirname(dirname(archivo)), base);
  assert.match(basename(dirname(archivo)), /^mi-pagina-[0-9a-f]{8,}$/);
  await dejar(raiz, 'dos');
  assert.equal(readFileSync(archivo, 'utf8'), 'dos');
  assert.deepEqual(readdirSync(dirname(archivo)), ['pedido.md']);
  assert.deepEqual(readdirSync(raiz), ['index.html']);
  if (posix.skip) return;
  assert.equal(modo(base), 0o700);
  assert.equal(modo(dirname(archivo)), 0o700);
  assert.equal(modo(archivo), 0o600);
});

test('lives in /tmp/retoque by default', posix, async t => {
  const { raiz } = preparar(t);
  delete process.env.RETOQUE_DIR;
  assert.match(await ruta(raiz), /^\/tmp\/retoque(-\d+)?\/mi-pagina-[0-9a-f]{8,}\/pedido\.md$/);
});

test('two folders with the same name do not collide', async t => {
  const { todo, raiz } = preparar(t);
  const otra = join(todo, 'b', basename(raiz));
  mkdirSync(otra, { recursive: true });
  const [uno, dos] = [await dejar(raiz, 'uno'), await dejar(otra, 'dos')];
  assert.notEqual(uno, dos);
  assert.equal(readFileSync(uno, 'utf8'), 'uno');
  assert.equal(readFileSync(dos, 'utf8'), 'dos');
});

test('a link to the project is the same project', posix, async t => {
  const { todo, raiz } = preparar(t);
  symlinkSync(raiz, join(todo, 'enlace'));
  assert.equal(await ruta(join(todo, 'enlace')), await ruta(raiz));
});

test('tells applied from lost', async t => {
  const { raiz } = preparar(t);
  assert.deepEqual(await estado(raiz), PERDIDO);
  const archivo = await dejar(raiz, 'x');
  assert.deepEqual(await estado(raiz), { pendiente: true, perdido: false });
  rmSync(archivo);
  assert.deepEqual(await estado(raiz), APLICADO);
  await dejar(raiz, 'x');
  await borrar(raiz);
  assert.deepEqual(await estado(raiz), APLICADO);
  rmSync(dirname(archivo), { recursive: true });
  assert.deepEqual(await estado(raiz), PERDIDO);
  await borrar(raiz);
  assert.equal(existsSync(dirname(archivo)), false);
});

test('rejects empty and oversized requests without creating anything', async t => {
  const { raiz, base } = preparar(t);
  assert.equal(await dejar(raiz, ''), null);
  assert.equal(await dejar(raiz, 'x'.repeat(MAXIMO + 1)), null);
  assert.equal(existsSync(base), false);
});

test('refuses links in the base, the folder and the file', posix, async t => {
  const { todo, raiz, base } = preparar(t);
  const ajeno = join(todo, 'ajeno');
  mkdirSync(ajeno, { mode: 0o700 });
  const carpeta = dirname(await ruta(raiz));
  const victima = join(ajeno, 'victima');
  writeFileSync(victima, 'intacto');

  const rechaza = async () => {
    await assert.rejects(dejar(raiz, 'x'), /enlace simbólico/);
    await assert.rejects(borrar(raiz), /enlace simbólico/);
    assert.deepEqual(await estado(raiz), PERDIDO);
    assert.deepEqual(readdirSync(ajeno), ['victima']);
    assert.equal(readFileSync(victima, 'utf8'), 'intacto');
  };
  symlinkSync(ajeno, base);
  await rechaza();
  rmSync(base);
  mkdirSync(base, { mode: 0o700 });
  symlinkSync(ajeno, carpeta);
  await rechaza();
  rmSync(carpeta);
  mkdirSync(carpeta, { mode: 0o700 });
  symlinkSync(victima, join(carpeta, 'pedido.md'));
  await rechaza();
  // Dangling: it must not create the target either.
  rmSync(join(carpeta, 'pedido.md'));
  symlinkSync(join(ajeno, 'nuevo'), join(carpeta, 'pedido.md'));
  await rechaza();
});

test('refuses a base others can write to, and leaves its mode alone', posix, async t => {
  const { raiz, base } = preparar(t);
  mkdirSync(base);
  chmodSync(base, 0o777);
  await assert.rejects(dejar(raiz, 'x'), /Otros usuarios/);
  assert.equal(modo(base), 0o777);
});

test('uses its own base when the shared one belongs to someone else', root, async t => {
  const { raiz, base } = preparar(t);
  mkdirSync(base, { mode: 0o700 });
  chownSync(base, 12345, 12345);
  assert.ok((await dejar(raiz, 'x')).startsWith(`${base}-0/`));
  assert.deepEqual(readdirSync(base), []);
  chownSync(`${base}-0`, 12345, 12345);
  await assert.rejects(dejar(raiz, 'x'), /otro usuario/);
});

test('refuses a folder or a file of someone else', root, async t => {
  const { raiz } = preparar(t);
  const archivo = await dejar(raiz, 'x');
  chownSync(archivo, 12345, 12345);
  await assert.rejects(dejar(raiz, 'y'), /otro usuario/);
  chownSync(archivo, 0, 0);
  chownSync(dirname(archivo), 12345, 12345);
  await assert.rejects(dejar(raiz, 'y'), /otro usuario/);
  assert.deepEqual(await estado(raiz), PERDIDO);
});

test('only the page itself, on localhost', () => {
  const host = 'localhost:4747';
  const origen = `http://${host}`;
  assert.equal(permitido({ metodo: 'GET', host, origen: undefined }), true);
  assert.equal(permitido({ metodo: 'POST', host, origen }), true);
  assert.equal(permitido({ metodo: 'POST', host, origen: undefined }), false);
  assert.equal(permitido({ metodo: 'DELETE', host, origen: 'http://localhost:3000' }), false);
  assert.equal(permitido({ metodo: 'GET', host: 'evil.test', origen: undefined }), false);
  for (const sitio of ['same-origin', 'none']) assert.equal(permitido({ metodo: 'GET', host, origen: undefined, sitio }), true);
  for (const sitio of ['cross-site', 'same-site', '']) assert.equal(permitido({ metodo: 'GET', host, origen: undefined, sitio }), false);
  assert.equal(permitido({ metodo: 'POST', host, origen, sitio: 'cross-site' }), false);
});
