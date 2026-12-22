import type { Cambios } from "./cambios";
import { campo, matriz, muestra, opciones, riel, toques, type Mando } from "./controles";
import { h } from "./h";
import { icono, type Icono } from "./iconos";
import { t } from "./idioma";
import { detalle, iguales, nombre, tieneTexto, usados } from "./pagina";
import { sugeridos } from "./tokens";

const LADOS = ["top", "right", "bottom", "left"] as const;
const px = (v: string) => Math.round(parseFloat(v) * 100) / 100 || 0;

// Ancho y alto a mano: si un tope de la página no lo deja, también lo corre.
export function medida(el: Element, eje: "width" | "height", v: number | string): Record<string, string> {
  if (typeof v === "string") return CSS.supports(eje, v) ? { [eje]: v } : {};
  const e = getComputedStyle(el);
  const props: Record<string, string> = { [eje]: `${v}px` };
  if (e.display === "inline") props.display = "inline-block";
  const tope = parseFloat(e.getPropertyValue(`max-${eje}`));
  const piso = parseFloat(e.getPropertyValue(`min-${eje}`));
  if (!e.getPropertyValue(`max-${eje}`).endsWith("%") && tope < v) props[`max-${eje}`] = "none";
  if (piso > v) props[`min-${eje}`] = "0px";
  const p = el.parentElement && getComputedStyle(el.parentElement);
  if (p?.display.includes("flex") && p.flexDirection.startsWith("row") === (eje === "width")) {
    props["flex-grow"] = "0";
    props["flex-shrink"] = "0";
    props["flex-basis"] = "auto";
  }
  return props;
}

export function moverA(el: Element, x: number, y: number): Record<string, string> {
  const p: Record<string, string> = { translate: x || y ? `${x}px ${y}px` : "none" };
  if (getComputedStyle(el).display === "inline") p.display = "inline-block";
  return p;
}

export function corrido(el: Element): [number, number] {
  const t = getComputedStyle(el).translate;
  const [x, y] = t === "none" ? [0, 0] : t.split(" ").map(parseFloat);
  return [x || 0, y || 0];
}

export function panelDe(el: HTMLElement | SVGElement, cambios: Cambios, m: Mando, acciones: {
  padre: () => void;
  nota: () => void;
  cerrar: () => void;
  zona: (z: "padding" | "margin" | null) => void;
}) {
  const e = getComputedStyle(el);
  const poner = (props: Record<string, string>) => cambios.poner(el, props);
  const del = (prop: string, max = 8) => () => sugeridos(el, prop, max);
  const tocados = () => cambios.buscar(el)?.css ?? {};

  const fila = (texto: string, props: string[], ...controles: (Node | false)[]) => {
    const l = h("button", { type: "button", clase: "rotulo", click: () => {
      if (!props.some((p) => tocados()[p])) return;
      m.empezar();
      cambios.sacar(el, props);
    } }, texto);
    m.refrescos.push(() => {
      const si = props.some((p) => tocados()[p]);
      l.classList.toggle("tocado", si);
      l.title = si ? t("Volver a como estaba", "Reset") : "";
      l.tabIndex = si ? 0 : -1;
    });
    return h("div", { clase: "fila" }, l, ...controles);
  };

  // Padding y margen: dos campos, o cuatro si se abren los lados.
  const aire = (texto: string, base: "padding" | "margin") => {
    const props = LADOS.map((l) => `${base}-${l}`);
    const lado = (i: number) => px(e.getPropertyValue(props[i]));
    const min = base === "padding" ? 0 : -400;
    const ver = () => usados(props);
    const par = (signo: Icono, titulo: string, a: number, b: number) =>
      campo(m, { signo, titulo, min, usados: ver, tokens: del(props[0]), leer: () => (lado(a) === lado(b) ? lado(a) : `${lado(a)}, ${lado(b)}`), poner: (v) => poner({ [props[a]]: `${v}px`, [props[b]]: `${v}px` }) });
    const uno = (i: number, signo: Icono, titulo: string) =>
      campo(m, { signo, titulo, min, usados: ver, tokens: del(props[0]), leer: () => lado(i), poner: (v) => poner({ [props[i]]: `${v}px` }) });
    const n = texto.toLowerCase();
    const cuatro = h("div", { clase: "cuatro" }, h("div", {},
      uno(3, "ladoI", t(`${texto} izquierdo`, `Left ${n}`)), uno(0, "ladoA", t(`${texto} de arriba`, `Top ${n}`)), uno(1, "ladoD", t(`${texto} derecho`, `Right ${n}`)), uno(2, "ladoB", t(`${texto} de abajo`, `Bottom ${n}`))));
    const abrir = h("button", { type: "button", clase: "icono chico", title: t("Lado por lado", "Each side"), "aria-label": t(`${texto} lado por lado`, `${texto} on each side`), "aria-expanded": "false", html: icono("lados"), click: () => {
      const si = abrir.ariaExpanded !== "true";
      abrir.ariaExpanded = String(si);
      cuatro.classList.toggle("va", si);
    } });
    const f = fila(texto, props, h("div", { clase: "par" }, par("costados", t(`${n} a los costados`, `${texto} left and right`), 3, 1), par("arribabajo", t(`${n} arriba y abajo`, `${texto} top and bottom`), 0, 2)), abrir);
    const grupo = h("div", { pointerenter: () => acciones.zona(base), pointerleave: () => acciones.zona(null) }, f, cuatro);
    return grupo;
  };

  const texto = tieneTexto(el);
  const flex = e.display.includes("flex");
  const grid = e.display.includes("grid");
  const esSvg = el instanceof SVGElement;
  const cantidad = iguales(el).length;

  const cuerpo: (Node | false)[] = [];

  if (cantidad > 1)
    cuerpo.push(h("div", { clase: "fila" }, opciones(m, {
      titulo: t("A cuáles se aplica", "Apply to"),
      lista: [
        { v: "uno", texto: t("Solo este", "Just this one"), titulo: t("El cambio va solo a este elemento", "The change goes to this element only") },
        { v: "todos", texto: t(`Los ${cantidad} iguales`, `All ${cantidad} alike`), titulo: t(`El cambio va a los ${cantidad} que están hechos igual`, `The change goes to all ${cantidad} built the same way`) },
      ],
      leer: () => (cambios.alcance(el) ? "todos" : "uno"),
      poner: (v) => {
        const c = cambios.de(el);
        c.todos = v === "todos";
        c.alcance = true;
        c.iguales = cantidad;
        cambios.pintar();
      },
    })));

  if (texto) {
    const fs = () => px(e.fontSize);
    cuerpo.push(
      fila(t("Letra", "Font"), ["font-size", "font-weight"], h("div", { clase: "par" },
        campo(m, { signo: "letra", titulo: t("Tamaño de la letra", "Font size"), min: 6, max: 400, usados: () => usados(["font-size"]), tokens: del("font-size"), leer: fs, poner: (v) => poner({ "font-size": `${v}px` }) }),
        campo(m, { signo: "peso", titulo: t("Peso", "Weight"), min: 100, max: 900, paso: 100, leer: () => e.fontWeight, poner: (v) => poner({ "font-weight": `${v}` }) }))),
      fila(t("Renglón", "Line"), ["line-height", "letter-spacing"], h("div", { clase: "par" },
        campo(m, { signo: "renglon", titulo: t("Interlineado", "Line height"), min: 0.6, max: 4, paso: 0.01, leer: () => (e.lineHeight === "normal" ? 1.2 : Math.round((px(e.lineHeight) / fs()) * 100) / 100), poner: (v) => poner({ "line-height": `${v}` }) }),
        campo(m, { signo: "tracking", titulo: t("Espacio entre letras, en em", "Letter spacing, in em"), min: -0.2, max: 1, paso: 0.005, leer: () => (e.letterSpacing === "normal" ? 0 : Math.round((parseFloat(e.letterSpacing) / fs()) * 1000) / 1000), poner: (v) => poner({ "letter-spacing": `${v}em` }) }))),
      fila(t("Alinear", "Align"), ["text-align"], opciones(m, {
        titulo: t("Alinear el texto", "Text alignment"),
        lista: [
          { v: "left", icono: "izquierda", titulo: t("A la izquierda", "Left") },
          { v: "center", icono: "centro", titulo: t("Al centro", "Center") },
          { v: "right", icono: "derecha", titulo: t("A la derecha", "Right") },
        ],
        leer: () => (e.textAlign === "start" ? "left" : e.textAlign === "end" ? "right" : e.textAlign),
        poner: (v) => poner({ "text-align": v }),
      })),
      fila(t("Estilo", "Style"), ["text-decoration-line", "font-style", "text-transform", "text-wrap"], toques(m, {
        titulo: t("Estilo del texto", "Text style"),
        lista: [
          { icono: "subrayado", titulo: t("Subrayado", "Underline"), leer: () => e.textDecorationLine.includes("underline"), poner: (si) => poner({ "text-decoration-line": si ? "underline" : "none" }) },
          { icono: "cursiva", titulo: t("Cursiva", "Italic"), leer: () => e.fontStyle === "italic", poner: (si) => poner({ "font-style": si ? "italic" : "normal" }) },
          { icono: "mayusculas", titulo: t("Mayúsculas", "Uppercase"), leer: () => e.textTransform === "uppercase", poner: (si) => poner({ "text-transform": si ? "uppercase" : "none" }) },
          { icono: "parejo", titulo: t("Renglones parejos (text-wrap: balance)", "Balanced lines (text-wrap: balance)"), leer: () => e.getPropertyValue("text-wrap").includes("balance"), poner: (si) => poner({ "text-wrap": si ? "balance" : "wrap" }) },
        ],
      })),
      fila("Color", ["color"], muestra(m, { titulo: t("Color del texto", "Text color"), tokens: del("color", 16), leer: () => e.color, poner: (v) => poner({ color: v }) })),
      h("hr"),
    );
  }

  const lado = (eje: "width" | "height") => () => {
    const v = e.getPropertyValue(eje);
    return v === "auto" ? Math.round(el.getBoundingClientRect()[eje]) : Math.round(px(v));
  };
  const DEL_ANCHO = ["display", "max-width", "max-height", "min-width", "min-height", "flex-grow", "flex-shrink", "flex-basis"];
  cuerpo.push(
    fila(t("Tamaño", "Size"), ["width", "height", ...DEL_ANCHO], h("div", { clase: "par" },
      campo(m, { signo: "ancho", titulo: t("Ancho: un número, 100% o auto", "Width: a number, 100% or auto"), min: 0, libre: true, leer: lado("width"), poner: (v) => poner(medida(el, "width", v)) }),
      campo(m, { signo: "alto", titulo: t("Alto: un número, 100% o auto", "Height: a number, 100% or auto"), min: 0, libre: true, leer: lado("height"), poner: (v) => poner(medida(el, "height", v)) }))),
    fila(t("Mover", "Move"), ["translate"], h("div", { clase: "par" },
      campo(m, { pre: "X", titulo: t("Mover de costado", "Move sideways"), leer: () => Math.round(corrido(el)[0]), poner: (v) => poner(moverA(el, Number(v), corrido(el)[1])) }),
      campo(m, { pre: "Y", titulo: t("Mover de arriba abajo", "Move up or down"), leer: () => Math.round(corrido(el)[1]), poner: (v) => poner(moverA(el, corrido(el)[0], Number(v))) }))),
  );

  if ((flex || grid) && el.children.length) {
    const columna = () => flex && e.flexDirection.startsWith("column");
    const lugar = (v: string) => (/center/.test(v) ? 1 : /end|right|bottom/.test(v) ? 2 : /space|stretch|normal|start|left|top|baseline/.test(v) ? 0 : 0);
    const VALOR = flex ? ["flex-start", "center", "flex-end"] : ["start", "center", "end"];
    const principal = flex ? "justify-content" : "justify-items";
    cuerpo.push(
      h("hr"),
      flex && fila(t("Dirección", "Direction"), ["flex-direction"], opciones(m, {
        titulo: t("Dirección", "Direction"),
        lista: [{ v: "row", icono: "fila", titulo: t("En fila", "In a row") }, { v: "column", icono: "columna", titulo: t("En columna", "In a column") }],
        leer: () => e.flexDirection,
        poner: (v) => poner({ "flex-direction": v }),
      })),
      el.children.length > 1 && fila(t("Espacio", "Gap"), ["gap"],
        riel(m, { titulo: t("Espacio entre los de adentro", "Space between children"), min: 0, max: 80, leer: () => px(e.columnGap === "normal" ? "0" : columna() ? e.rowGap : e.columnGap), poner: (v) => poner({ gap: `${v}px` }) }),
        campo(m, { titulo: t("Espacio entre los de adentro", "Space between children"), min: 0, usados: () => usados(["row-gap", "column-gap"]), tokens: del("gap"), leer: () => px(columna() ? e.rowGap : e.columnGap), poner: (v) => poner({ gap: `${v}px` }) })),
      fila(t("Ubicar", "Place"), [principal, "align-items"], matriz(m, {
        leer: () => {
          const a = lugar(e.getPropertyValue(principal));
          const b = lugar(e.alignItems);
          return columna() ? [b, a] : [a, b];
        },
        poner: (x, y) => poner(columna() ? { "justify-content": VALOR[y], "align-items": VALOR[x] } : { [principal]: VALOR[x], "align-items": VALOR[y] }),
      })),
    );
  }

  cuerpo.push(h("hr"), !esSvg && aire("Padding", "padding"), aire(t("Margen", "Margin"), "margin"), h("hr"));

  if (!esSvg)
    cuerpo.push(
      fila(t("Esquinas", "Corners"), ["border-radius"],
        riel(m, { titulo: t("Esquinas", "Corners"), min: 0, max: 64, leer: () => px(e.borderTopLeftRadius), poner: (v) => poner({ "border-radius": `${v}px` }) }),
        campo(m, { titulo: t("Esquinas", "Corners"), min: 0, usados: () => usados(["border-top-left-radius"]), tokens: del("border-radius"), leer: () => (e.borderTopLeftRadius.endsWith("%") ? e.borderTopLeftRadius : px(e.borderTopLeftRadius)), poner: (v) => poner({ "border-radius": `${v}px` }) })),
      fila(t("Relleno", "Fill"), ["background-color"], muestra(m, { titulo: t("Color del relleno", "Fill color"), tokens: del("background-color", 16), leer: () => e.backgroundColor, poner: (v) => poner({ "background-color": v }) })),
      fila(t("Borde", "Border"), ["border-width", "border-style", "border-color"],
        muestra(m, { titulo: t("Color del borde", "Border color"), tokens: del("border-color", 16), leer: () => (px(e.borderTopWidth) ? e.borderTopColor : "transparent"), poner: (v) =>
          poner({ "border-color": v, ...(px(e.borderTopWidth) ? {} : { "border-width": "1px", "border-style": "solid" }) }) }),
        campo(m, { titulo: t("Grosor del borde", "Border width"), min: 0, max: 40, leer: () => px(e.borderTopWidth), poner: (v) =>
          poner({ "border-width": `${v}px`, ...(e.borderTopStyle === "none" ? { "border-style": "solid" } : {}) }) })),
    );
  else if (!texto) cuerpo.push(fila("Color", ["color"], muestra(m, { titulo: t("Color del ícono", "Icon color"), tokens: del("color", 16), leer: () => e.color, poner: (v) => poner({ color: v }) })));

  cuerpo.push(
    fila(t("Opacidad", "Opacity"), ["opacity"],
      riel(m, { titulo: t("Opacidad", "Opacity"), min: 0, max: 100, leer: () => Math.round(Number(e.opacity) * 100), poner: (v) => poner({ opacity: `${v / 100}` }) }),
      campo(m, { titulo: t("Opacidad", "Opacity"), min: 0, max: 100, leer: () => Math.round(Number(e.opacity) * 100), poner: (v) => poner({ opacity: `${Number(v) / 100}` }) })),
  );

  const d = texto || el.tagName === "BUTTON" || el.tagName === "A" ? detalle(el) : "";
  return [
    h("div", { clase: "cabeza" },
      h("b", {}, nombre(el)),
      h("span", {}, d),
      h("button", { type: "button", clase: "icono chico", title: t("Elegir lo que lo contiene (Shift Enter)", "Select its parent (Shift Enter)"), "aria-label": t("Elegir lo que lo contiene", "Select its parent"), html: icono("subir"), click: acciones.padre }),
      h("button", { type: "button", clase: "icono chico", title: t("Dejar una nota (C)", "Leave a note (C)"), "aria-label": t("Dejar una nota", "Leave a note"), html: icono("nota"), click: acciones.nota }),
      h("button", { type: "button", clase: "icono chico", title: t("Soltar (Esc)", "Deselect (Esc)"), "aria-label": t("Soltar", "Deselect"), html: icono("cerrar"), click: acciones.cerrar })),
    h("div", { clase: "cuerpo", "data-lenis-prevent": true }, ...cuerpo.filter((x): x is Node => !!x)),
  ];
}
