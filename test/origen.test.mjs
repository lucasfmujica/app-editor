// Where an element comes from: stacks, paths and fibers. The rest needs a browser and a dev server.
import assert from 'node:assert/strict';
import test from 'node:test';
import { cargar } from './cargar.mjs';

const { correr, cuadro, firma, leerPila, llamadas, modulos, origen, ruta, vigente } = await cargar('src/origen.ts');

test('reads a frame as each browser writes it', () => {
  const de = r => { const c = cuadro(r); return c && [c.nombre, c.url, c.linea, c.columna]; };
  assert.deepEqual(de('    at Card (http://localhost:5173/src/Card.jsx?t=1:17:30)'), ['Card', 'http://localhost:5173/src/Card.jsx?t=1', 17, 30]);
  assert.deepEqual(de('    at http://localhost:5173/src/(grupo)/App.jsx:47:32'), ['', 'http://localhost:5173/src/(grupo)/App.jsx', 47, 32]);
  assert.deepEqual(de('    at async Page (about://React/Server/file:///a/b.js?3:76:264)'), ['Page', 'about://React/Server/file:///a/b.js?3', 76, 264]);
  assert.deepEqual(de('    at Cli (webpack-internal:///(app-pages-browser)/./app/Cli.tsx:22:88)'), ['Cli', 'webpack-internal:///(app-pages-browser)/./app/Cli.tsx', 22, 88]);
  assert.deepEqual(de('Cli@http://localhost:3000/_next/x.js:12:214'), ['Cli', 'http://localhost:3000/_next/x.js', 12, 214]);
  assert.deepEqual(de('App/<@http://localhost:5173/@fs/a/App.jsx:4:2'), ['App/<', 'http://localhost:5173/@fs/a/App.jsx', 4, 2]);
  assert.deepEqual(de('http://localhost:5173/@fs/a/App.jsx:4:2'), ['', 'http://localhost:5173/@fs/a/App.jsx', 4, 2]);
  for (const r of ['Error: react-stack-top-frame', '    at Array.map (<anonymous>)', '    at Array.map (<anonymous>:1:18)', 'map@[native code]', '']) assert.equal(cuadro(r), null, r);
});

test('keeps the project frames, between the JSX and React', () => {
  const V = 'http://localhost:5173/node_modules/.vite/deps';
  const chrome = `Error: react-stack-top-frame
    at exports.jsxDEV (${V}/react_jsx-dev-runtime.js?v=1:196:25)
    at http://localhost:5173/src/App.jsx:47:32
    at Array.map (<anonymous>)
    at App (http://localhost:5173/src/App.jsx:47:5)
    at Object.react_stack_bottom_frame (${V}/react-dom_client.js?v=2:14132:12)
    at otro (http://localhost:5173/src/main.jsx:1:1)`;
  const safari = `exports.jsxDEV@${V}/react_jsx-dev-runtime.js?v=1:196:25
@http://localhost:5173/src/App.jsx:47:32
map@[native code]
App@http://localhost:5173/src/App.jsx:47:5
react_stack_bottom_frame@${V}/react-dom_client.js?v=2:14132:12`;
  for (const pila of [chrome, safari]) {
    const { dev, cuadros } = leerPila(pila);
    assert.equal(dev, true);
    assert.deepEqual(cuadros.map(c => [c.linea, c.columna]), [[47, 32], [47, 5]]);
  }
  const lib = leerPila(`Error\n    at exports.jsx (${V}/jsx-runtime.js:1:1)\n    at Link (http://localhost:3000/_next/static/chunks/_a._.js:5:1)\n    at x (http://localhost:3000/_next/static/chunks/node_modules_next_dist_1._.js:9:9)`);
  assert.deepEqual([lib.dev, lib.cuadros.length], [false, 1]);
});

test('writes paths as the project does', () => {
  const R = '/casa/mi app';
  const casos = [
    ['/casa/mi app/src/A.jsx', 'src/A.jsx'],
    ['/casa/mi app2/src/A.jsx', '/casa/mi app2/src/A.jsx'],
    ['file:///casa/mi%20app/app/(grupo)/%5Bslug%5D/page.tsx', 'app/(grupo)/[slug]/page.tsx'],
    ['http://localhost:5173/src/%C3%91and%C3%BA.jsx?t=12', 'src/Ñandú.jsx'],
    ['http://localhost:5173/@fs/casa/mi%20app/src/A.jsx?v=1', 'src/A.jsx'],
    ['http://localhost:5173/@fs/casa/ui/B.jsx', '/casa/ui/B.jsx'],
    ['webpack-internal:///(app-pages-browser)/./app/Cli.tsx', 'app/Cli.tsx'],
    ['about://React/Server/webpack-internal:///(rsc)/./app/page.tsx?8', 'app/page.tsx'],
    ['webpack://_N_E/./app/Cli.tsx?1a2b', 'app/Cli.tsx'],
    ['[project]/app/Cli.tsx', 'app/Cli.tsx'],
    ['turbopack:///[project]/app/[slug]/Cli.tsx', 'app/[slug]/Cli.tsx'],
    ['../ui/B.tsx', '/casa/ui/B.tsx'],
    ['./app/../app/x.tsx', 'app/x.tsx'],
    ['src/100%.jsx', 'src/100%.jsx'],
    ['/casa/mi app/node_modules/lib/i.js', null],
    ['../node_modules/lib/i.js', null],
    ['webpack-internal:///(rsc)/./node_modules/next/dist/x.js', null],
    ['/casa/mi app/.next/dev/server/chunks/a.js', null],
    ['[turbopack]/browser/dev/hmr.ts', null],
    ['node:internal/x', null],
    ['<anonymous>', null],
  ];
  for (const [cruda, bien] of casos) assert.equal(ruta(cruda, R), bien, cruda);
  assert.equal(ruta('http://localhost/app/src/A.jsx', '', '/app/'), 'src/A.jsx');
  assert.equal(ruta('/casa/x/A.jsx'), '/casa/x/A.jsx');
});

test('Windows paths', () => {
  const R = 'C:\\casa\\app';
  assert.equal(ruta('C:\\casa\\app\\src\\A.jsx', R), 'src/A.jsx');
  assert.equal(ruta('c:/casa/app/src/A.jsx', R), 'src/A.jsx');
  assert.equal(ruta('file:///C:/casa/app/src/%5Bid%5D.tsx', R), 'src/[id].tsx');
  assert.equal(ruta('http://localhost:5173/@fs/C:/casa/ui/B.jsx', R), 'C:/casa/ui/B.jsx');
  assert.equal(ruta('..\\ui\\B.tsx'.replaceAll('\\', '/'), R), 'C:/casa/ui/B.tsx');
});

test('follows a Turbopack module when the file around it changes', () => {
  const modulo = (id, n, cuerpo) => `"[project]/${id} [app-client] (ecmascript)",((__turbopack_context__) => {\n${cuerpo}\nlineNumber: ${n}\n}),\n`;
  const antes = `push([x,${modulo('a.tsx', 1, 'a')}${modulo('b.tsx', 2, 'b\nb')}]);`;
  const ahora = `push([x,${modulo('a.tsx', 1, 'a\nnuevo\na')}${modulo('b.tsx', 9, 'b\nb')}]);`;
  assert.deepEqual([...modulos(antes).values()].map(m => m.linea), [1, 5]);
  assert.equal(correr(antes, antes, 3), 3);
  assert.equal(correr(antes, ahora, 7), 9);
  assert.equal(correr(antes, ahora, 2), null);
});

test('picks the live fiber of the two', () => {
  const raiz = { tag: 3 };
  raiz.stateNode = { current: raiz };
  const vieja = { return: raiz };
  const nueva = { return: raiz, alternate: vieja };
  vieja.alternate = nueva;
  raiz.child = { return: raiz, sibling: nueva };
  assert.equal(vigente(vieja), nueva);
  assert.equal(vigente(nueva), nueva);
  const hija = { return: vieja };
  hija.alternate = { return: nueva, alternate: hija };
  nueva.child = hija;
  assert.equal(vigente(hija.alternate), hija);
});

test('reads the original lines written in the code of a component', () => {
  const codigo = `function Cli() { return (0, R["jsxDEV"])("div", { children: [
    (0, R["jsxDEV"])(M["Btn"] /* x */ , {}, void 0, false, { fileName: "[project]/app/Cli.tsx", lineNumber: 11, columnNumber: 9 }, this),
    _jsxDEV(Card, {}, void 0, false, { fileName: _jsxFileName, lineNumber: 12, columnNumber: 9 }, this)
  ] }, void 0, true, { fileName: "[project]/app/Cli.tsx", lineNumber: 8, columnNumber: 5 }, this); }`;
  assert.deepEqual(llamadas(codigo).map(l => [l.que, l.linea]), [['M["Btn"]', 11], ['Card', 12], ['"div"', 8]]);
  assert.equal(llamadas(codigo)[0].archivo, '[project]/app/Cli.tsx');
  assert.deepEqual(llamadas('function App() { return h("p"); }'), []);
});

test('a reused fiber takes the place from the children of its parent', () => {
  const pila = l => ({ stack: `Error\n    at jsxDEV (http://h/node_modules/r.js:1:1)\n    at X (http://h/src/A.jsx:${l}:4)` });
  const raiz = { tag: 3 };
  raiz.stateNode = { current: raiz };
  const props = {};
  const f = { return: raiz, type: 'p', memoizedProps: props, _debugStack: pila(5) };
  f.alternate = { alternate: f, return: raiz };
  raiz.child = f;
  raiz.memoizedProps = { children: ['texto', { _payload: { status: 'fulfilled', value: { type: 'p', props, _debugStack: pila(8) } } }] };
  assert.equal(firma({ __reactFiber$x: f }), 'http://h/src/A.jsx:8:4');
  raiz.memoizedProps = null;
  assert.equal(firma({ __reactFiber$x: f }), 'http://h/src/A.jsx:5:4');
});

test('signature: the place of the JSX, going up from libraries, null outside React', async () => {
  const pila = (quien, url) => ({ stack: `Error\n    at exports.${quien} (http://h/node_modules/r.js:1:1)\n    at X (${url})` });
  const el = f => ({ __reactFiber$x: f });
  const link = { _debugStack: pila('jsxDEV', 'http://h/_next/a.js:9:4') };
  assert.equal(firma(el(link)), 'http://h/_next/a.js:9:4');
  assert.equal(firma(el({ _debugStack: pila('jsx', 'http://h/_next/a.js:500:4'), _debugOwner: link })), 'http://h/_next/a.js:9:4');
  assert.equal(firma(el({ _debugStack: pila('fakeJSXCallSite', 'about://React/Server/file:///a.js?12:3:4') })), 'file:///a.js:3:4');
  const r18 = { _debugSource: { fileName: '/p/src/A.jsx', lineNumber: 4, columnNumber: 2 } };
  assert.equal(firma(el({ _debugOwner: r18 })), '/p/src/A.jsx:4:2');
  assert.deepEqual(await origen(el({ _debugOwner: r18 }), '/p'), { definido: { archivo: 'src/A.jsx', linea: 4, columna: 2 } });
  assert.equal(firma({}), null);
  assert.equal(firma(el({})), null);
  assert.deepEqual(await origen({}), {});
});
