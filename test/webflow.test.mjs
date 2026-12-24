// En un sitio Webflow el selector habla con las clases del sitio, y siempre encuentra a uno solo.
import assert from 'node:assert/strict';
import test from 'node:test';
import { cargar } from './cargar.mjs';
import { h, poner, todos } from './dom.mjs';

const { selector } = await cargar('src/pagina.ts');
const { webflow } = await cargar('src/webflow.ts');
const WF = { 'data-wf-page': 'p1', 'data-wf-site': 's1', 'data-wf-domain': 'www.ejemplo.com' };

const tarjeta = () => h('div.blog_item.w-dyn-item', h('h3.blog_title.heading-style-h4'), h('div.blog_tags', h('div.tag'), h('div.tag')));
const clientFirst = () => [h('div.page-wrapper',
  h('div.nav_component.w-nav', h('a.nav_link.w-nav-link.w--current'), h('a.nav_link.w-nav-link')),
  h('main.main-wrapper',
    h('section.section_hero', h('div.padding-global', h('div.container-large', h('h1'), h('p.text-size-medium'), h('a.button.w-button'), h('a.button.is-secondary.w-button')))),
    h('section.section_blog', h('div.padding-global', h('div.container-large', h('h2.heading-style-h2'), h('div.blog_list.w-dyn-items', tarjeta(), tarjeta(), tarjeta()), h('a.button.w-button')))),
    h('section', h('div', h('div'), h('div'))),
    h('section', h('div', h('div'), h('div')))))];
const lumos = () => [h('div.page_wrap', h('main.page_main#main',
  h('section.hero_wrap.u-section', h('div.hero_contain.u-container', h('div.hero_layout', h('h1.hero_title.u-text-style-h1')))),
  h('section.cards_wrap.u-section', h('div.cards_contain.u-container', h('div.card_wrap', h('h3.card_title.u-text-style-h4')), h('div.card_wrap.is-reversed', h('h3.card_title.u-text-style-h4'))))))];
const mast = () => [h('div.page-wrapper', h('main.page-main',
  h('section.section', h('div.container', h('div.row', h('div.col.col-lg-6', h('h2.h2')), h('div.col.col-lg-6', h('a.button.cc-full'))))),
  h('section.section', h('div.container', h('div.row', h('div.col.col-lg-6', h('h2.h2')), h('div.col.col-lg-6'))))))];

const de = (d, s) => selector(d.querySelector(s));

test('las clases alcanzan cuando identifican al elemento', () => {
  const d = poner(WF, ...clientFirst());
  assert.equal(de(d, '.section_hero'), '.section_hero');
  assert.equal(de(d, '.text-size-medium'), '.text-size-medium');
  assert.equal(de(d, '.is-secondary'), '.button.is-secondary');
  assert.equal(de(d, 'h1'), '.container-large h1');
  assert.equal(de(d, '.section_blog .button'), '.section_blog .button');
});

test('la posición aparece solo si hace falta, en lo que se repite', () => {
  const d = poner(WF, ...clientFirst());
  const [uno, dos] = d.querySelectorAll('.blog_item');
  assert.equal(selector(uno), '.blog_item:nth-of-type(1)');
  assert.equal(selector(dos.children[0]), '.blog_item:nth-of-type(2) .blog_title.heading-style-h4');
  assert.equal(selector(dos.children[1].children[1]), '.blog_item:nth-of-type(2) .tag:nth-of-type(2)');
});

test('ni estados ni clases o ids propios de Webflow', () => {
  const d = poner(WF, ...clientFirst(), h('div.modal.is-open.w-variant-1234', { id: 'w-node-abc' }), h('form.form#contacto', h('div.campo')), h('div.w-richtext', h('ul')));
  assert.equal(de(d, '.w--current'), '.nav_link:nth-of-type(1)');
  assert.equal(de(d, '.modal'), '.modal');
  assert.equal(de(d, 'form'), '#contacto');
  assert.equal(de(d, '.w-richtext'), '.w-richtext');
});

test('las copias del editor no cuentan', () => {
  const d = poner(WF, h('div.a', h('p.texto')), h('div.b', h('p.texto', { 'data-ed-clon': '1' })));
  assert.equal(de(d, '.a p'), '.texto');
});

test('cada elemento de cada framework tiene un selector que lo encuentra solo a él', () => {
  for (const [framework, pagina] of Object.entries({ 'Client-First': clientFirst, Lumos: lumos, Mast: mast })) {
    const d = poner(WF, ...pagina());
    assert.deepEqual(webflow(), { framework, dominio: 'www.ejemplo.com', sitio: 's1' });
    for (const n of todos(d.body).slice(1)) assert.deepEqual(d.querySelectorAll(selector(n)), [n], selector(n));
  }
});

test('Lumos y Mast', () => {
  let d = poner(WF, ...lumos());
  assert.equal(de(d, '.hero_title'), '.hero_title');
  assert.equal(de(d, '.is-reversed .card_title'), '.card_wrap.is-reversed .card_title.u-text-style-h4');
  d = poner(WF, ...mast());
  assert.equal(de(d, '.button'), '.button');
  assert.equal(selector(d.querySelectorAll('.section')[1]), '.section:nth-of-type(2)');
});

test('fuera de Webflow sigue la ruta de siempre', () => {
  const pagina = () => h('div#root', h('main', h('section.card'), h('section.card')));
  let d = poner({}, pagina());
  assert.equal(webflow(), null);
  assert.equal(selector(d.querySelectorAll('.card')[1]), '#root > main > section:nth-of-type(2)');
  // Una app de React que heredó las marcas de una exportación de Webflow se edita en su código.
  d = poner(WF, pagina());
  d.body.children[0].__reactContainer$abc = {};
  assert.equal(webflow(), null);
  assert.equal(selector(d.querySelectorAll('.card')[1]), '#root > main > section:nth-of-type(2)');
});
