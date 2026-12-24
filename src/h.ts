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

// Arrastrar: avisa cuánto se movió desde que se apretó, recién después de 3 px (8 con el dedo, que tiembla).
// Con `deCostado`, un dedo que arranca en vertical está scrolleando: no arrastra nada.
export function arrastrar(
  e: PointerEvent,
  { empezar, mover, soltar, toque, deCostado }: {
    empezar?: () => void;
    mover: (dx: number, dy: number, e: PointerEvent) => void;
    soltar?: (e: PointerEvent) => void;
    toque?: (e: PointerEvent) => void;
    deCostado?: boolean;
  },
) {
  let va = false;
  const dedo = e.pointerType === "touch";
  const soltarTodo = () => {
    removeEventListener("pointermove", alMover, true);
    removeEventListener("pointerup", fin, true);
    removeEventListener("pointercancel", fin, true);
  };
  const alMover = (m: PointerEvent) => {
    if (m.pointerId !== e.pointerId) return;
    const dx = m.clientX - e.clientX;
    const dy = m.clientY - e.clientY;
    if (!va && Math.hypot(dx, dy) < (dedo ? 8 : 3)) return;
    if (!va && dedo && deCostado && Math.abs(dy) > Math.abs(dx)) return soltarTodo();
    if (!va) {
      va = true;
      empezar?.();
    }
    m.preventDefault();
    mover(dx, dy, m);
  };
  const fin = (m: PointerEvent) => {
    if (m.pointerId !== e.pointerId) return;
    soltarTodo();
    if (va) soltar?.(m);
    else if (m.type !== "pointercancel") toque?.(m);
  };
  addEventListener("pointermove", alMover, true);
  addEventListener("pointerup", fin, true);
  addEventListener("pointercancel", fin, true);
}

// El dedo sobre la página: deslizar scrollea, un toque toca, y mantener apretado agarra para arrastrar.
// Hasta que agarra no pasa nada, así que un scroll nunca deja un cambio.
let agarrado = false;
export function conDedo(e: PointerEvent, { toque, agarrar }: { toque?: (e: PointerEvent) => void; agarrar: (e: PointerEvent) => void }) {
  // El segundo dedo es para hacer zoom.
  if (!e.isPrimary) return;
  agarrado = false;
  let ultimo = e;
  const listo = () => {
    clearTimeout(reloj);
    removeEventListener("pointermove", alMover, true);
    removeEventListener("pointerup", fin, true);
    removeEventListener("pointercancel", fin, true);
  };
  const alMover = (m: PointerEvent) => {
    if (m.pointerId !== e.pointerId) return;
    ultimo = m;
    if (Math.hypot(m.clientX - e.clientX, m.clientY - e.clientY) > 10) listo();
  };
  const fin = (m: PointerEvent) => {
    if (m.pointerId !== e.pointerId) return;
    listo();
    if (m.type === "pointerup") toque?.(m);
  };
  const reloj = setTimeout(() => {
    listo();
    agarrado = true;
    const suelta = (m: PointerEvent) => {
      if (m.pointerId !== e.pointerId) return;
      agarrado = false;
      removeEventListener("pointerup", suelta, true);
      removeEventListener("pointercancel", suelta, true);
    };
    addEventListener("pointerup", suelta, true);
    addEventListener("pointercancel", suelta, true);
    agarrar(ultimo);
  }, 350);
  addEventListener("pointermove", alMover, true);
  addEventListener("pointerup", fin, true);
  addEventListener("pointercancel", fin, true);
}

// Ya agarrado, el navegador no scrollea ni abre su menú. El touchmove tiene que estar puesto de antes y sin
// `passive`: Safari ignora el que se agrega con el dedo ya apoyado.
export function sinScrollAlAgarrar(el: HTMLElement) {
  let dedo = false;
  el.addEventListener("pointerdown", (e) => (dedo = e.pointerType === "touch"), true);
  el.addEventListener("touchmove", (e) => agarrado && e.cancelable && e.preventDefault(), { passive: false });
  el.addEventListener("contextmenu", (e) => dedo && e.preventDefault());
}
