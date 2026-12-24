// The parts of src/tokens.ts that read CSS text. What needs a real page is not here.
import assert from 'node:assert/strict';
import test from 'node:test';
import { cargar } from './cargar.mjs';

const t = await cargar('src/tokens.ts');
const M = { rem: 16, em: 20, vw: 1000, vh: 800 };

test('without a document it answers empty instead of throwing', () => {
  assert.deepEqual(t.cortes(), []);
  assert.equal(t.baseDeAnchos(), null);
  assert.equal(t.tema(), 'claro');
  assert.deepEqual(t.candidatos({}, 'color', '#fff'), []);
  assert.deepEqual(t.sugeridos({}, 'color'), []);
});

test('breakpoints come out of every way of writing a media query', () => {
  for (const [media, esperado] of [
    ['(min-width: 640px)', [640]],
    ['(max-width: 767.98px)', [768]],
    ['screen and (max-width: 767px)', [768]],
    ['(max-width: 768px)', [768]],
    ['(max-width: 991px)', [992]],
    ['(max-width: 479px)', [480]],
    ['(width >= 48rem)', [768]],
    ['(width < 40rem)', [640]],
    ['(40rem <= width < 64rem)', [1024, 640]],
    ['not all and (min-width: 640px)', [640]],
    ['(min-width: 48em) and (max-width: 1023.98px)', [768, 1024]],
    ['(min-width: 100px)', []],
    ['(max-width: 9999px)', []],
    ['(min-height: 700px)', []],
    ['(max-device-width: 700px)', []],
    ['print and (max-width: 700px)', []],
    ['(prefers-color-scheme: dark)', []],
  ]) assert.deepEqual(t.cortesDe(media), esperado, media);
});

test('each breakpoint knows whether its rule applies from there up or down', () => {
  for (const [media, esperado] of [
    ['(min-width: 640px)', ['min']],
    ['(max-width: 479px)', ['max']],
    ['(width >= 48rem)', ['min']],
    ['(width < 40rem)', ['max']],
    ['(40rem <= width < 64rem)', ['max', 'min']],
    ['(64rem > width)', ['max']],
    ['not all and (min-width: 640px)', ['max']],
  ]) assert.deepEqual(t.limitesDe(media).map(x => x.lado), esperado, media);
});

test('mobile first, Webflow, or not known', () => {
  const de = (minimos, maximos, x = {}) => t.baseDe({ webflow: false, tailwind: false, minimos: new Set(minimos), maximos: new Set(maximos), ...x });
  assert.equal(de([640, 1024], []), 'mobile');
  assert.equal(de([640], [600], { tailwind: true }), 'mobile');
  assert.equal(de([1280], [992, 768, 480], { webflow: true }), 'webflow');
  assert.equal(de([], [], { webflow: true, tailwind: true }), 'webflow');
  assert.equal(de([640], [600]), null);
  assert.equal(de([], [768]), null);
  assert.equal(de([], []), null);
  assert.deepEqual(t.cortesWebflow(new Set()), [480, 768, 992]);
  assert.deepEqual(t.cortesWebflow(new Set([640, 1280, 1920])), [480, 768, 992, 1280, 1920]);
});

test('lengths resolve to px, and what cannot be known does not', () => {
  for (const [texto, n, u] of [
    ['1rem', 16, 'px'],
    ['.5em', 10, 'px'],
    ['-8px', -8, 'px'],
    ['1.5', 1.5, ''],
    ['calc(1rem * 1.5)', 24, 'px'],
    ['calc(0.625rem - 2px)', 8, 'px'],
    ['calc((1rem + 4px) / 2)', 10, 'px'],
    ['calc(1rem * -1)', -16, 'px'],
    ['calc(1.25 / 0.5)', 2.5, ''],
    ['clamp(1rem, 4vw, 3rem)', 40, 'px'],
    ['min(10px, 1rem, 12px)', 10, 'px'],
  ]) assert.deepEqual(t.largo(texto, M), { n, u }, texto);
  for (const texto of ['50%', 'calc(100% - 1rem)', '2cqw', 'calc(1rem + 2)', 'calc(1px * 2px)', 'calc(infinity * 1px)', 'auto', '1rem 2rem', '', 'calc(1rem'])
    assert.equal(t.largo(texto, M), null, texto);
});

test('variables are replaced, with their fallback when missing', () => {
  const v = { '--a': '1px', '--b': 'var(--a)', '--x.5': '6px', '--c': 'var(--c)' };
  const leer = n => v[n] ?? '';
  assert.equal(t.sustituir('calc(var(--b) * 2)', leer), 'calc(1px * 2)');
  assert.equal(t.sustituir('var(--no, rgb(0, 0, 0))', leer), 'rgb(0, 0, 0)');
  assert.equal(t.sustituir('var(--no, var(--a))', leer), '1px');
  assert.equal(t.sustituir('var(--x\\.5)', leer), '6px');
  assert.equal(t.sustituir('var(--no)', leer), null);
  assert.equal(t.sustituir('var(--c)', leer), null);
});

test('declarations survive data URLs and strings', () => {
  assert.deepEqual(t.declaraciones('background: url("data:a;b"); content: ";"; --x: a:b;'), [['background', 'url("data:a;b")'], ['content', '";"'], ['--x', 'a:b']]);
  assert.deepEqual(t.partir('light-dark(#fff, #000), red', ','), ['light-dark(#fff, #000)', 'red']);
});

test('a class counts only when it does one thing', () => {
  const de = (o, tw) => t.unicoEfecto(new Map(Object.entries(o)), tw);
  assert.deepEqual(de({ color: 'red' }), ['color', 'red']);
  assert.deepEqual(de({ background: 'var(--a)' }), ['background-color', 'var(--a)']);
  assert.deepEqual(de({ 'padding-left': '1rem', 'padding-right': '1rem' }), ['padding-inline', '1rem']);
  assert.deepEqual(de({ '--tw-bg-opacity': '1', 'background-color': 'hsl(var(--a))' }), ['background-color', 'hsl(var(--a))']);
  assert.deepEqual(de({ 'font-size': '1rem', 'line-height': '1.5' }, true), ['font-size', '1rem']);
  assert.equal(de({ 'font-size': '1rem', 'line-height': '1.5' }), null);
  assert.equal(de({ color: 'red', padding: '1px' }), null);
  assert.equal(de({ color: 'red !important' }), null);
});

test('names say what a variable is for', () => {
  for (const [nombre, q] of [
    ['--text-sm', 'letra'], ['--font-size-lg', 'letra'], ['--radius-lg', 'radio'], ['--space-4', 'espacio'], ['--_brand---spacing--large', 'espacio'], ['--section-padding', 'espacio'],
    ['--font-weight-bold', 'peso'], ['--leading-tight', 'interlinea'], ['--text-line-height', 'interlinea'], ['--tracking-wide', 'interletra'], ['--container-md', 'medida'],
    ['--border-width', 'borde'], ['--shadow-blur', 'otro'], ['--breakpoint-md', 'otro'], ['--size-4', 'size'], ['--step-2', 'suelto'],
  ]) assert.equal(t.deQue(nombre), q, nombre);
});

test('theme signals and Tailwind roots', () => {
  assert.equal(t.señal('font-sans dark'), 'oscuro');
  assert.equal(t.señal('darkMode'), 'oscuro');
  assert.equal(t.señal('tema-claro'), 'claro');
  assert.equal(t.señal('highlight'), null);
  assert.equal(t.señal('light dark'), null);
  for (const [prop, raiz] of [
    ['padding-top', 'pt'], ['margin-inline', 'mx'], ['padding', 'p'], ['row-gap', 'gap-y'], ['border-color', 'border'], ['border-top-width', 'border-t'],
    ['border-radius', 'rounded'], ['border-top-left-radius', 'rounded-tl'], ['background-color', 'bg'], ['z-index', null],
  ]) assert.equal(t.raizDe(prop), raiz, prop);
});
