// Un documento mínimo para probar en Node lo que lee la página, sin sumar jsdom.
// Entiende los selectores que arma src/webflow.ts: `#id`, `.clase`, `tag`, `:nth-of-type(n)`, espacio y `>`,
// más `*` y `[attr]`, `[attr^='x']`, `[attr*='x']` y listas con coma.
class Nodo {
  constructor(tag, attrs, hijos) {
    Object.assign(this, { tagName: tag.toUpperCase(), attrs, children: hijos, parentElement: null });
    for (const h of hijos) h.parentElement = this;
  }
  get id() { return this.attrs.id ?? ''; }
  get classList() { return (this.attrs.class ?? '').split(/\s+/).filter(Boolean); }
  hasAttribute(k) { return k in this.attrs; }
  getAttribute(k) { return this.attrs[k] ?? null; }
  closest(s) { for (let n = this; n; n = n.parentElement) if (cumple(n, s)) return n; return null; }
}

/** `h('div.card.is-big#uno', { data: 1 }, ...hijos)` */
export function h(que, ...resto) {
  const attrs = resto[0] && !(resto[0] instanceof Nodo) ? { ...resto.shift() } : {};
  const [, tag, cola] = que.match(/^([a-z0-9]+)(.*)$/);
  const clases = [...cola.matchAll(/\.([^.#]+)/g)].map((m) => m[1]);
  const id = cola.match(/#([^.#]+)/)?.[1];
  return new Nodo(tag, { ...(clases.length && { class: clases.join(' ') }), ...(id && { id }), ...attrs }, resto);
}

const PIEZA = /\*|#((?:\\.|[\w-])+)|\.((?:\\.|[\w-])+)|:nth-of-type\((\d+)\)|\[([\w-]+)(?:([*^]?)='([^']*)')?\]|([a-z][a-z0-9]*)/gy;
const limpio = (s) => s.replace(/\\(.)/g, '$1');
function pieza(n, s) {
  let fin = 0;
  for (const m of s.matchAll(PIEZA)) {
    fin = m.index + m[0].length;
    const [, id, clase, nth, attr, op, valor, tag] = m;
    if (id && n.id !== limpio(id)) return false;
    if (clase && !n.classList.includes(limpio(clase))) return false;
    if (tag && n.tagName.toLowerCase() !== tag) return false;
    if (nth && n.parentElement?.children.filter((x) => x.tagName === n.tagName).indexOf(n) !== nth - 1) return false;
    if (attr && !(op === '*' ? n.getAttribute(attr)?.includes(valor) : op === '^' ? n.getAttribute(attr)?.startsWith(valor) : op === '' ? n.getAttribute(attr) === valor : n.hasAttribute(attr))) return false;
  }
  if (fin !== s.length) throw new SyntaxError(`selector: ${s}`);
  return true;
}
function cumple(n, selector) {
  return selector.split(/,\s*/).some((uno) => {
    const pasos = uno.replace(/\s*>\s*/g, ' > ').split(' ');
    const ver = (x, i) => {
      if (!x || !pieza(x, pasos[i])) return false;
      if (!i) return true;
      if (pasos[i - 1] === '>') return ver(x.parentElement, i - 2);
      for (let a = x.parentElement; a; a = a.parentElement) if (ver(a, i - 1)) return true;
      return false;
    };
    return ver(n, pasos.length - 1);
  });
}

export const todos = (n) => [n, ...n.children.flatMap(todos)];

/** Pone `document` y `CSS` y devuelve el documento. */
export function poner(attrs, ...hijos) {
  const body = h('body', ...hijos);
  const documentElement = h('html', attrs, h('head'), body);
  const querySelectorAll = (s) => todos(documentElement).filter((n) => cumple(n, s));
  globalThis.document = { documentElement, body, querySelectorAll, querySelector: (s) => querySelectorAll(s)[0] ?? null, createElement: () => ({ getContext: () => null }) };
  globalThis.CSS = { escape: (s) => s.replace(/^\d/, (c) => `\\3${c} `).replace(/[^\w\\ -]/g, '\\$&') };
  return globalThis.document;
}
