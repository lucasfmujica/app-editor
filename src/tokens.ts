// Los tokens del proyecto, leídos de sus hojas de estilo: qué variable o qué
// clase da un valor, para que el agente no escriba números sueltos. No escribe
// nada en la página. Ante la duda no se ofrece: un token equivocado es peor que ninguno.

import type { Base, Tema, Token } from "./contratos";
import { escrito, usados, type Rgba } from "./pagina";

type Familia = "color" | "letra" | "radio" | "peso" | "interlinea" | "interletra" | "borde" | "opacidad" | "alinear" | "espacio" | "medida";
/** Un número con unidad ya resuelta: `px`, o nada. */
type Num = { n: number; u: "px" | "" };
type Medidas = { rem: number; em: number; vw: number; vh: number };
type Decl = [prop: string, valor: string];

// ───────── Texto CSS (nada de esto toca el documento) ─────────

/** Parte por `sep` sin entrar en paréntesis ni comillas. */
export function partir(texto: string, sep: string): string[] {
  // Un `;` solo puede estar adentro de comillas o de un url().
  if (!(sep === ";" ? /["'\\]|url\(/ : /[("'\\]/).test(texto)) return texto.split(sep).map((x) => x.trim()).filter(Boolean);
  const lista: string[] = [];
  let hondo = 0, comilla = "", desde = 0;
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (c === "\\") i++;
    else if (comilla) comilla = c === comilla ? "" : comilla;
    else if (c === '"' || c === "'") comilla = c;
    else if (c === "(") hondo++;
    else if (c === ")") hondo--;
    else if (c === sep && !hondo) {
      lista.push(texto.slice(desde, i));
      desde = i + 1;
    }
  }
  return [...lista, texto.slice(desde)].map((x) => x.trim()).filter(Boolean);
}

export const declaraciones = (texto: string): Decl[] =>
  partir(texto, ";").map((d): Decl => {
    const i = d.indexOf(":");
    return [d.slice(0, i).trim(), d.slice(i + 1).trim()];
  });

const sinEscape = (s: string) =>
  s.includes("\\") ? s.replace(/\\(?:([0-9a-f]{1,6})\s?|(.))/gi, (_, x, c) => (x ? String.fromCodePoint(parseInt(x, 16)) : c)) : s;

/** El `nombre(...)` que empieza en `i`: lo de adentro y dónde termina. */
function cierre(texto: string, i: number): [string, number] {
  const abre = texto.indexOf("(", i);
  let hondo = 0;
  for (let j = abre; j < texto.length; j++) {
    if (texto[j] === "(") hondo++;
    else if (texto[j] === ")" && !--hondo) return [texto.slice(abre + 1, j), j + 1];
  }
  return [texto.slice(abre + 1), texto.length];
}

/** Cambia cada `var(--x, respaldo)` por su valor. null si alguna no tiene. */
export function sustituir(texto: string, leer: (nombre: string) => string, vueltas = 12): string | null {
  const i = texto.search(/\bvar\(/);
  if (i < 0) return texto;
  if (!vueltas) return null;
  const [dentro, fin] = cierre(texto, i);
  const coma = dentro.indexOf(",");
  const valor = leer(sinEscape((coma < 0 ? dentro : dentro.slice(0, coma)).trim())) || (coma < 0 ? "" : dentro.slice(coma + 1).trim());
  return valor ? sustituir(texto.slice(0, i) + valor + texto.slice(fin), leer, vueltas - 1) : null;
}

const NUMERO = /^(?:[-+.\d]|(?:calc|min|max|clamp)\()/;

/** Un largo o un número, con calc/min/max/clamp. null si depende de algo que no se sabe (%, cqw…). */
export function largo(texto: string, m: Medidas): Num | null {
  if (!NUMERO.test(texto)) return null;
  const suelto = texto.match(/^([-+]?[\d.]+)(px|rem|em)?$/);
  const unidad: Record<string, number> = { px: 1, rem: m.rem, em: m.em, vw: m.vw / 100, vh: m.vh / 100, dvh: m.vh / 100, svh: m.vh / 100, lvh: m.vh / 100, dvw: m.vw / 100 };
  if (suelto) return { n: +suelto[1] * (suelto[2] ? unidad[suelto[2]] : 1), u: suelto[2] ? "px" : "" };
  const piezas = texto.match(/[\d.]+(?:e[-+]?\d+)?(?:[a-z]+|%)?|[a-z]+|[-+*/(),]|\S/gi) ?? [];
  let i = 0;
  const no = (): never => { throw 0; };
  const junta = (a: Num, b: Num, n: number): Num => (a.u === b.u ? { n, u: a.u } : no());
  const valor = (): Num => {
    const p = piezas[i++] ?? no();
    if (p === "-") { const v = valor(); return { n: -v.n, u: v.u }; }
    if (p === "+") return valor();
    if (/^(calc|min|max|clamp)$/.test(p) || p === "(") {
      if (p !== "(" && piezas[i++] !== "(") no();
      const args = [suma()];
      while (piezas[i] === ",") { i++; args.push(suma()); }
      if (piezas[i++] !== ")") no();
      if (p === "(" || p === "calc") return args.length === 1 ? args[0] : no();
      if (p === "clamp") return args.length === 3 ? junta(junta(args[0], args[1], 0), args[2], Math.max(args[0].n, Math.min(args[1].n, args[2].n))) : no();
      return args.reduce((a, b) => junta(a, b, Math[p as "min" | "max"](a.n, b.n)));
    }
    const x = p.match(/^([\d.]+(?:e[-+]?\d+)?)([a-z%]*)$/i) ?? no();
    if (x[2] && !(x[2] in unidad)) no();
    return { n: +x[1] * (x[2] ? unidad[x[2]] : 1), u: x[2] ? "px" : "" };
  };
  const producto = (): Num => {
    let a = valor();
    while (piezas[i] === "*" || piezas[i] === "/") {
      const por = piezas[i++] === "*";
      const b = valor();
      if (por ? a.u && b.u : b.u) no();
      a = { n: por ? a.n * b.n : a.n / b.n, u: a.u || b.u };
    }
    return a;
  };
  function suma(): Num {
    let a = producto();
    while (piezas[i] === "+" || piezas[i] === "-") {
      const signo = piezas[i++] === "+" ? 1 : -1;
      const b = producto();
      a = junta(a, b, a.n + signo * b.n);
    }
    return a;
  }
  try {
    const r = suma();
    return i === piezas.length && Number.isFinite(r.n) ? r : null;
  } catch {
    return null;
  }
}

/** Un corte, y si la regla vale desde ese ancho ("min") o hasta él ("max"). */
type Limite = { px: number; lado: "min" | "max" };

/** Los cortes de una media query. En las media queries, 1rem son siempre 16px. */
export function limitesDe(media: string): Limite[] {
  if (/\bprint\b/.test(media)) return [];
  const lista: Limite[] = [];
  // `not all and (min-width: 640px)` es el `max-sm:` de Tailwind 3: vale para abajo.
  const negada = /^\s*not\b/.test(media);
  const sumar = (n: string, u: string, tope: boolean, desde: boolean) => {
    let px = +n * (u === "px" ? 1 : 16);
    // 767.98 y 767 son el corte de 768. Un `max-width: 768px` se deja como está escrito.
    if (tope) px = px % 1 ? Math.ceil(px) : (px + 1) % 8 === 0 || (px + 1) % 10 === 0 ? px + 1 : px;
    px = Math.round(px);
    if (px >= 200 && px <= 2560) lista.push({ px, lado: desde !== negada ? "min" : "max" });
  };
  const N = "([\\d.]+)(px|r?em)";
  for (const [, cual, n, u] of media.matchAll(new RegExp(`(?<!device-)\\b(min|max)-width\\s*:\\s*${N}`, "g"))) sumar(n, u, cual === "max", cual === "min");
  for (const [, op, n, u] of media.matchAll(new RegExp(`(?<![-\\w])width\\s*([<>]=?)\\s*${N}`, "g"))) sumar(n, u, op === "<=", op[0] === ">");
  for (const [, n, u, op] of media.matchAll(new RegExp(`${N}\\s*([<>]=?)\\s*width(?![-\\w])`, "g"))) sumar(n, u, op === ">=", op[0] === "<");
  return lista;
}
export const cortesDe = (media: string): number[] => limitesDe(media).map((x) => x.px);

// Los breakpoints de Webflow son fijos. Los tres menores están siempre; los mayores, solo si el sitio los sumó.
const WEBFLOW = { menores: [480, 768, 992], mayores: [1280, 1440, 1920] };
export const cortesWebflow = (minimos: Set<number>): number[] => [...WEBFLOW.menores, ...WEBFLOW.mayores.filter((x) => minimos.has(x))];

/** Mobile first si usa Tailwind o si todas sus media queries van de menor a mayor. Con mezcla no se sabe. */
export const baseDe = (x: { webflow: boolean; tailwind: boolean; minimos: Set<number>; maximos: Set<number> }): Base =>
  x.webflow ? "webflow" : x.tailwind || (x.minimos.size > 0 && !x.maximos.size) ? "mobile" : null;

/** "oscuro", "claro" o nada, según las palabras de una clase o de un data-theme. */
export function señal(texto: string): Tema | null {
  const p = texto.replace(/([a-z])([A-Z])/g, "$1-$2").toLowerCase().split(/[^a-z]+/);
  const oscuro = p.includes("dark") || p.includes("oscuro");
  const claro = p.includes("light") || p.includes("claro");
  return oscuro === claro ? null : oscuro ? "oscuro" : "claro";
}

export function familia(prop: string): Familia | null {
  if (/color$|^(fill|stroke|background)$/.test(prop)) return "color";
  if (prop === "font-size") return "letra";
  if (/radius$/.test(prop)) return "radio";
  if (prop === "font-weight") return "peso";
  if (prop === "line-height") return "interlinea";
  if (prop === "letter-spacing") return "interletra";
  if (/^(border|outline).*width$/.test(prop)) return "borde";
  if (prop === "opacity") return "opacidad";
  if (prop === "text-align") return "alinear";
  if (/^(padding|margin|inset|top$|right$|bottom$|left$)|gap$/.test(prop)) return "espacio";
  if (/^(min-|max-)?(width|height|inline-size|block-size)$/.test(prop)) return "medida";
  return null;
}

/** De qué es una variable, por su nombre. "size" y "suelto" no se saben: decide dónde se usa. */
type Clasificada = Familia | "size" | "suelto" | "otro";
const DE_QUE = ([
  ["otro", "shadow|blur|duration|delay|ease|easing|breakpoint|screen|aspect|perspective|z|index|animate|transition|angle|scale"],
  ["interlinea", "line-height|leading|lh"],
  ["interletra", "letter-spacing|tracking|ls"],
  ["peso", "weight|fw"],
  ["opacidad", "opacity|alpha"],
  ["radio", "radius|radii|rounded|corner|corners"],
  ["borde", "border|stroke|outline|hairline|ring"],
  ["espacio", "space|spacing|gap|padding|margin|gutter|inset|pad|section"],
  ["letra", "text|font|fs|type|heading|h[1-6]|body|title|display|paragraph"],
  ["medida", "width|height|container|measure|max|min|sidebar|col|column|w|h"],
  ["size", "size|sizes"],
] as [Clasificada, string][]).map(([q, palabras]) => [q, new RegExp(`(^|[-_])(${palabras})([-_\\d]|$)`, "i")] as const);
export const deQue = (nombre: string): Clasificada => DE_QUE.find(([, r]) => r.test(nombre))?.[0] ?? "suelto";

// `--tw-*` y `--default-*` son de Tailwind; `--text-sm--line-height`, el compañero de `--text-sm`.
const PRIVADA = /^--(tw|default|radix|lightningcss|ed|retoque)-|^--_(?!.*---)|^--text-.*--(line-height|letter-spacing|font-weight)$/;

// ───────── La lectura de las hojas ─────────

const COLOR = 1, CANALES = 2, NUM = 4, ALIAS = 8;
const FUNCION = /^(#|(rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|color-mix|light-dark)\()/i;
const TERNA = /^[\d.]+(deg)?[\s,]+[\d.]+%?[\s,]+[\d.]+%?(\s*\/\s*[\d.]+%?)?$/;
const forma = (v: string) =>
  FUNCION.test(v) || /^[a-z]+$/i.test(v) ? COLOR : TERNA.test(v) ? CANALES : NUMERO.test(v) ? NUM : v.startsWith("var(") ? ALIAS | COLOR | CANALES | NUM : 0;

type Rol = "fondo" | "texto" | "linea";
const rolDe = (prop: string): Rol => (/^(border|outline|column-rule)/.test(prop) ? "linea" : /^background/.test(prop) ? "fondo" : "texto");

type Variable = { nombre: string; real: string; forma: number; enTema: boolean; usos: number; en: Set<string>; q?: Clasificada };
type Clase = { d: Map<string, string>; sucia: boolean };
type Efecto = { clase: string; valor: string; d: Map<string, string> };
type Lectura = {
  /** Los cortes de las reglas que valen desde un ancho, y los de las que valen hasta uno. */
  minimos: Set<number>;
  maximos: Set<number>;
  vars: Map<string, Variable>;
  /** Con qué se envuelven las que guardan canales sueltos: `hsl(var(--primary))`. */
  envoltura: Map<string, string>;
  clases: Map<string, Clase>;
  /** Clases que hacen una sola cosa, por la propiedad que tocan. */
  efectos: Map<string, Efecto[]>;
  tailwind: 0 | 3 | 4;
  prefijo: string;
};

const CLASE = "\\.((?:\\\\[0-9a-f]{1,6}\\s?|\\\\.|[\\w-]|[^\\x00-\\x7f])+)";
const UNA = new RegExp(`^${CLASE}$`, "i");
const VARIAS = new RegExp(CLASE, "gi");
// Variantes, valores a mano (`p-[13px]`) y nombres generados (CSS Modules, Emotion): no se le ofrecen a nadie.
const AJENA = /[:[\]()!@]|__[\w-]{5,}$|^_.+_\w{5}_\d+$|^(css|sc|jsx|svelte|astro)-/;

function leerHojas(hojas: CSSStyleSheet[]): Lectura {
  const l: Lectura = { minimos: new Set(), maximos: new Set(), vars: new Map(), envoltura: new Map(), clases: new Map(), efectos: new Map(), tailwind: 0, prefijo: "" };
  let v3 = false;
  const familias = new Map<string, Familia | null>();

  const variable = (nombre: string): Variable => {
    let v = l.vars.get(nombre);
    if (!v) l.vars.set(nombre, (v = { nombre, real: sinEscape(nombre), forma: 0, enTema: false, usos: 0, en: new Set() }));
    return v;
  };

  const anotar = (ds: Decl[], enTema: boolean) => {
    for (const [prop, valor] of ds) {
      if (prop.startsWith("--")) {
        if (enTema) {
          const p = prop.match(/^--(?:([a-z]+)-)?(default-font-family|spacing)$/);
          if (p) {
            l.tailwind = 4;
            if (p[1]) l.prefijo = `${p[1]}:`;
          }
        }
        if (!PRIVADA.test(prop)) {
          const v = variable(prop);
          v.forma |= forma(valor);
          v.enTema ||= enTema;
        }
      }
      if (!valor.includes("var(")) continue;
      let f = familias.get(prop);
      if (f === undefined) familias.set(prop, (f = familia(prop)));
      const directa = /^(var\(--[^(),\s]+\)\s*)+$/.test(valor) || (f === "color" && /^[a-z]+\(\s*var\(/.test(valor));
      const donde = f === "color" ? rolDe(prop) : f ? directa && f : /^(border|outline)(-\w+)?$/.test(prop) && "linea";
      for (const [, funcion, nombre] of valor.matchAll(/(?:\b(hsla?|rgba?|oklch|oklab|lch|lab)\(\s*)?var\(\s*(--[^(),\s]+)/g)) {
        if (PRIVADA.test(nombre)) continue;
        const v = variable(nombre);
        v.usos++;
        if (donde) v.en.add(donde);
        if (funcion) l.envoltura.set(nombre, funcion);
      }
    }
  };

  const clase = (nombre: string) => {
    let c = l.clases.get(nombre);
    if (!c) l.clases.set(nombre, (c = { d: new Map(), sucia: false }));
    return c;
  };

  const estilo = (r: CSSStyleRule, enTema: boolean, condicion: boolean) => {
    const ds = declaraciones(r.style.cssText);
    anotar(ds, enTema);
    const sel = r.selectorText;
    if (sel[0] === "*" && !v3) v3 = ds.some(([p]) => p === "--tw-translate-x" || p === "--tw-border-spacing-x");
    const dentro = r.cssRules;
    for (const s of sel.includes(",") ? partir(sel, ",") : [sel]) {
      if (!s.includes(".")) continue;
      const una = s.match(UNA);
      if (!una) {
        // `.x:hover` o `.dark .x`: esa clase no vale siempre lo mismo.
        let i = s.length;
        while (i && !" >+~".includes(s[i - 1])) i--;
        for (const [, n] of s.slice(i).matchAll(VARIAS)) clase(sinEscape(n)).sucia = true;
        continue;
      }
      const nombre = sinEscape(una[1]);
      if (AJENA.test(nombre)) continue;
      const c = clase(nombre);
      if (condicion) {
        c.sucia = true;
        continue;
      }
      for (const [p, v] of ds) c.d.set(p, v);
      // Lo único que se acepta adentro es el @supports con el que Tailwind mejora sus colores.
      for (const x of dentro ?? []) {
        const s = x as CSSSupportsRule;
        if (x.constructor.name !== "CSSSupportsRule") c.sucia = true;
        else if (CSS.supports(s.conditionText))
          for (const y of s.cssRules) {
            if ("style" in y) for (const [p, v] of declaraciones((y as CSSStyleRule).style.cssText)) c.d.set(p, v);
          }
      }
    }
    if (dentro?.length) recorrer(dentro, enTema, true);
  };

  const recorrer = (reglas: Iterable<CSSRule>, enTema: boolean, condicion: boolean) => {
    for (const r of reglas) {
      const g = r as CSSGroupingRule;
      switch (r.constructor.name) {
        case "CSSStyleRule":
          estilo(r as CSSStyleRule, enTema, condicion);
          break;
        case "CSSNestedDeclarations":
          anotar(declaraciones((r as CSSStyleRule).style.cssText), enTema);
          break;
        case "CSSMediaRule":
          cortar((r as CSSMediaRule).media);
          recorrer(g.cssRules, enTema, true);
          break;
        case "CSSImportRule": {
          const { media, styleSheet } = r as CSSImportRule;
          cortar(media);
          if (styleSheet) hoja(styleSheet, condicion || !!media.length);
          break;
        }
        case "CSSPropertyRule": {
          const p = r as CSSPropertyRule;
          if (p.initialValue && !PRIVADA.test(p.name)) variable(p.name).forma |= forma(p.initialValue);
          break;
        }
        case "CSSLayerBlockRule":
          recorrer(g.cssRules, enTema || (r as CSSLayerBlockRule).name === "theme", condicion);
          break;
        case "CSSSupportsRule":
        case "CSSContainerRule":
        case "CSSScopeRule":
        case "CSSStartingStyleRule":
          recorrer(g.cssRules, enTema, true);
      }
    }
  };
  const cortar = (m: MediaList) => {
    if (m.length) for (const x of [...m].flatMap(limitesDe)) (x.lado === "min" ? l.minimos : l.maximos).add(x.px);
  };
  const hoja = (h: CSSStyleSheet, condicion = false) => {
    try {
      cortar(h.media);
      recorrer(h.cssRules, false, condicion || (h.media.length > 0 && !/^(all|screen)$/.test(h.media.mediaText)));
    } catch {} // De otro dominio: el navegador no la deja leer.
  };
  hojas.forEach((h) => hoja(h));

  if (!l.tailwind && v3) l.tailwind = 3;
  if (l.tailwind === 3 && [...l.clases.keys()].some((c) => /^tw-(flex|grid|block|hidden|p[xytrbl]?-\d|m[xytrbl]?-\d|text-|bg-)/.test(c))) l.prefijo = "tw-";
  for (const [nombre, c] of l.clases) {
    const x = c.sucia ? null : unicoEfecto(c.d, l.tailwind > 0 && nombre.startsWith(`${l.prefijo}text-`));
    if (!x) continue;
    const lista = l.efectos.get(x[0]) ?? [];
    if (!lista.length) l.efectos.set(x[0], lista);
    lista.push({ clase: nombre, valor: x[1], d: c.d });
  }
  return l;
}

/** Lo único que hace una clase, o null si hace más de una cosa. */
export function unicoEfecto(d: Map<string, string>, letraTailwind = false): Decl | null {
  let ds = [...d].filter(([p]) => !p.startsWith("--"));
  if (ds.some(([, v]) => v.includes("!important"))) return null;
  if (letraTailwind && d.has("font-size")) ds = ds.filter(([p]) => !/^(line-height|letter-spacing|font-weight)$/.test(p));
  if (d.has("border-width") || ds.some(([p]) => /^border-\w+-width$/.test(p))) ds = ds.filter(([p]) => !/^border(-\w+)?-style$/.test(p));
  if (ds.length === 2 && ds[0][1] === ds[1][1]) {
    const m = `${ds[0][0]} ${ds[1][0]}`.match(/^(padding|margin)-(\w+) \1-(\w+)$/);
    const lados = m && [m[2], m[3]].sort().join();
    if (lados === "left,right") return [`${m![1]}-inline`, ds[0][1]];
    if (lados === "bottom,top") return [`${m![1]}-block`, ds[0][1]];
  }
  if (ds.length !== 1) return null;
  const [p, v] = ds[0];
  return p === "background" && partir(v, " ").length === 1 ? ["background-color", v] : ds[0];
}

// La última lectura vale mientras las hojas sean las mismas. Lo que cambia
// adentro de una se ve a los 2 s, y nunca en medio de un arrastre.
let ultima: { hojas: CSSStyleSheet[]; largos: number[]; leida: number; usada: number; l: Lectura } | null = null;
const cuantas = (h: CSSStyleSheet) => {
  try {
    return h.cssRules.length;
  } catch {
    return -1;
  }
};
function lectura(): Lectura {
  const hojas = [...document.styleSheets, ...(document.adoptedStyleSheets ?? [])].filter((h) => {
    const n = h.ownerNode as HTMLElement | null;
    return !h.disabled && !(n?.dataset && ("editor" in n.dataset || "retoque" in n.dataset));
  });
  const largos = hojas.map(cuantas);
  const ahora = performance.now();
  const u = ultima;
  if (u && u.hojas.length === hojas.length && hojas.every((h, i) => h === u.hojas[i] && largos[i] === u.largos[i]) && (ahora - u.leida < 2000 || ahora - u.usada < 500)) {
    u.usada = ahora;
    return u.l;
  }
  const l = leerHojas(hojas);
  const fin = performance.now();
  ultima = { hojas, largos, leida: fin, usada: fin, l };
  return l;
}

// ───────── Valores, vistos desde un elemento ─────────

type Vista = Medidas & { l: Lectura; e: CSSStyleDeclaration; leer: (nombre: string) => string };

function vista(el: Element, prop: string): Vista {
  const e = getComputedStyle(el);
  const em = (x: Element | null) => (x ? parseFloat(getComputedStyle(x).fontSize) || 16 : 16);
  const vistas = new Map<string, string>();
  return {
    l: lectura(),
    e,
    rem: em(document.documentElement),
    // El `em` de un font-size es el del padre.
    em: em(prop === "font-size" ? el.parentElement : el),
    vw: innerWidth,
    vh: innerHeight,
    leer: (n) => {
      let v = vistas.get(n);
      if (v === undefined) vistas.set(n, (v = e.getPropertyValue(n).trim()));
      return v;
    },
  };
}

let pincel: CanvasRenderingContext2D | null | undefined;
const pintados = new Map<string, Rgba | null>();

/** Como pagina.color, pero dice cuándo no es un color y no pierde precisión con transparencia. */
function pintar(texto: string): Rgba | null {
  const ya = pintados.get(texto);
  if (ya !== undefined) return ya;
  if (pintados.size > 6000) pintados.clear();
  const c = calcular(texto);
  pintados.set(texto, c);
  return c;
}

function calcular(texto: string): Rgba | null {
  if (pincel === undefined) {
    const tela = document.createElement("canvas");
    tela.width = tela.height = 1;
    pincel = tela.getContext("2d", { willReadFrequently: true });
  }
  if (!pincel) return null;
  // Lo que no es un color deja el que había: con dos distintos se nota.
  pincel.fillStyle = "#010203";
  pincel.fillStyle = texto;
  let s = pincel.fillStyle as string;
  if (s === "#010203") {
    pincel.fillStyle = "#fff";
    pincel.fillStyle = texto;
    if ((s = pincel.fillStyle as string) !== "#010203") return null;
  }
  if (s[0] === "#") return { r: parseInt(s.slice(1, 3), 16), g: parseInt(s.slice(3, 5), 16), b: parseInt(s.slice(5, 7), 16), a: 1 };
  const n = s.match(/^rgba?\(([\d.]+), ([\d.]+), ([\d.]+)(?:, ([\d.]+))?\)$/);
  if (n) return { r: +n[1], g: +n[2], b: +n[3], a: Math.round(+(n[4] ?? 1) * 100) / 100 };
  const alfa = s.match(/\s*\/\s*([\d.]+)(%?)\s*\)$/);
  if (alfa) pincel.fillStyle = `${s.slice(0, alfa.index)})`;
  pincel.fillRect(0, 0, 1, 1);
  const [r, g, b] = pincel.getImageData(0, 0, 1, 1).data;
  return { r, g, b, a: alfa ? Math.round(+alfa[1] * (alfa[2] ? 1 : 100)) / 100 : 1 };
}

const sistemaOscuro = () => matchMedia("(prefers-color-scheme: dark)").matches;
const esquemaOscuro = (e: CSSStyleDeclaration) => e.colorScheme.includes("dark") && (!e.colorScheme.includes("light") || sistemaOscuro());

function aColor(texto: string, v: Vista, envoltura?: string): Rgba | null {
  const ya = pintados.get(texto);
  if (ya) return ya;
  if (TERNA.test(texto)) {
    const f = envoltura ?? (/^[\d.]+(deg)?[\s,]+[\d.]+%[\s,]+[\d.]+%/.test(texto) ? "hsl" : "");
    return f ? pintar(`${f}(${texto})`) : null;
  }
  let i: number;
  while ((i = texto.indexOf("light-dark(")) >= 0) {
    const [dentro, fin] = cierre(texto, i);
    const dos = partir(dentro, ",");
    if (dos.length !== 2) return null;
    texto = texto.slice(0, i) + dos[esquemaOscuro(v.e) ? 1 : 0] + texto.slice(fin);
  }
  if (!FUNCION.test(texto) && !/^[a-z]+$/i.test(texto)) return null;
  return pintar(texto.replace(/\bcurrentcolor\b/gi, v.e.color));
}

const mismo = (a: Rgba, b: Rgba) =>
  Math.abs(a.a - b.a) < 0.006 && (!a.a || (Math.round(a.r) === Math.round(b.r) && Math.round(a.g) === Math.round(b.g) && Math.round(a.b) === Math.round(b.b)));

function aNum(texto: string, f: Familia, v: Medidas): Num | null {
  if (f === "peso") texto = texto === "bold" ? "700" : texto === "normal" ? "400" : texto;
  if (f === "interletra" && texto === "normal") texto = "0px";
  if (f === "opacidad" && /^[\d.]+%$/.test(texto)) texto = String(parseFloat(texto) / 100);
  const x = largo(texto, v);
  if (!x) return null;
  if (f === "peso") return !x.u && x.n >= 1 && x.n <= 1000 ? x : null;
  if (f === "opacidad") return !x.u && x.n >= 0 && x.n <= 1 ? x : null;
  if (f === "interlinea") return x;
  return x.u ? x : x.n ? null : { n: 0, u: "px" };
}

const cerca = (a: number, b: number) => Math.abs(a - b) < 0.01;
// Una interlínea sin unidad da lo mismo que una en px solo para esta letra; al revés no se ofrece.
const igual = (x: Num, buscado: Num, v: Medidas) => (x.u === buscado.u ? cerca(x.n, buscado.n) : !x.u && cerca(x.n * v.em, buscado.n));

/** El valor de una clase, con sus propias variables por delante de las del elemento. */
const deClase = (x: Efecto, v: Vista) => sustituir(x.valor, (n) => x.d.get(n) ?? v.leer(n));

// ───────── Las variables que sirven en una propiedad ─────────

function rolDelNombre(n: string): Rol | null {
  if (/(^|[-_])(foreground|text|fg|ink|copy|heading|title|on)([-_]|$)/i.test(n)) return "texto";
  if (/(^|[-_])(border|line|divider|outline|ring|input|stroke|hairline|separator)([-_]|$)/i.test(n)) return "linea";
  return /(^|[-_])(background|bg|surface|card|popover|paper|canvas)([-_]|$)/i.test(n) ? "fondo" : null;
}

/** Cuánto le va un color a un lugar: primero los que ya se usan ahí, al final los de la paleta (`--red-500`). */
function puntos(nombre: string, rol: Rol, x?: Variable): number {
  const suyo = rolDelNombre(nombre);
  return (
    (suyo === rol ? 3 : suyo ? -3 : 1) +
    (x?.en.has(rol) ? 4 : 0) +
    Math.min(x?.usos ?? 0, 20) / 20 -
    (/[-_]\d{2,4}$/.test(nombre) ? 5 : 0) -
    (/(^|[-_])(chart|sidebar)([-_]|$)/.test(nombre) ? 2 : 0)
  );
}

const FAMILIAS: string[] = ["letra", "radio", "peso", "interlinea", "interletra", "borde", "opacidad", "espacio", "medida"];

/** 0 si la variable no es para eso; más alto, más segura. */
function sirve(x: Variable, f: Familia, tailwind: number): number {
  if (tailwind === 4 && x.nombre === "--spacing") return 0;
  const q = (x.q ??= deQue(x.nombre));
  const usada = x.en.has(f);
  if (q === f) return usada ? 4 : 3;
  if (q === "espacio" || q === "medida" || q === "size" || q === "suelto") {
    if (usada) return 3;
    if (f !== "espacio" && f !== "medida") return 0;
    if (q === "espacio" || q === "size") return 2;
    if (q === "medida") return 0;
    // Un nombre que no dice nada: vale si no se la ve usada en otra cosa.
    return FAMILIAS.some((k) => x.en.has(k)) ? 0 : 1;
  }
  return 0;
}

/** Las de las hojas y las escritas a mano en el elemento o en lo que lo contiene. */
function variables(el: Element, l: Lectura): Iterable<Variable> {
  let extra: Map<string, Variable> | null = null;
  for (let n: Element | null = el; n; n = n.parentElement) {
    const s = (n as HTMLElement).style;
    for (let i = 0; i < (s?.length ?? 0); i++) {
      const p = s[i];
      if (!p.startsWith("--") || PRIVADA.test(p)) continue;
      extra ??= new Map(l.vars);
      const ya = extra.get(p);
      extra.set(p, { nombre: p, real: p, enTema: false, usos: 0, en: new Set(), ...ya, forma: (ya?.forma ?? 0) | forma(s.getPropertyValue(p).trim()) });
    }
  }
  return (extra ?? l.vars).values();
}

// La que guarda canales sueltos no sirve sola: se escribe `hsl(var(--primary))`.
const conUso = (x: Variable, l: Lectura) => {
  const f = x.forma & CANALES && !(x.forma & COLOR) ? l.envoltura.get(x.nombre) : undefined;
  return f && { uso: `${f}(var(${x.nombre}))` };
};

type VarColor = { x: Variable; c: Rgba; p: number };
function coloresDe(el: Element, prop: string, v: Vista, solo?: Rgba): VarColor[] {
  const rol = rolDe(prop);
  const lista: VarColor[] = [];
  for (const x of variables(el, v.l)) {
    if (!(x.forma & (COLOR | CANALES))) continue;
    const texto = v.leer(x.real);
    const c = texto && aColor(texto, v, v.l.envoltura.get(x.nombre));
    if (c && c.a && (!solo || mismo(c, solo))) lista.push({ x, c, p: puntos(x.nombre, rol, x) });
  }
  return lista.sort((a, b) => b.p - a.p || a.x.nombre.length - b.x.nombre.length);
}

type VarNum = { x: Variable; n: Num; p: number };
function numerosDe(el: Element, f: Familia, v: Vista): VarNum[] {
  const lista: VarNum[] = [];
  for (const x of variables(el, v.l)) {
    const p = x.forma & NUM ? sirve(x, f, v.l.tailwind) : 0;
    if (!p) continue;
    const n = aNum(v.leer(x.real), f, v);
    if (n) lista.push({ x, n, p: p + Math.min(x.usos, 20) / 40 - (x.enTema ? 0.6 : 0) });
  }
  return lista.sort((a, b) => b.p - a.p || a.x.nombre.length - b.x.nombre.length);
}

// ───────── Tailwind ─────────

const LETRA = { xs: 0.75, sm: 0.875, base: 1, lg: 1.125, xl: 1.25, "2xl": 1.5, "3xl": 1.875, "4xl": 2.25, "5xl": 3, "6xl": 3.75, "7xl": 4.5, "8xl": 6, "9xl": 8 };
const RADIO3 = { sm: 0.125, "": 0.25, md: 0.375, lg: 0.5, xl: 0.75, "2xl": 1, "3xl": 1.5 };
const RADIO4 = { xs: 0.125, sm: 0.25, md: 0.375, lg: 0.5, xl: 0.75, "2xl": 1, "3xl": 1.5, "4xl": 2 };
const ANCHOS = { xs: 20, sm: 24, md: 28, lg: 32, xl: 36, "2xl": 42, "3xl": 48, "4xl": 56, "5xl": 64, "6xl": 72, "7xl": 80 };
const PESO = { thin: 100, extralight: 200, light: 300, normal: 400, medium: 500, semibold: 600, bold: 700, extrabold: 800, black: 900 };
const INTERLINEA = { tight: 1.25, snug: 1.375, normal: 1.5, relaxed: 1.625, loose: 2 };
const INTERLETRA = { tighter: -0.05, tight: -0.025, normal: 0, wide: 0.025, wider: 0.05, widest: 0.1 };
const PASOS = [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 5, 6, 7, 8, 9, 10, 11, 12, 14, 16, 20, 24, 28, 32, 36, 40, 44, 48, 52, 56, 60, 64, 72, 80, 96];

const LADO: Record<string, string> = { "": "", "-top": "t", "-right": "r", "-bottom": "b", "-left": "l", "-inline": "x", "-block": "y", "-inline-start": "s", "-inline-end": "e" };
const ESQUINA: Record<string, string> = { "top-left": "-tl", "top-right": "-tr", "bottom-right": "-br", "bottom-left": "-bl" };
const FIJOS: Record<string, string> = {
  gap: "gap", "column-gap": "gap-x", "row-gap": "gap-y", width: "w", height: "h", "min-width": "min-w", "max-width": "max-w", "min-height": "min-h", "max-height": "max-h",
  top: "top", right: "right", bottom: "bottom", left: "left", inset: "inset", "inset-inline": "inset-x", "inset-block": "inset-y",
  "font-size": "text", "font-weight": "font", "line-height": "leading", "letter-spacing": "tracking", "text-align": "text", opacity: "opacity",
  color: "text", "background-color": "bg", "background": "bg", fill: "fill", stroke: "stroke", "outline-color": "outline", "text-decoration-color": "decoration", "caret-color": "caret", "accent-color": "accent",
};

/** El comienzo de la clase de Tailwind de una propiedad: `padding-top` → `pt`. */
export function raizDe(prop: string): string | null {
  if (FIJOS[prop]) return FIJOS[prop];
  let m = prop.match(/^(padding|margin)(-[\w-]+)?$/);
  if (m) return LADO[m[2] ?? ""] === undefined ? null : m[1][0] + LADO[m[2] ?? ""];
  m = prop.match(/^border(-[\w-]+?)?-(color|width)$/);
  if (m) return LADO[m[1] ?? ""] === undefined ? null : `border${m[1] ? `-${LADO[m[1]]}` : ""}`;
  m = prop.match(/^border-(?:([\w-]+)-)?radius$/);
  return m && (!m[1] || ESQUINA[m[1]]) ? `rounded${m[1] ? ESQUINA[m[1]] : ""}` : null;
}

type Paso = { clase: string; n: Num };

/** Los escalones de Tailwind para una propiedad, según lo que muestran las hojas. */
function escala(prop: string, f: Familia, v: Vista, buscado?: Num): Paso[] {
  const { l } = v;
  const raiz = raizDe(prop);
  if (!l.tailwind || !raiz) return [];
  const v4 = l.tailwind === 4;
  const pv = l.prefijo.endsWith(":") ? `${l.prefijo.slice(0, -1)}-` : "";
  const pasos: Paso[] = [];
  const sumar = (sufijo: string, n: number, u: Num["u"] = "px") => pasos.push({ clase: `${raiz}${sufijo && `-${sufijo}`}`, n: { n, u } });
  const emitido = (clase: string, p = prop) => {
    const x = l.efectos.get(p)?.find((y) => y.clase === l.prefijo + clase);
    const texto = x && deClase(x, v);
    return texto ? aNum(texto, f, v) : null;
  };

  // Una escala con nombres: lo que declara el tema y, si nada lo contradice, los de fábrica
  // (la v4 solo publica las variables que se usan).
  const nombrada = (grupo: string, fabrica: Record<string, number>, por: number, u: Num["u"] = "px", base = "") => {
    const vistos = new Map<string, Num>();
    if (v4)
      for (const x of l.vars.values()) {
        const m = x.enTema && x.nombre.startsWith(`--${pv}${grupo}-`) ? aNum(v.leer(x.real), f, v) : null;
        if (m) vistos.set(sinEscape(x.nombre).slice(grupo.length + pv.length + 3), m);
      }
    const deTema = [...vistos.keys()];
    for (const k of Object.keys(fabrica)) {
      const m = vistos.has(k) || !base ? null : emitido(k ? `${base}-${k}` : base, FAMILIA_BASE[base]);
      if (m) vistos.set(k, m);
    }
    for (const [k, m] of vistos) pasos.push({ clase: `${raiz}${k && `-${k}`}`, n: m });
    const deFabrica = Object.entries(fabrica);
    const tocada = deFabrica.some(([k, n]) => vistos.has(k) && !igual(vistos.get(k)!, { n: n * por, u }, v)) || (deTema.length > 0 && !deTema.some((k) => k in fabrica));
    if (!tocada) for (const [k, n] of deFabrica) if (!vistos.has(k)) sumar(k, n * por, u);
  };

  if (f === "letra") nombrada("text", LETRA, v.rem, "px", "text");
  else if (f === "peso") nombrada("font-weight", PESO, 1, "", "font");
  else if (f === "interletra") nombrada("tracking", INTERLETRA, v.em, "px", "tracking");
  else if (f === "radio") {
    // shadcn cuelga los suyos de `--radius`: solo coinciden con los de fábrica si vale 0.5rem.
    const propio = l.vars.has("--radius") ? largo(v.leer("--radius"), v) : null;
    const fabrica: Record<string, number> = { ...(v4 ? RADIO4 : RADIO3) };
    if (propio && !v4) delete fabrica.sm;
    if (propio && !cerca(propio.n, v.rem / 2)) for (const k of Object.keys(fabrica)) if (k && !emitido(`rounded-${k}`, "border-radius")) delete fabrica[k];
    nombrada("radius", fabrica, v.rem, "px", "rounded");
    sumar("none", 0);
    sumar("full", 9999);
    if (buscado && buscado.n > 9999) sumar("full", buscado.n);
  } else if (f === "borde") {
    sumar("", 1);
    for (const n of [0, 2, 4, 8]) sumar(String(n), n);
    if (v4 && buscado && Number.isInteger(buscado.n) && buscado.n > 1) sumar(String(buscado.n), buscado.n);
  } else if (f === "opacidad") {
    for (let n = 0; n <= 100; n += v4 && buscado ? 1 : 5) sumar(String(n), n / 100, "");
  } else if (f === "interlinea" || f === "espacio" || f === "medida") {
    const base = `--${pv}spacing`;
    const paso = (v4 && largo(v.leer(base), v)) || { n: v.rem / 4, u: "px" as const };
    // Sin la variable a la vista, la escala tiene que coincidir con las clases que ya están.
    const sana = v4 || espaciosDeFabrica(v);
    if (f === "interlinea") {
      nombrada("leading", INTERLINEA, 1, "", "leading");
      sumar("none", 1, "");
      if (sana) for (const n of v4 ? PASOS.slice(1) : [3, 4, 5, 6, 7, 8, 9, 10]) sumar(String(n), n * paso.n);
    } else if (sana && (v4 || !/^m(in|ax)-w$|^min-h$/.test(raiz))) {
      for (const n of PASOS) sumar(String(n), n * paso.n);
      if (buscado) sumar("px", 1);
      if (v4 && buscado && paso.n) {
        const n = Math.round((Math.abs(buscado.n) / paso.n) * 2) / 2;
        if (!PASOS.includes(n)) sumar(String(n), n * paso.n);
      }
    }
    if (v4 && f !== "interlinea") nombrada("spacing", {}, 1);
    if (f === "medida" && /w$/.test(raiz) && (v4 || raiz === "max-w")) nombrada("container", ANCHOS, v.rem, "px", v4 ? "" : "max-w");
  }
  // Lo que ya está en las hojas manda: si esa clase da otra cosa, no se ofrece.
  return pasos.filter((p) => {
    const clase = l.clases.get(l.prefijo + p.clase);
    if (!clase) return true;
    const m = emitido(p.clase);
    return m ? igual(m, p.n, v) || (p.n.n >= 9999 && m.n >= 9999) : /^rounded.*-full$/.test(p.clase);
  });
}
const FAMILIA_BASE: Record<string, string> = { text: "font-size", font: "font-weight", tracking: "letter-spacing", rounded: "border-radius", leading: "line-height", "max-w": "max-width" };

const sanas = new WeakMap<Lectura, boolean>();
/** En la v3 no hay `--spacing`: se compara con las clases que ya salieron. */
function espaciosDeFabrica(v: Vista): boolean {
  let si = sanas.get(v.l);
  if (si === undefined) {
    si = true;
    for (const [prop, lista] of v.l.efectos) {
      const raiz = /^(padding|margin|gap|column-gap|row-gap|width$|height$)/.test(prop) && raizDe(prop);
      if (raiz)
        for (const x of lista) {
          const n = x.clase.startsWith(`${v.l.prefijo}${raiz}-`) && x.clase.slice(v.l.prefijo.length + raiz.length + 1);
          const m = n && /^\d+(\.5)?$/.test(n) ? largo(x.valor, v) : null;
          if (m && !cerca(m.n, (+n * v.rem) / 4)) si = false;
        }
    }
    sanas.set(v.l, si);
  }
  return si;
}

/** Los colores con nombre de Tailwind que se ven en las hojas: `.bg-card` prueba que existe `text-card`. */
const conNombre = new WeakMap<Lectura, Map<string, Efecto>>();
function nombresDeColor(l: Lectura): Map<string, Efecto> {
  let m = conNombre.get(l);
  if (!m) {
    conNombre.set(l, (m = new Map()));
    for (const [prop, r] of [["background-color", "bg-"], ["color", "text-"], ["border-color", "border-"], ["fill", "fill-"], ["stroke", "stroke-"]])
      for (const x of l.efectos.get(prop) ?? []) {
        const k = x.clase.startsWith(l.prefijo + r) ? x.clase.slice(l.prefijo.length + r.length) : "";
        if (k && !m.has(k)) m.set(k, x);
      }
    if (l.tailwind === 4)
      for (const x of l.vars.values())
        if (x.enTema && x.nombre.startsWith("--color-")) m.set(sinEscape(x.nombre.slice(8)), { clase: "", valor: `var(${x.nombre})`, d: new Map() });
  }
  return m;
}

// ───────── Clases ─────────

// Cómo se llaman las clases utilitarias: `.hero-title{font-size:48px}` hace una sola cosa, pero es de ese título.
const PISTA: Record<Familia, string> = {
  color: "bg|background|text|color|colour|fill|stroke|border|c|fg", letra: "text|font|fs|size|heading|f", radio: "radius|rounded|round|br|corner|pill|circle",
  peso: "font|fw|weight|bold|text", interlinea: "leading|lh|line", interletra: "tracking|ls|letter", borde: "border|bw|stroke", opacidad: "opacity|o|op", alinear: "text|ta|align",
  espacio: "[pm][trblxyse]?|padding|margin|gap|space|spacing|spacer|g|gutter|gx|gy|inset|top|bottom|left|right", medida: "w|h|width|height|size|max|min|container|full",
};
const utilitaria = (clase: string, f: Familia) => new RegExp(`(^|[-_])(${PISTA[f]})([-_\\d]|$)`, "i").test(clase);

function clasesPara(prop: string, f: Familia, v: Vista, valor: string, buscado: Num | Rgba | null): Token[] {
  const { l } = v;
  const da = new Map<string, number>();
  const sumar = (clase: string, p: number) => da.set(clase, Math.max(da.get(clase) ?? -99, p));
  const color = buscado && "r" in buscado ? buscado : null;
  const num = buscado && "n" in buscado ? buscado : null;

  for (const x of l.efectos.get(prop === "background" ? "background-color" : prop) ?? []) {
    if (!utilitaria(x.clase, f)) continue;
    const texto = deClase(x, v);
    if (!texto) continue;
    const c = color && aColor(texto, v);
    const n = num && aNum(texto, f, v);
    if (c ? mismo(c, color!) : n ? igual(n, num!, v) : !buscado && texto === valor) sumar(x.clase, color ? puntos(`--${x.clase.replace(/^[a-z]+-/, "")}`, rolDe(prop)) + 1 : 1);
  }

  const raiz = raizDe(prop);
  if (l.tailwind && raiz) {
    const valida = (clase: string) => !l.clases.has(l.prefijo + clase);
    if (color) {
      for (const [k, x] of nombresDeColor(l)) {
        const texto = deClase(x, v);
        const c = texto && aColor(texto, v);
        if (c && mismo(c, color) && !(raiz === "text" && k in LETRA) && valida(`${raiz}-${k}`)) sumar(`${l.prefijo}${raiz}-${k}`, puntos(`--${k}`, rolDe(prop)));
      }
    } else if (num) {
      const resta = num.n < 0 && /^m|^(top|right|bottom|left|inset)/.test(raiz) && f === "espacio";
      const meta = resta ? { n: -num.n, u: num.u } : num;
      if (meta.n >= 0 || f === "interletra")
        for (const p of escala(prop, f, v, meta))
          if (igual(p.n, meta, v)) {
            // Con prefijo de la v3 el signo va adelante: `-tw-ml-2`; en la v4, `tw:-ml-2`.
            const clase = !resta ? l.prefijo + p.clase : l.prefijo.endsWith("-") ? `-${l.prefijo}${p.clase}` : `${l.prefijo}-${p.clase}`;
            sumar(clase, /-\d[\d.]*$/.test(clase) ? 2 : 2.5);
          }
    } else {
      const fijo =
        f === "alinear" && /^(left|center|right|justify|start|end)$/.test(valor) ? valor
        : valor === "100%" && f === "medida" ? "full"
        : valor === "auto" && (/^m[^ai]?$/.test(raiz) || raiz === "w" || raiz === "h") ? "auto"
        : valor === "none" && /^max-/.test(raiz) ? "none"
        : "";
      if (fijo && valida(`${raiz}-${fijo}`)) sumar(`${l.prefijo}${raiz}-${fijo}`, 2);
    }
  }
  const mejor = Math.max(...da.values());
  return [...da]
    .filter(([, p]) => p >= 0 || p === mejor)
    .sort((a, b) => b[1] - a[1] || a[0].length - b[0].length)
    .map(([nombre]) => ({ nombre, tipo: "clase", valor }));
}

// ───────── Lo que usa el editor ─────────

const seguro = <A extends unknown[], R>(f: (...a: A) => R, nada: () => R) => (...a: A): R => {
  try {
    return f(...a);
  } catch {
    return nada();
  }
};

/** Los anchos en px donde cambian las media queries de la página, de menor a mayor. */
export const cortes: () => number[] = seguro(() => {
  const { minimos, maximos } = lectura();
  return esWebflow() ? cortesWebflow(minimos) : [...new Set([...minimos, ...maximos])].sort((a, b) => a - b);
}, () => []);

// Lo que Webflow escribe en cada página, publicada o exportada.
const esWebflow = () => !!document.querySelector('html[data-wf-site], html[data-wf-page], meta[name="generator" i][content^="Webflow" i]');

/** Desde dónde se escriben los anchos de esta página. */
export const baseDeAnchos: () => Base = seguro(() => {
  const l = lectura();
  return baseDe({ webflow: esWebflow(), tailwind: l.tailwind > 0, minimos: l.minimos, maximos: l.maximos });
}, () => null);

const SEÑALES = ["class", "data-theme", "data-mode", "data-color-scheme", "data-color-mode", "data-bs-theme"];
const claro = (c: Rgba) => 0.299 * c.r + 0.587 * c.g + 0.114 * c.b > 140;

/** El fondo de un elemento, si tapa: el color o, si no, el promedio de su degradado. */
function fondo(el: Element): boolean | null {
  const e = getComputedStyle(el);
  const c = pintar(e.backgroundColor);
  if (c && c.a > 0.5) return claro(c);
  const tonos = (e.backgroundImage.includes("gradient(") ? e.backgroundImage.match(/(?:rgba?|oklch|oklab|lab|lch|color)\([^()]+\)/g) ?? [] : []).map(pintar).filter((x) => x && x.a > 0.5);
  return tonos.length ? tonos.filter((x) => claro(x!)).length * 2 >= tonos.length : null;
}

function mirarTema(): Tema {
  const { documentElement: html, body } = document;
  for (const el of [html, body])
    for (const a of SEÑALES) {
      const s = señal(el?.getAttribute(a) ?? "");
      if (s) return s;
    }
  // El contenedor que tapa toda la página le gana al body, que a veces quedó en blanco.
  const capas: Element[] = [html, body];
  for (let n: Element | undefined = body; n; ) {
    const r = n.getBoundingClientRect();
    n = [...n.children].find((x) => {
      const s = x.getBoundingClientRect();
      return !x.hasAttribute("data-retoque") && s.width >= r.width * 0.95 && s.height >= Math.max(r.height, innerHeight) * 0.95;
    });
    if (n) capas.push(n);
  }
  let es: boolean | null = null;
  for (const c of capas) es = fondo(c) ?? es;
  if (es === null) {
    const votos = [[0.5, 0.5], [0.08, 0.3], [0.92, 0.7]].map(([x, y]) => {
      let el: Element | null = document.elementsFromPoint(innerWidth * x, innerHeight * y).find((n) => !n.closest("[data-retoque]")) ?? null;
      for (; el; el = el.parentElement) {
        const f = fondo(el);
        if (f !== null) return f;
      }
      return null;
    }).filter((x) => x !== null);
    if (votos.length) es = votos.filter(Boolean).length * 2 > votos.length;
  }
  if (es !== null) return es ? "claro" : "oscuro";
  return esquemaOscuro(getComputedStyle(html)) ? "oscuro" : "claro";
}

/** El tema que se está viendo. */
export const tema: () => Tema = seguro(mirarTema, () => "claro");

function buscar(el: Element, prop: string, valor: string): Token[] {
  const f = familia(prop);
  const partes = partir(valor.trim(), " ");
  // Un `padding` de cuatro lados distintos no lo da un solo token.
  if (!f || !partes.length || (f !== "alinear" && partes.some((x) => x !== partes[0]))) return [];
  valor = partes[0];
  const v = vista(el, prop);
  const color = f === "color" ? aColor(valor, v) : null;
  const num = f === "color" || f === "alinear" ? null : aNum(valor, f, v);
  if (f === "color" && !color) return [];

  const clases = clasesPara(prop, f, v, valor, color ?? num).slice(0, 2);
  let vars: { x: Variable; p: number }[] = [];
  if (color?.a) {
    const lista = coloresDe(el, prop, v, color);
    // Un `--foreground` de fondo solo si no hay nada mejor.
    vars = lista.some((x) => x.p >= 1) ? lista.filter((x) => x.p >= 0) : lista;
  } else if (num) {
    // Un cero suelto no quiere decir nada; `--space-0` sí.
    vars = numerosDe(el, f, v).filter((x) => igual(x.n, num, v) && (num.n || x.p >= 2));
  }
  return [...vars.slice(0, 4 - clases.length).map(({ x }): Token => ({ nombre: x.nombre, tipo: "variable", valor, ...conUso(x, v.l) })), ...clases];
}

/** Los tokens del proyecto que dan exactamente `valor` en `prop` para `el`. */
export const candidatos: (el: Element, prop: string, valor: string) => Token[] = seguro(buscar, () => []);

const redondo = (n: number) => Math.round(n * 1e4) / 1e4;

function sugerir(el: Element, prop: string, max: number): Token[] {
  const f = familia(prop);
  if (!f || f === "alinear") return [];
  const v = vista(el, prop);
  if (f === "color") {
    const lista: Token[] = [];
    const vistos = new Set<string>();
    for (const { x, c } of coloresDe(el, prop, v)) {
      const valor = escrito(c);
      if (vistos.has(valor)) continue;
      vistos.add(valor);
      lista.push({ nombre: x.nombre, tipo: "variable", valor });
      if (lista.length === max) break;
    }
    return lista;
  }
  const { l } = v;
  const da = new Map<string, Token & { n: number }>();
  const sumar = (nombre: string, tipo: Token["tipo"], x: Num) => {
    const valor = `${redondo(x.n)}${x.u}`;
    if (!da.has(valor) && (x.n > 0 || f === "interletra")) da.set(valor, { nombre, tipo, valor, n: x.u || f !== "interlinea" ? x.n : x.n * v.em });
  };
  // En Tailwind, primero las clases: las variables del tema ya vienen ahí.
  for (const p of escala(prop, f, v)) sumar(l.prefijo + p.clase, "clase", p.n);
  for (const { x, n, p } of numerosDe(el, f, v)) if (p >= 1.9) sumar(x.nombre, "variable", n);
  let lista = [...da.values()];
  if (lista.length > max) {
    const ahora = aNum(v.e.getPropertyValue(prop), f, v)?.n ?? 0;
    const ya = new Set(f === "peso" || f === "opacidad" ? [] : usados([prop]));
    // Primero lo que la página ya usa; después, lo más parecido a lo de ahora.
    const lejos = (x: { n: number }) => Math.abs(Math.log((x.n + 1) / (Math.max(0, ahora) + 1))) - (ya.has(x.n) ? 100 : 0);
    lista = lista.sort((a, b) => lejos(a) - lejos(b)).slice(0, max);
  }
  return lista.sort((a, b) => a.n - b.n).map(({ nombre, tipo, valor }) => ({ nombre, tipo, valor }));
}

/** Para el panel: los tokens que sirven en `prop`, con su valor ya resuelto (px o color). */
export const sugeridos: (el: Element, prop: string, max?: number) => Token[] = seguro((el, prop, max = 12) => sugerir(el, prop, max), () => []);
