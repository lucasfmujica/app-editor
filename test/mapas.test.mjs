// Source maps: the decoder against maps made by esbuild, and the shapes dev servers use.
import assert from 'node:assert/strict';
import test from 'node:test';
import { transform } from 'esbuild';
import { cargar } from './cargar.mjs';

const { buscar, mapaIncluido, urlDelMapa } = await cargar('src/mapas.ts');
const FUENTE = `const ñ = "😀";

export function A() {
  return <p>{ñ}</p>;
}

export const B = () => <b className="x"><i>uno</i><i>dos</i></b>;
`;
const compilar = (sourcemap, mas = {}) => transform(FUENTE, { loader: 'jsx', sourcemap, sourcefile: 'src/Ñandú.jsx', ...mas });
/** Line (from 1) and column (from 0) of the nth appearance of a text. */
const lugar = (texto, que, n = 0) => {
  let i = -1;
  for (let k = 0; k <= n; k++) i = texto.indexOf(que, i + 1);
  const antes = texto.slice(0, i).split('\n');
  return [antes.length, antes.at(-1).length];
};

test('finds line and column, also when everything is in one line', async () => {
  for (const minifyWhitespace of [false, true]) {
    const { code, map } = await compilar('external', { minifyWhitespace, charset: 'utf8' });
    for (const [generado, original, n] of [['"p"', '<p', 0], ['"b"', '<b', 0], ['"i"', '<i', 1]]) {
      const p = buscar(JSON.parse(map), ...lugar(code, generado, n));
      const [linea, columna] = lugar(FUENTE, original, n);
      assert.equal(p.linea, linea);
      assert.ok(Math.abs(p.columna - columna) <= 1, `${generado}: ${p.columna} / ${columna}`);
      assert.equal(p.fuente, 'src/Ñandú.jsx');
    }
  }
});

test('uses the closest mapping before the column, on that same line', () => {
  // Line 1: column 4 → 1:0, column 10 → 3:2. Line 2 has nothing. Line 3: column 0 → 4:0, column 5 has no source.
  const mapa = { sources: ['a.js'], mappings: 'IAAA,MAEE;;AACF,K' };
  assert.equal(buscar(mapa, 1, 3), null);
  assert.deepEqual([buscar(mapa, 1, 9).linea, buscar(mapa, 1, 10).linea, buscar(mapa, 1, 99).columna], [1, 3, 2]);
  assert.equal(buscar(mapa, 2, 5), null);
  assert.equal(buscar(mapa, 3, 4).linea, 4);
  assert.equal(buscar(mapa, 3, 5), null);
  assert.equal(buscar(mapa, 9, 0), null);
  assert.equal(buscar({ sources: ['a.js'], mappings: 'A*A' }, 1, 0), null);
  assert.equal(buscar({}, 1, 0), null);
});

test('sections: moves the line, and the column only on the first one', () => {
  const uno = { sources: ['uno.js'], mappings: 'AAAA;AACA' };
  const dos = { sources: ['dos.js'], mappings: 'AAAA,IAAI;IACA', ignoreList: [0] };
  const mapa = { sections: [{ offset: { line: 2, column: 0 }, map: uno }, { offset: { line: 3, column: 7 }, map: dos }] };
  assert.equal(buscar(mapa, 1, 0), null);
  assert.deepEqual(buscar(mapa, 4, 6), { fuente: 'uno.js', linea: 2, columna: 0, ignorada: false });
  assert.deepEqual(buscar(mapa, 4, 11), { fuente: 'dos.js', linea: 1, columna: 4, ignorada: true });
  assert.equal(buscar(mapa, 5, 3), null);
  assert.equal(buscar(mapa, 5, 4).linea, 2);
});

test('sourceRoot goes only before relative sources', () => {
  const de = (sourceRoot, fuente) => buscar({ sourceRoot, sources: [fuente], mappings: 'AAAA' }, 1, 0).fuente;
  assert.equal(de('/src/', 'a.js'), '/src/a.js');
  assert.equal(de('/src', 'file:///x/a.js'), 'file:///x/a.js');
  assert.equal(de('', 'a.js'), 'a.js');
  assert.equal(buscar({ sources: [null], mappings: 'AAAA' }, 1, 0), null);
});

test('reads the map that comes inside the file, in UTF-8', async () => {
  const { code } = await compilar('inline');
  const mapa = mapaIncluido(urlDelMapa(code));
  assert.deepEqual(mapa.sources, ['src/Ñandú.jsx']);
  assert.equal(mapa.sourcesContent[0], FUENTE);
  assert.deepEqual(mapaIncluido(`data:application/json,${encodeURIComponent('{"sources":["ñ"]}')}`), { sources: ['ñ'] });
  assert.equal(mapaIncluido('data:application/json;base64,@@'), null);
  assert.equal(mapaIncluido('a.js.map'), null);
});

test('takes the last sourceMappingURL, only from a comment', () => {
  assert.equal(urlDelMapa('//# sourceMappingURL=a.map\nx\n//# sourceMappingURL=b.map\n'), 'b.map');
  assert.equal(urlDelMapa('a{}/*# sourceMappingURL=a.css.map */'), 'a.css.map');
  assert.equal(urlDelMapa('const s = "sourceMappingURL=" + x;'), null);
  assert.equal(urlDelMapa('nada'), null);
});
