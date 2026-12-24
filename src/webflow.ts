// Lo propio de un sitio Webflow: reconocerlo, saber qué framework de clases usa y
// armar selectores con esas clases. Solo lee.

import type { Webflow } from "./contratos";

const raiz = () => document.documentElement;
const deReact = (x: object) => Object.keys(x).some((k) => k.startsWith("__react"));

// Webflow marca el <html> de cada página publicada o exportada. Una app de React que heredó esas marcas
// se edita en su código: manda React, que se reconoce en el documento o en lo que cuelga de <body>.
export const esWebflow = (): boolean =>
  (raiz().hasAttribute("data-wf-site") || raiz().hasAttribute("data-wf-page") || !!document.querySelector("meta[name='generator'][content^='Webflow']")) && ![document, raiz(), document.body, ...document.body.children].some(deReact);

// Lumos va primero: sus marcas no las usa nadie más. `page-wrapper` no sirve: lo usan Client-First y Mast.
const FRAMEWORKS: [NonNullable<Webflow["framework"]>, string][] = [
  ["Lumos", ".u-container, .u-section, .page_wrap, [class*='u-text-style-']"],
  ["Client-First", ".padding-global, .main-wrapper, [class*='padding-section-'], [class*='heading-style-']"],
  ["Mast", ".page-main, .container > .row > .col, [class^='cc-'], [class*=' cc-']"],
];

export function webflow(): Webflow | null {
  if (!esWebflow()) return null;
  const framework = FRAMEWORKS.find(([, s]) => document.querySelector(s))?.[0];
  const dominio = raiz().getAttribute("data-wf-domain");
  const sitio = raiz().getAttribute("data-wf-site");
  return { ...(framework && { framework }), ...(dominio && { dominio }), ...(sitio && { sitio }) };
}

// Las que aparecen y se van con el uso (menú abierto, enlace actual, slide activo) no sirven para volver a encontrarlo.
const DE_ESTADO = /^w--|^((is|cc)-)?(active|open|opened|current|visible|hidden|scrolled|loaded|animating)$|^(is-list-active|fs-[\w-]*active|pin-spacer|lenis.*)$|^swiper-(initialized|horizontal|vertical|backface-hidden|slide-(active|prev|next|visible|fully-visible|duplicate.*))$|^w-variant-/;
const DE_WEBFLOW = /^w-/;

function clases(el: Element): string[] {
  const todas = [...el.classList].filter((c) => !DE_ESTADO.test(c));
  const propias = todas.filter((c) => !DE_WEBFLOW.test(c));
  return propias.length ? propias : todas;
}

const fijo = (el: Element) => (el.id && !DE_WEBFLOW.test(el.id) ? `#${CSS.escape(el.id)}` : "");
const conClases = (lista: string[]) => lista.map((c) => `.${CSS.escape(c)}`).join("");
const propio = (el: Element) => conClases(clases(el)) || el.tagName.toLowerCase();

function lugar(el: Element): string {
  const pares = [...(el.parentElement?.children ?? [])].filter((x) => x.tagName === el.tagName && !x.hasAttribute("data-ed-clon"));
  return pares.length > 1 ? `:nth-of-type(${pares.indexOf(el) + 1})` : "";
}

// De lo más claro a lo menos: su id, sus clases, sus clases adentro de otro con nombre y, recién
// ahí, la posición: la suya o la del que se repite más arriba (la tarjeta de una lista del CMS).
export function selectorDeClases(el: Element): string {
  const solo = (s: string) => {
    const hay = [...document.querySelectorAll(s)].filter((x) => !x.closest("[data-ed-clon]"));
    return hay.length === 1 && hay[0] === el;
  };
  const id = fijo(el);
  if (id && solo(id)) return id;

  // La primera clase es la base; las que siguen, sus combos: un combo nunca va sin su base.
  const suyas = clases(el);
  for (let i = 1; i <= suyas.length; i++) {
    const s = conClases(suyas.slice(0, i));
    if (solo(s)) return s;
  }

  const arriba: Element[] = [];
  for (let n = el.parentElement; n && n !== document.body; n = n.parentElement) arriba.push(n);
  const nombrados = arriba.map((n) => fijo(n) || conClases(clases(n))).filter(Boolean);
  // Solo, o adentro del ancestro con nombre más cercano que alcance. Un tag suelto (`h1`) dice poco: primero, adentro de algo.
  const adentro = (s: string) => {
    const con = nombrados.map((a) => `${a} ${s}`);
    return (s.startsWith(".") ? [s, ...con] : [...con, s]).find(solo);
  };

  const yo = propio(el);
  const mio = lugar(el);
  const simple = adentro(yo) ?? (mio ? adentro(yo + mio) : undefined);
  if (simple) return simple;
  for (const n of arriba) {
    const suyo = lugar(n);
    if (!suyo) continue;
    const s = adentro(`${propio(n)}${suyo} ${yo}`) ?? (mio ? adentro(`${propio(n)}${suyo} ${yo}${mio}`) : undefined);
    if (s) return s;
  }
  const padre = el.parentElement;
  return `${!padre || padre === document.body ? "body" : selectorDeClases(padre)} > ${el.tagName.toLowerCase()}${conClases(suyas)}${mio}`;
}
