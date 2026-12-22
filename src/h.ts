// El cuadro de verdad: el editor sigue dibujando aunque la página esté en pausa.
// `__retoqueCuadro` lo pone el proxy antes que nada (lib/editor.js): el requestAnimationFrame de siempre y el interruptor de la página.
export const cuadros = (window as unknown as { __retoqueCuadro?: { pedir: typeof requestAnimationFrame; pausar: (si: boolean) => void } }).__retoqueCuadro;
const real = cuadros?.pedir ?? window.requestAnimationFrame.bind(window);
export const alCuadro = (f: FrameRequestCallback) => real(f);

type Hijo = Node | string | null | undefined | false;

// Un elemento en una línea. `html` es solo para los íconos propios.
export function h<K extends keyof HTMLElementTagNameMap>(
  etiqueta: K,
  props: { clase?: string; html?: string; [k: string]: unknown } = {},
  ...hijos: Hijo[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(etiqueta);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === false) continue;
    if (k === "clase") el.className = String(v);
    else if (k === "html") el.innerHTML = String(v);
    else if (typeof v === "function") el.addEventListener(k, v as EventListener);
    else el.setAttribute(k, v === true ? "" : String(v));
  }
  el.append(...hijos.filter((x): x is Node | string => !!x));
  return el;
}

// Arrastrar: avisa cuánto se movió desde que se apretó, recién después de 3 px.
export function arrastrar(
  e: PointerEvent,
  { empezar, mover, soltar, toque }: {
    empezar?: () => void;
    mover: (dx: number, dy: number, e: PointerEvent) => void;
    soltar?: (e: PointerEvent) => void;
    toque?: (e: PointerEvent) => void;
  },
) {
  let va = false;
  const alMover = (m: PointerEvent) => {
    const dx = m.clientX - e.clientX;
    const dy = m.clientY - e.clientY;
    if (!va && Math.hypot(dx, dy) < 3) return;
    if (!va) {
      va = true;
      empezar?.();
    }
    m.preventDefault();
    mover(dx, dy, m);
  };
  const fin = (m: PointerEvent) => {
    removeEventListener("pointermove", alMover, true);
    removeEventListener("pointerup", fin, true);
    removeEventListener("pointercancel", fin, true);
    if (va) soltar?.(m);
    else toque?.(m);
  };
  addEventListener("pointermove", alMover, true);
  addEventListener("pointerup", fin, true);
  addEventListener("pointercancel", fin, true);
}
