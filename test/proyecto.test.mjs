// What the request says about the project, read from throwaway projects.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { ruta } from '../lib/buzon.mjs';
import { proyecto } from '../lib/proyecto.mjs';

function carpeta(t, archivos) {
  const raiz = realpathSync(mkdtempSync(join(tmpdir(), 'proyecto-')));
  t.after(() => rmSync(raiz, { recursive: true, force: true }));
  for (const [nombre, contenido] of Object.entries(archivos)) {
    mkdirSync(dirname(join(raiz, nombre)), { recursive: true });
    writeFileSync(join(raiz, nombre), typeof contenido === 'string' ? contenido : JSON.stringify(contenido));
  }
  return raiz;
}

test('reads name, stack, rules and texts, and writes nothing', async t => {
  const raiz = carpeta(t, {
    'package.json': {
      name: 'mi-web',
      dependencies: { lenis: '1', gsap: '^3', 'next-intl': '4', react: '^18.0.0', next: '^15.0.0', 'react-i18next': '1' },
      devDependencies: { tailwindcss: '^4.1.0', vite: '^8', vitest: '4' },
    },
    'node_modules/next/package.json': { version: '16.0.3' },
    'node_modules/react/package.json': { version: '19.2.0' },
    'CLAUDE.md': '', '.claude/CLAUDE.md': '', 'AGENTS.md': '',
    'messages/es.json': {}, 'messages/en.json': {}, 'messages/leer.txt': '',
    'public/locales/pt-BR/common.json': {}, 'public/locales/pt-BR/hondo/no.json': {}, 'public/locales/borradores/no.json': {},
  });
  const antes = readdirSync(raiz, { recursive: true }).sort();
  assert.deepEqual(await proyecto(raiz), {
    raiz,
    nombre: 'mi-web',
    stack: ['Next 16', 'React 19', 'Tailwind v4', 'next-intl', 'i18next', 'GSAP', 'Lenis'],
    reglas: ['CLAUDE.md', '.claude/CLAUDE.md', 'AGENTS.md'],
    textos: ['messages/en.json', 'messages/es.json', 'public/locales/pt-BR/common.json'],
    pedido: await ruta(raiz),
  });
  assert.deepEqual(readdirSync(raiz, { recursive: true }).sort(), antes);
});

test('shows Vite next to Next only with its own config', async t => {
  const deps = { dependencies: { next: '16', vite: '~8.1.0' } };
  assert.deepEqual((await proyecto(carpeta(t, { 'package.json': deps, 'vitest.config.ts': '' }))).stack, ['Next 16']);
  assert.deepEqual((await proyecto(carpeta(t, { 'package.json': deps, 'vite.config.ts': '' }))).stack, ['Next 16', 'Vite 8']);
});

test('understands ranges, and leaves out versions it cannot know', async t => {
  const raiz = carpeta(t, { 'package.json': { dependencies: { vite: 'npm:rolldown-vite@7.1.0', astro: '>=5.0 <6', react: 'catalog:', tailwindcss: 'latest', '@studio-freight/lenis': '*' } } });
  assert.deepEqual((await proyecto(raiz)).stack, ['Vite 7', 'Astro 5', 'React', 'Tailwind', 'Lenis']);
});

test('in a monorepo looks up to the repo, and no further', async t => {
  const todo = carpeta(t, {
    'CLAUDE.md': '',
    'repo/.git/HEAD': '', 'repo/CLAUDE.md': '', 'repo/node_modules/react/package.json': { version: '19.0.0' },
    'repo/apps/web/AGENTS.md': '', 'repo/apps/web/package.json': { dependencies: { react: 'workspace:*' } },
  });
  const p = await proyecto(join(todo, 'repo/apps/web'));
  assert.deepEqual(p.reglas, ['AGENTS.md', '../../CLAUDE.md']);
  assert.deepEqual(p.stack, ['React 19']);
});

test('through a link, everything is relative to the real folder', { skip: process.platform === 'win32' }, async t => {
  const todo = carpeta(t, { 'repo/.git/HEAD': '', 'repo/AGENTS.md': '', 'repo/web/locales/es.json': {} });
  symlinkSync(join(todo, 'repo/web'), join(todo, 'enlace'));
  const p = await proyecto(join(todo, 'enlace'));
  assert.equal(p.raiz, join(todo, 'repo/web'));
  assert.deepEqual([p.reglas, p.textos], [['../AGENTS.md'], ['locales/es.json']]);
});

test('lists at most twelve texts', async t => {
  const raiz = carpeta(t, Object.fromEntries(Array.from({ length: 20 }, (_, i) => [`locales/es/${String(i).padStart(2, '0')}.json`, {}])));
  const { textos } = await proyecto(raiz);
  assert.equal(textos.length, 12);
  assert.equal(textos[11], 'locales/es/11.json');
});

test('never throws on a broken or missing project', async t => {
  for (const roto of ['{ no', 'null', '[]', '{"name":3,"dependencies":"x","devDependencies":[null]}']) {
    const raiz = carpeta(t, { 'package.json': roto });
    const p = await proyecto(raiz);
    assert.ok(raiz.endsWith(p.nombre));
    assert.deepEqual([p.stack, p.reglas, p.textos], [[], [], []]);
  }
  assert.equal((await proyecto(join(tmpdir(), 'no-existe-nunca'))).nombre, 'no-existe-nunca');
});
