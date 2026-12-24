import { alCuadro, h, arrastrar } from "./h";
import { icono, type Icono } from "./iconos";
import { t } from "./idioma";
import type { Token } from "./contratos";
import { color, escrito, hex, paleta, type Rgba } from "./pagina";

// Los controles del panel, con los gestos de Figma y Framer: cada número se
// arrastra de costado, sube y baja con las flechas (Shift, de a 10) y acepta
// una cuenta ("24+8").

export type Mando = {
  raiz: HTMLElement;
  empezar: () => void;
  moviendo: (si: boolean) => void;
  refrescos: (() => void)[];
};

const redondo = (n: number, paso: number) => Number((Math.round(n / paso) * paso).toFixed(3));

export function campo(m: Mando, o: {
  pre?: string;
  signo?: Icono;
  titulo: string;
  leer: () => number | string;
  poner: (v: number | string) => void;
  min?: number;
  max?: number;
  paso?: number;
  libre?: boolean;
  usados?: () => number[];
  // Los del proyecto van primero: si hay, no se ofrecen los sueltos.
  tokens?: () => Token[];
}) {
  const paso = o.paso ?? 1;
  const entre = (n: number) => redondo(Math.min(o.max ?? 9999, Math.max(o.min ?? -9999, n)), paso);
  const input = h("input", { type: "text", "aria-label": o.titulo, spellcheck: "false", autocomplete: "off" });
  const caja = h("label", { clase: "campo", title: o.titulo }, (o.pre || o.signo) && h("span", { clase: "pre", html: o.signo && icono(o.signo) }, o.pre), input);
  const refrescar = () => {
    if ((m.raiz.getRootNode() as ShadowRoot).activeElement !== input) input.value = String(o.leer());
    caja.classList.toggle("mixto", String(o.leer()).includes(","));
  };
  const numero = () => parseFloat(String(o.leer())) || 0;
  const aceptar = () => {
    const t = input.value.trim().replace(",", ".").replace(/px$/, "");
    const cuenta = t.match(/^(-?[\d.]+)\s*([-+*/])\s*([\d.]+)$/);
    let v: number | string = t;
    if (cuenta) {
      const [a, b] = [Number(cuenta[1]), Number(cuenta[3])];
      v = { "+": a + b, "-": a - b, "*": a * b, "/": b ? a / b : a }[cuenta[2]] ?? a;
    } else if (t && !Number.isNaN(Number(t))) v = Number(t);
    if (String(v) !== String(o.leer()) && (typeof v === "number" || (o.libre && v))) {
      m.empezar();
      o.poner(typeof v === "number" ? entre(v) : v);
    }
    input.value = String(o.leer());
  };
  input.addEventListener("keydown", (e) => {
    e.stopPropagation();
    if (e.key === "Enter") input.blur();
    if (e.key === "Escape") {
      input.value = String(o.leer());
      input.blur();
    }
    if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      e.preventDefault();
      m.empezar();
      o.poner(entre(numero() + (e.key === "ArrowUp" ? 1 : -1) * paso * (e.shiftKey ? 10 : 1)));
      input.value = String(o.leer());
      input.select();
    }
  });
  let chips: HTMLElement | null = null;
  input.addEventListener("focus", () => {
    input.select();
    const propios = (o.tokens?.() ?? []).map((x) => ({ n: parseFloat(x.valor), nombre: x.nombre })).filter((x) => !Number.isNaN(x.n));
    const lista = propios.length ? propios : (o.usados?.() ?? []).map((n) => ({ n, nombre: "" }));
    if (!lista.length) return;
    chips = h("div", { clase: "usados" }, h("span", {}, propios.length ? t("Del proyecto", "From the project") : t("En tu página", "On your page")), ...lista.map(({ n, nombre }) =>
      h("button", { type: "button", title: nombre || undefined, pointerdown: (e: Event) => {
        e.preventDefault();
        m.empezar();
        o.poner(n);
        input.value = String(o.leer());
      } }, String(n))));
    // Flotan al costado del panel: no empujan nada ni tapan ningún campo.
    const tarjeta = caja.closest<HTMLElement>(".panel, .color") ?? m.raiz;
    const r = tarjeta.getBoundingClientRect();
    chips.classList.toggle("der", r.left < 250);
    chips.style.top = `${Math.round(caja.getBoundingClientRect().top - r.top - 9)}px`;
    tarjeta.append(chips);
    alCuadro(() => chips?.classList.add("va"));
  });
  input.addEventListener("blur", () => {
    aceptar();
    const c = chips;
    chips = null;
    c?.classList.remove("va");
    setTimeout(() => c?.remove(), 250);
  });
  caja.addEventListener("pointerdown", (e) => {
    if ((m.raiz.getRootNode() as ShadowRoot).activeElement === input) return;
    e.preventDefault();
    const inicio = numero();
    arrastrar(e, {
      empezar: () => {
        m.empezar();
        m.moviendo(true);
      },
      mover: (dx, _dy, ev) => o.poner(entre(inicio + Math.round(dx / 2) * paso * (ev.shiftKey ? 10 : 1))),
      soltar: () => m.moviendo(false),
      toque: () => input.focus(),
      deCostado: true,
    });
  });
  m.refrescos.push(refrescar);
  return caja;
}

export function riel(m: Mando, o: { titulo: string; min: number; max: number; leer: () => number; poner: (n: number) => void }) {
  const r = h("input", { type: "range", clase: "riel", min: o.min, max: o.max, step: 1, "aria-label": o.titulo });
  let va = false;
  // Con el dedo, el navegador salta al punto tocado antes de saber si es un scroll del panel:
  // el valor recién vale cuando el dedo va de costado o se levanta.
  let duda: { x: number; y: number; valor: string } | null = null;
  const empezar = () => {
    duda = null;
    m.empezar();
    m.moviendo(true);
  };
  const aplicar = () => {
    o.poner(Number(r.value));
    pintar();
  };
  r.addEventListener("pointerdown", (e) => {
    va = true;
    if (e.pointerType === "touch") duda = { x: e.clientX, y: e.clientY, valor: r.value };
    else empezar();
  });
  r.addEventListener("pointermove", (e) => {
    if (!duda) return;
    const dx = Math.abs(e.clientX - duda.x);
    if (dx >= 8 && dx > Math.abs(e.clientY - duda.y)) empezar(), aplicar();
  });
  r.addEventListener("pointerup", () => duda && (empezar(), aplicar()));
  r.addEventListener("pointercancel", () => {
    if (duda) r.value = duda.valor;
    duda = null;
    va = false;
    m.moviendo(false);
    pintar();
  });
  r.addEventListener("keydown", (e) => {
    e.stopPropagation();
    if (e.key.startsWith("Arrow")) m.empezar();
  });
  r.addEventListener("input", () => !duda && aplicar());
  r.addEventListener("change", () => {
    if (duda) return;
    va = false;
    m.moviendo(false);
  });
  const pintar = () => r.style.setProperty("--v", `${((Number(r.value) - o.min) / (o.max - o.min)) * 100}%`);
  m.refrescos.push(() => {
    if (!va) r.value = String(Math.min(o.max, o.leer()));
    pintar();
  });
  return r;
}

export function opciones<T extends string>(m: Mando, o: {
  titulo: string;
  lista: { v: T; icono?: Icono; texto?: string; titulo: string }[];
  leer: () => T | string;
  poner: (v: T) => void;
}) {
  const pastilla = h("i", {});
  const botones = o.lista.map((x) =>
    h("button", { type: "button", title: x.titulo, "aria-label": x.titulo, html: x.icono ? icono(x.icono) : undefined, click: () => {
      m.empezar();
      o.poner(x.v);
    } }, x.texto));
  m.refrescos.push(() => {
    const i = o.lista.findIndex((x) => x.v === o.leer());
    botones.forEach((b, j) => b.setAttribute("aria-pressed", String(i === j)));
    pastilla.style.opacity = i < 0 ? "0" : "1";
    if (i >= 0) pastilla.style.translate = `${i * 100}% 0`;
  });
  return h("div", { clase: "opciones", role: "group", "aria-label": o.titulo, style: `--n:${o.lista.length}` }, pastilla, ...botones);
}

// Varios que se prenden y se apagan por separado, en una sola fila.
export function toques(m: Mando, o: { titulo: string; lista: { icono: Icono; titulo: string; leer: () => boolean; poner: (si: boolean) => void }[] }) {
  const botones = o.lista.map((x) =>
    h("button", { type: "button", title: x.titulo, "aria-label": x.titulo, html: icono(x.icono), click: () => {
      m.empezar();
      x.poner(!x.leer());
    } }));
  m.refrescos.push(() => botones.forEach((b, i) => b.setAttribute("aria-pressed", String(o.lista[i].leer()))));
  return h("div", { clase: "opciones toques", role: "group", "aria-label": o.titulo, style: `--n:${o.lista.length}` }, ...botones);
}

// La matriz de alineación de Figma: nueve puntos, uno por lugar.
export function matriz(m: Mando, o: { leer: () => [number, number]; poner: (x: number, y: number) => void }) {
  const nombres = t("arriba,al medio,abajo|a la izquierda,al centro,a la derecha", "top,middle,bottom|left,center,right").split("|").map((x) => x.split(","));
  const puntos = [0, 1, 2].flatMap((y) => [0, 1, 2].map((x) => {
    const lugar = `${nombres[0][y]} ${nombres[1][x]}`;
    const titulo = t(`Alinear ${lugar}`, `Align ${lugar}`);
    return h("button", { type: "button", title: titulo, "aria-label": titulo, click: () => {
      m.empezar();
      o.poner(x, y);
    } });
  }));
  m.refrescos.push(() => {
    const [x, y] = o.leer();
    puntos.forEach((p, i) => p.setAttribute("aria-pressed", String(i === y * 3 + x)));
  });
  return h("div", { clase: "matriz" }, ...puntos);
}

type Hsv = { h: number; s: number; v: number };
function aHsv({ r, g, b }: Rgba): Hsv {
  const [R, G, B] = [r / 255, g / 255, b / 255];
  const v = Math.max(R, G, B);
  const d = v - Math.min(R, G, B);
  const t = !d ? 0 : v === R ? ((G - B) / d) % 6 : v === G ? (B - R) / d + 2 : (R - G) / d + 4;
  return { h: (t * 60 + 360) % 360, s: v ? d / v : 0, v };
}
function deHsv({ h: t, s, v }: Hsv, a: number): Rgba {
  const f = (n: number) => {
    const k = (n + t / 60) % 6;
    return 255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1)));
  };
  return { r: f(5), g: f(3), b: f(1), a };
}

let abierto: (() => void) | null = null;
export const cerrarColor = () => {
  const habia = !!abierto;
  abierto?.();
  return habia;
};

export function muestra(m: Mando, o: { titulo: string; leer: () => string; poner: (v: string) => void; tokens?: () => Token[] }) {
  const tinte = h("i", {});
  const boton = h("button", { type: "button", clase: "tinte", title: o.titulo, "aria-label": o.titulo }, tinte);
  const input = h("input", { type: "text", "aria-label": t(`${o.titulo}, en hexadecimal`, `${o.titulo}, in hex`), spellcheck: "false", autocomplete: "off" });
  const texto = () => {
    const c = color(o.leer());
    return c.a === 0 ? t("Sin color", "No color") : hex(c).slice(1).toUpperCase() + (c.a < 1 ? ` ${Math.round(c.a * 100)}%` : "");
  };
  const refrescar = () => {
    tinte.style.background = o.leer();
    if ((m.raiz.getRootNode() as ShadowRoot).activeElement !== input) input.value = texto();
  };
  m.refrescos.push(refrescar);
  input.addEventListener("focus", () => input.select());
  input.addEventListener("keydown", (e) => {
    e.stopPropagation();
    if (e.key === "Enter" || e.key === "Escape") {
      if (e.key === "Escape") input.value = texto();
      input.blur();
    }
  });
  input.addEventListener("blur", () => {
    const t = input.value.trim();
    const v = /^[\da-f]{3,8}$/i.test(t) ? `#${t}` : t;
    if (t !== texto() && CSS.supports("color", v)) {
      m.empezar();
      o.poner(v);
    }
    refrescar();
  });

  boton.addEventListener("click", () => {
    if (boton.ariaExpanded === "true") return abierto?.();
    abierto?.();
    const c0 = color(o.leer());
    let a = c0.a || 1;
    let c = aHsv(c0);
    const perilla = h("i", {});
    const plano = h("div", { clase: "plano" }, perilla);
    const tono = h("input", { type: "range", clase: "riel tono", min: 0, max: 359, "aria-label": t("Tono", "Hue") });
    const alfa = h("input", { type: "range", clase: "riel", min: 0, max: 100, "aria-label": t("Opacidad del color", "Color opacity") });
    const ver = () => {
      plano.style.background = `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, hsl(${c.h} 100% 50%))`;
      perilla.style.left = `${c.s * 100}%`;
      perilla.style.top = `${(1 - c.v) * 100}%`;
      tono.value = String(c.h);
      alfa.value = String(a * 100);
      alfa.style.setProperty("--v", `${a * 100}%`);
    };
    const va = () => {
      o.poner(escrito(deHsv(c, a)));
      ver();
    };
    const tomar = (v: string) => {
      m.empezar();
      const n = color(v);
      a = n.a;
      c = aHsv(n);
      va();
    };
    plano.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      const r = plano.getBoundingClientRect();
      const ir = (x: number, y: number) => {
        c = { ...c, s: Math.min(1, Math.max(0, (x - r.left) / r.width)), v: 1 - Math.min(1, Math.max(0, (y - r.top) / r.height)) };
        va();
      };
      m.empezar();
      m.moviendo(true);
      ir(e.clientX, e.clientY);
      const fin = () => m.moviendo(false);
      arrastrar(e, { mover: (_x, _y, ev) => ir(ev.clientX, ev.clientY), soltar: fin, toque: fin });
    });
    for (const [r, f] of [[tono, () => (c = { ...c, h: Number(tono.value) })], [alfa, () => (a = Number(alfa.value) / 100)]] as const) {
      r.addEventListener("pointerdown", () => (m.empezar(), m.moviendo(true)));
      r.addEventListener("change", () => m.moviendo(false));
      r.addEventListener("input", () => (f(), va()));
    }
    const Gotero = (window as unknown as { EyeDropper?: new () => { open(): Promise<{ sRGBHex: string }> } }).EyeDropper;
    const propios = o.tokens?.() ?? [];
    const caja = h("div", { clase: "color", role: "dialog", "aria-label": o.titulo },
      plano,
      h("div", { clase: "rieles" },
        h("div", {}, tono, alfa),
        Gotero && h("button", { type: "button", clase: "icono", title: t("Tomar un color de la pantalla", "Pick a color from the screen"), "aria-label": t("Tomar un color de la pantalla", "Pick a color from the screen"), html: icono("gotero"), click: () =>
          new Gotero().open().then((x) => tomar(x.sRGBHex), () => {}) })),
      propios.length > 0 && h("span", { clase: "chico" }, t("Del proyecto", "From the project")),
      propios.length > 0 && h("div", { clase: "paleta" }, ...propios.map((p) =>
        h("button", { type: "button", title: p.nombre, "aria-label": p.nombre, style: `background:${p.valor}`, click: () => tomar(p.valor) }))),
      h("span", { clase: "chico" }, t("En tu página", "On your page")),
      h("div", { clase: "paleta" }, ...paleta().map((p) =>
        h("button", { type: "button", title: p, "aria-label": p, style: `background:${p}`, click: () => tomar(p) }))));
    m.raiz.append(caja);
    const b = boton.getBoundingClientRect();
    const p = m.raiz.getBoundingClientRect();
    const alto = caja.offsetHeight;
    caja.style.top = `${Math.max(12 - p.top, Math.min(b.top - p.top - 12, innerHeight - p.top - alto - 76))}px`;
    caja.classList.toggle("derecha", p.left < 240);
    alCuadro(() => caja.classList.add("va"));
    boton.ariaExpanded = "true";
    ver();
    const afuera = (e: Event) => {
      if (!e.composedPath().includes(caja) && !e.composedPath().includes(boton)) abierto?.();
    };
    addEventListener("pointerdown", afuera, true);
    abierto = () => {
      abierto = null;
      boton.ariaExpanded = "false";
      removeEventListener("pointerdown", afuera, true);
      caja.classList.remove("va");
      setTimeout(() => caja.remove(), 250);
    };
  });
  return h("div", { clase: "campo muestra" }, boton, input);
}
