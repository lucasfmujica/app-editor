// Lo que el editor lee de la página: qué elemento es, cómo se llama, dónde
// vuelve a encontrarlo y qué medidas y colores ya usa. No escribe nada.

import { t } from "./idioma";
import { esWebflow, selectorDeClases } from "./webflow";

export type Rgba = { r: number; g: number; b: number; a: number };
type Elemento = HTMLElement;

// Se arma al llamar: el idioma se elige recién al montar el editor.
const nombres = (): Record<string, string> => {
  const texto = t("Texto", "Text");
  const imagen = t("Imagen", "Image");
  const lista = t("Lista", "List");
  const campo = t("Campo", "Field");
  return {
    a: t("Enlace", "Link"), button: t("Botón", "Button"), p: texto, span: texto, strong: texto, em: texto, label: t("Etiqueta", "Label"),
    img: imagen, picture: imagen, svg: t("Ícono", "Icon"), video: "Video", canvas: t("Lienzo", "Canvas"), section: t("Sección", "Section"),
    header: t("Cabecera", "Header"), footer: t("Pie", "Footer"), nav: t("Menú", "Menu"), main: t("Página", "Page"), article: t("Artículo", "Article"), ul: lista, ol: lista,
    li: t("Ítem", "Item"), input: campo, textarea: campo, form: t("Formulario", "Form"), hr: t("Línea", "Line"), figure: t("Figura", "Figure"),
  };
};

export function nombre(el: Element): string {
  const tag = el.tagName.toLowerCase();
  if (/^h[1-6]$/.test(tag)) return t("Título", "Heading");
  const e = getComputedStyle(el);
  const n = nombres()[tag];
  if (n && !(tag === "span" && el.children.length)) return n;
  if (e.display.includes("grid")) return t("Grilla", "Grid");
  if (e.display.includes("flex")) return e.flexDirection.startsWith("column") ? t("Columna", "Column") : t("Fila", "Row");
  return t("Caja", "Box");
}

export function detalle(el: Element): string {
  const textos: string[] = [];
  const pasos = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  while (pasos.nextNode() && textos.length < 12) textos.push(pasos.currentNode.nodeValue ?? "");
  const t = (el.getAttribute("aria-label") || textos.join(" ") || el.getAttribute("alt") || "").replace(/\s+/g, " ").trim();
  return t.length > 42 ? `${t.slice(0, 40).trim()}…` : t;
}

// El elemento de React más cercano y los componentes que lo contienen, para que
// el agente encuentre el archivo sin adivinar (solo existe en desarrollo).
export function componentes(el: Element): string[] {
  type Fibra = { _debugOwner?: Fibra; name?: string; type?: { name?: string; displayName?: string }; owner?: Fibra };
  const clave = Object.keys(el).find((k) => k.startsWith("__reactFiber$"));
  let f = clave ? (el as unknown as Record<string, Fibra>)[clave]._debugOwner : undefined;
  const lista: string[] = [];
  while (f && lista.length < 4) {
    const n = f.name ?? f.type?.displayName ?? f.type?.name;
    if (n && !lista.includes(n)) lista.push(n);
    f = f._debugOwner ?? f.owner;
  }
  return lista;
}

// Una copia del editor (algo que se mudó) tiene las mismas clases que el original: no cuenta.
export const encontrar = (s: string): Element | null => [...document.querySelectorAll(s)].find((x) => !x.closest("[data-ed-clon]")) ?? null;

export function selector(el: Element): string {
  if (esWebflow()) return selectorDeClases(el);
  const partes: string[] = [];
  let n: Element | null = el;
  while (n && n !== document.body) {
    if (n.id && document.querySelectorAll(`#${CSS.escape(n.id)}`).length === 1) {
      partes.unshift(`#${CSS.escape(n.id)}`);
      return partes.join(" > ");
    }
    const t = n.tagName.toLowerCase();
    const iguales: Element[] = n.parentElement ? [...n.parentElement.children].filter((x) => x.tagName === n!.tagName && !x.hasAttribute("data-ed-clon")) : [];
    partes.unshift(iguales.length > 1 ? `${t}:nth-of-type(${iguales.indexOf(n) + 1})` : t);
    n = n.parentElement;
  }
  return `body > ${partes.join(" > ")}`;
}

// Los que están hechos con lo mismo: las mismas clases, o el mismo lugar
// adentro de un contenedor que se repite (el título de cada tarjeta).
export function iguales(el: Element, vueltas = 4): Element[] {
  const clases = el.getAttribute("class");
  if (clases) {
    const todos = [...document.querySelectorAll(`${el.tagName.toLowerCase()}[class="${CSS.escape(clases)}"]`)];
    return todos.includes(el) ? todos : [el];
  }
  const padre = el.parentElement;
  if (!padre || padre === document.body || !vueltas) return [el];
  const i = [...padre.children].indexOf(el);
  const lista = iguales(padre, vueltas - 1).map((p) => p.children[i]).filter((x) => x?.tagName === el.tagName);
  return lista.includes(el) ? lista : [el];
}

// Un texto que se puede reescribir en el lugar: el suyo propio, con o sin un
// ícono al lado, y sin otras palabras adentro de otro elemento.
export const textoPropio = (el: Element) => [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.nodeValue).join("");
export const soloTexto = (el: Element) => !!textoPropio(el).trim() && ![...el.children].some((x) => x.textContent?.trim());

export const tieneTexto = (el: Element) =>
  [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent?.trim()) ||
  (/^(H[1-6]|P|BUTTON|LABEL|SUMMARY)$/.test(el.tagName) && !!el.textContent?.trim());

export function debajo(x: number, y: number, propio: Element): Elemento | null {
  for (const el of document.elementsFromPoint(x, y)) {
    if (el === propio || el === document.documentElement || el === document.body) continue;
    const svg = el.closest("svg");
    return (svg ?? el) as Elemento;
  }
  return null;
}

// Un título, un párrafo o un botón se eligen enteros aunque por dentro estén en
// pedazos; otro clic entra a la palabra.
export function entero(el: Elemento): Elemento {
  const t = el.closest<Elemento>("h1, h2, h3, h4, h5, h6, p, button, label, summary, a");
  if (!t || t === el) return el;
  if (el instanceof SVGElement && !/^(BUTTON|A|SUMMARY)$/.test(t.tagName)) return el;
  return t.querySelector("div, img, video, section, article, p, h1, h2, h3, h4, ul") ? el : t;
}

const tela = typeof document === "undefined" ? null : document.createElement("canvas");
const pincel = tela?.getContext("2d", { willReadFrequently: true });

export function color(valor: string): Rgba {
  if (!pincel || !tela) return { r: 0, g: 0, b: 0, a: 1 };
  tela.width = tela.height = 1;
  pincel.fillStyle = "#000";
  pincel.fillStyle = valor;
  pincel.fillRect(0, 0, 1, 1);
  const [r, g, b, a] = pincel.getImageData(0, 0, 1, 1).data;
  return { r, g, b, a: Math.round((a / 255) * 100) / 100 };
}

const dos = (n: number) => Math.round(n).toString(16).padStart(2, "0");
export const hex = (c: Rgba) => `#${dos(c.r)}${dos(c.g)}${dos(c.b)}`;
export const escrito = (c: Rgba) =>
  c.a >= 1 ? hex(c) : `rgb(${Math.round(c.r)} ${Math.round(c.g)} ${Math.round(c.b)} / ${c.a})`;

// Lo que la página ya usa, de lo más repetido a lo menos: se ofrece al lado de
// cada campo para no sumar un valor nuevo sin querer.
export function usados(props: string[], max = 6): number[] {
  const cuenta = new Map<number, number>();
  const vistos = document.querySelectorAll("body *");
  const salto = Math.max(1, Math.floor(vistos.length / 900));
  for (let i = 0; i < vistos.length; i += salto) {
    const e = getComputedStyle(vistos[i]);
    for (const p of props) {
      const v = e.getPropertyValue(p);
      if (!/^[\d.]+px$/.test(v)) continue;
      const n = parseFloat(v);
      if (n > 0 && n < 200 && Number.isInteger(n)) cuenta.set(n, (cuenta.get(n) ?? 0) + 1);
    }
  }
  return [...cuenta].sort((a, b) => b[1] - a[1]).slice(0, max).map((x) => x[0]).sort((a, b) => a - b);
}

export function paleta(max = 10): string[] {
  const cuenta = new Map<string, number>();
  const vistos = document.querySelectorAll("body *");
  const salto = Math.max(1, Math.floor(vistos.length / 900));
  for (let i = 0; i < vistos.length; i += salto) {
    const e = getComputedStyle(vistos[i]);
    for (const p of [e.color, e.backgroundColor, e.borderTopWidth !== "0px" ? e.borderTopColor : ""])
      if (p) cuenta.set(p, (cuenta.get(p) ?? 0) + 1);
  }
  const lista = new Set<string>();
  for (const [v] of [...cuenta].sort((a, b) => b[1] - a[1])) {
    const c = color(v);
    if (c.a === 1) lista.add(hex(c));
    if (lista.size === max) break;
  }
  return [...lista];
}
