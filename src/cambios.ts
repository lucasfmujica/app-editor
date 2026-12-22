import type { Origen, Proyecto, Tema, Valor } from "./contratos";
import { firma, origen } from "./origen";
import { componentes, detalle, iguales, nombre, selector } from "./pagina";
import { candidatos, cortes, tema } from "./tokens";

// Lo que la persona fue probando. La página no se toca: todo vive en una hoja
// de estilos aparte que se prende y se apaga, y en la lista que sale para el
// agente. Ningún archivo del proyecto cambia hasta que el agente lo escribe.

// `junto`: los otros elementos a los que también vale la nota, si se eligieron varios.
export type Nota = { texto: string; x: number; y: number; junto?: string[] };
export type Cambio = {
  id: number;
  ruta: string;
  selector: string;
  nombre: string;
  detalle: string;
  etiqueta: string;
  componentes: string[];
  ancho: number;
  todos: boolean;
  // La persona eligió el alcance a mano: no se vuelve a adivinar.
  alcance?: boolean;
  iguales: number;
  css: Record<string, Valor>;
  // Dónde está en el código (solo en desarrollo, con React). Llega un momento después de elegirlo.
  origen?: Origen;
  // Propiedades que ya venían puestas a mano en el elemento: suele ser una animación (GSAP).
  animadas?: string[];
  // Un botón, enlace o campo que quedó más chico que 44 px de lado.
  toque?: { ancho: number; alto: number };
  texto?: { antes: string; despues: string };
  orden?: { quienes: string[]; nuevo: number[] };
  // Pasó a otro contenedor: dónde, en qué lugar entre sus hijos y cómo se le cuenta al agente.
  mudado?: { a: string; lugar: number; dice: string };
  // Contra qué quedó alineado al moverlo a mano. Vale mientras `translate` siga siendo `a`.
  movido?: { a: string; lineas: string[] };
  notas: Nota[];
};

// Todo lo que se probó en una propiedad: lo último y lo de otro tema u otro ancho.
export const variantes = (v: Valor): Valor[] => [v, ...(v.otros ?? [])];

// Lo que se probó, sin lo que se averigua después (archivo, tokens): para saber si cambió algo desde que se guardó.
export const huella = (c: Cambio) =>
  JSON.stringify([c.ruta, c.selector, c.todos, Object.entries(c.css).map(([p, v]) => [p, ...variantes(v).map((x) => [x.despues, x.tema, x.ancho])]), c.texto?.despues, c.orden?.nuevo, c.mudado?.a, c.mudado?.lugar, c.notas.map((n) => n.texto)]);

const DE_COLOR = /(^|-)color$|^(fill|stroke)$/;
// Lo que suele escribir una animación en el style del elemento.
const DE_ANIMAR: Record<string, string[]> = { translate: ["transform", "translate"], opacity: ["opacity"], display: ["visibility"], width: ["width"], height: ["height"] };

// Los puertos se repiten entre proyectos y worktrees: lo guardado en el navegador lleva la marca
// de la carpeta donde se corrió el editor (la pone lib/editor.js), así no se mezclan.
export const clave = (globalThis as unknown as { __retoqueClave?: string }).__retoqueClave ?? "";
const GUARDADO = `retoque:${clave}`;
const tramo = (ancho: number) => cortes().filter((x) => x <= ancho).length;
const marcaDe = (id: number) => `data-ed-${id}`;

export const vacio = (c: Cambio) => !Object.keys(c.css).length && !c.texto && !c.orden && !c.mudado && !c.notas.length;

export class Cambios {
  lista: Cambio[] = [];
  antes = false;
  private atras: string[] = [];
  private adelante: string[] = [];
  private hoja = document.createElement("style");
  private elementos = new Map<number, Element>();
  private destinos = new Map<number, Element>();
  private clones = new Map<number, Element>();
  private idos = new Set<Element>();
  private lista_ = false;
  private originales = new WeakMap<Element, { nodos: ChildNode[]; textos: string[] }>();
  private avisar: () => void;
  private proyecto: Promise<Proyecto | null>;
  private temaAhora: Tema | null = null;

  constructor(avisar: () => void, proyecto: Promise<Proyecto | null>) {
    this.avisar = avisar;
    this.proyecto = proyecto;
    this.hoja.dataset.editor = "";
    document.head.append(this.hoja);
    try {
      this.lista = JSON.parse(localStorage.getItem(GUARDADO) ?? "[]");
    } catch {}
    // Lo guardado se pinta cuando la página terminó de cargar y React ya la
    // tomó: antes, los atributos del editor le harían ver un HTML distinto.
    const empezar = () => setTimeout(() => {
      this.lista_ = true;
      this.pintar();
    }, 400);
    if (document.readyState === "complete") empezar();
    else addEventListener("load", empezar, { once: true });
  }

  aca = () => this.lista.filter((c) => c.ruta === location.pathname);
  cuantos = () => this.lista.filter((c) => !vacio(c)).length;

  // Al editar mientras se ve cómo era, se vuelve a la prueba: si no, se cambia a ciegas.
  alEditar = () => {};

  // Antes de tocar algo: lo que Cmd+Z va a devolver.
  marcar() {
    this.alEditar();
    this.mirarTema();
    const foto = JSON.stringify(this.lista);
    if (this.atras.at(-1) !== foto) this.atras.push(foto);
    if (this.atras.length > 100) this.atras.shift();
    this.adelante = [];
  }

  // Un color vale en el tema en que se probó; una medida, en su tramo de ancho.
  private aqui = (p: string, v: Valor) => (DE_COLOR.test(p) ? !v.tema || v.tema === this.temaAhora : tramo(v.ancho ?? innerWidth) === tramo(innerWidth));

  // La que se ve ahora. Un color del otro tema no se pinta; una medida de otro ancho sí, hasta que se cambie en este.
  private vigente = (p: string, v: Valor): Valor | undefined => variantes(v).find((x) => this.aqui(p, x)) ?? (DE_COLOR.test(p) ? undefined : v);

  puesto(el: Element, p: string): boolean {
    const v = this.buscar(el)?.css[p];
    return !!v && !!this.vigente(p, v);
  }

  private dejar(c: Cambio, p: string, lista: Valor[]) {
    if (!lista.length) return void delete c.css[p];
    const [{ otros: _, ...v }, ...resto] = lista;
    c.css[p] = { ...v, ...(resto.length && { otros: resto.map(({ otros: _, ...x }) => x) }) };
  }

  // Cambió el tema o el ancho de la ventana: puede tocar otra variante. True si hay que volver a pintar.
  private mirarTema(): boolean {
    const antes = `${this.temaAhora} ${this.tramoAhora}`;
    this.temaAhora = this.sinPrueba(tema);
    this.tramoAhora = tramo(innerWidth);
    return antes !== `${this.temaAhora} ${this.tramoAhora}`;
  }
  private tramoAhora = 0;
  ambiente() {
    if (this.lista.length && this.mirarTema()) this.pintar();
  }

  // La página como es, sin lo que se está probando. No llega a dibujarse, y sin
  // transiciones: si no, ir y volver las dispararía.
  private sinPrueba<T>(leer: () => T): T {
    if (this.hoja.disabled || !this.hoja.textContent) return leer();
    const quieta = document.createElement("style");
    quieta.textContent = "*,*::before,*::after{transition:none!important}";
    document.head.append(quieta);
    this.hoja.disabled = true;
    try {
      return leer();
    } finally {
      this.hoja.disabled = false;
      void document.documentElement.offsetWidth;
      quieta.remove();
    }
  }

  // Si los iguales salen de la misma línea de código, cambiar uno en el código los cambia a todos.
  private mismos(el: Element): boolean {
    const f = firma(el);
    const grupo = f ? iguales(el) : [];
    return grupo.length > 1 && grupo.every((x) => firma(x) === f);
  }

  alcance(visto: Element): boolean {
    const c = this.buscar(visto);
    return c && (c.alcance || Object.keys(c.css).length) ? c.todos : this.mismos(this.espejo(visto));
  }

  // Lo que el agente necesita y no hace falta mientras se arrastra: archivo, tokens y área táctil.
  async completar(): Promise<void> {
    const raiz = (await this.proyecto)?.raiz ?? "";
    this.ambiente();
    await Promise.all(this.aca().filter((c) => !vacio(c)).map(async (c) => {
      const el = this.original(c);
      if (!el) return;
      const visto = this.reflejo(el);
      // Un token puede valer otra cosa en el otro tema o ancho: cada valor se busca solo en el suyo.
      for (const [p, v] of Object.entries(c.css))
        for (const x of variantes(v).filter((x) => this.aqui(p, x))) {
          const tokens = candidatos(el, p, x.despues);
          if (tokens.length) x.tokens = tokens;
          else delete x.tokens;
        }
      delete c.toque;
      if (Object.keys(c.css).length && el.matches("button, a, input, select, textarea, summary, [role=button]") && getComputedStyle(visto).display !== "inline") {
        const era = this.sinPrueba(() => el.getBoundingClientRect());
        const es = visto.getBoundingClientRect();
        if ((es.width < 44 && es.width < era.width - 0.5 && es.width > 0) || (es.height < 44 && es.height < era.height - 0.5 && es.height > 0)) c.toque = { ancho: Math.round(es.width), alto: Math.round(es.height) };
      }
      const o = await origen(el, raiz);
      if (o.definido || o.usado) c.origen = o;
    }));
  }

  hayAtras = () => this.atras.length > 0;
  hayAdelante = () => this.adelante.length > 0;

  ir(adelante: boolean) {
    const desde = adelante ? this.adelante : this.atras;
    const hacia = adelante ? this.atras : this.adelante;
    const ahora = JSON.stringify(this.lista);
    let foto = desde.pop();
    if (foto === ahora) foto = desde.pop();
    if (!foto) return;
    hacia.push(ahora);
    this.lista = JSON.parse(foto);
    this.pintar();
  }

  // El de la página. Si pasó a otro contenedor, está escondido y lo que se ve es su copia.
  private original(c: Cambio): Element | null {
    const ya = this.elementos.get(c.id);
    if (ya?.isConnected) return ya;
    // Las copias corren la cuenta de los selectores: se buscan sin ellas.
    for (const k of this.clones.values()) k.remove();
    this.clones.clear();
    let el: Element | null = null;
    try {
      el = document.querySelector(c.selector);
    } catch {}
    if (el) this.elementos.set(c.id, el);
    return el;
  }

  private camino(desde: Element, hasta: Element, en: Element): Element | null {
    const pasos: number[] = [];
    for (let n = hasta; n !== desde; n = n.parentElement!) pasos.unshift([...n.parentElement!.children].indexOf(n));
    let x: Element | undefined = en;
    for (const i of pasos) x = x?.children[i];
    return x ?? null;
  }

  // De algo adentro de una copia, su par en la página.
  espejo(el: Element): Element {
    const k = el.closest("[data-ed-clon]");
    const o = k && this.elementos.get(Number(k.getAttribute("data-ed-clon")));
    return (k && o && this.camino(k, el, o)) || el;
  }

  // De algo de la página, lo que se ve: su par en la copia, si hay.
  private reflejo(o: Element): Element {
    for (const [id, k] of this.clones) {
      const raiz = this.elementos.get(id);
      if (raiz?.contains(o) && k.isConnected) return this.camino(raiz, o, k) ?? o;
    }
    return o;
  }

  elemento(c: Cambio): Element | null {
    const o = this.original(c);
    return o && this.reflejo(o);
  }

  buscar = (visto: Element) => {
    const el = this.espejo(visto);
    return this.aca().find((c) => this.original(c) === el);
  };

  // A otro contenedor, antes de `ref` o al final. Si vuelve a su casa, se olvida.
  mudar(visto: Element, cont: Element, ref: Element | null, dice: string): Element {
    const c = this.de(visto);
    const o = this.original(c)!;
    if (cont === o.parentElement) {
      delete c.mudado;
      this.destinos.delete(c.id);
    } else {
      const hijos = [...cont.children].filter((x) => !x.hasAttribute("data-ed-clon"));
      c.mudado = { a: selector(cont), lugar: ref && hijos.includes(ref) ? hijos.indexOf(ref) : hijos.length, dice };
      this.destinos.set(c.id, cont);
    }
    this.pintar();
    return this.elemento(c) ?? o;
  }

  de(visto: Element): Cambio {
    const ya = this.buscar(visto);
    if (ya) return ya;
    const el = this.espejo(visto);
    const clases = el.getAttribute("class");
    const c: Cambio = {
      id: Math.max(0, ...this.lista.map((x) => x.id)) + 1,
      ruta: location.pathname,
      selector: selector(el),
      nombre: nombre(el),
      detalle: detalle(el),
      etiqueta: `<${el.tagName.toLowerCase()}${clases ? ` class="${clases}"` : ""}>`,
      componentes: componentes(el),
      ancho: innerWidth,
      todos: false,
      iguales: iguales(el).length,
      css: {},
      notas: [],
    };
    this.elementos.set(c.id, el);
    this.lista.push(c);
    return c;
  }

  // `solo`: se eligieron varios a mano, así que cada uno va por su cuenta.
  poner(el: Element, props: Record<string, string>, solo = false) {
    const c = this.de(el);
    const e = getComputedStyle(el);
    const o = this.original(c) as HTMLElement | null;
    // Sacar o correr uno es sobre ese; lo demás, sobre todos los que escribe la misma línea.
    if (!c.alcance && !Object.keys(c.css).length) c.todos = !solo && !props.translate && props.display !== "none" && this.mismos(this.espejo(el));
    this.temaAhora ??= this.sinPrueba(tema);
    for (const [p, v] of Object.entries(props)) {
      const ya = c.css[p] ? variantes(c.css[p]) : [];
      const esta = ya.find((x) => this.aqui(p, x));
      const antes = esta ? esta.antes : ya.length && o ? this.sinPrueba(() => getComputedStyle(o).getPropertyValue(p)) : e.getPropertyValue(p);
      const resto = ya.filter((x) => x !== esta);
      this.dejar(c, p, v === antes ? resto : [{ antes, despues: v, ancho: innerWidth, ...(DE_COLOR.test(p) && { tema: this.temaAhora }) }, ...resto]);
      if (o && DE_ANIMAR[p]?.some((x) => o.style.getPropertyValue(x))) c.animadas = [...new Set([...(c.animadas ?? []), p])];
    }
    c.ancho = innerWidth;
    this.pintar();
  }

  sacar(el: Element, props: string[]) {
    const c = this.buscar(el);
    if (!c) return;
    for (const p of props) {
      const v = c.css[p];
      const esta = v && this.vigente(p, v);
      if (esta) this.dejar(c, p, variantes(v).filter((x) => x !== esta));
    }
    this.pintar();
  }

  quitar(c: Cambio) {
    this.lista = this.lista.filter((x) => x !== c);
    this.pintar();
  }

  vaciar() {
    this.lista = [];
    this.pintar();
  }

  guardarOriginal(el: Element) {
    if (this.originales.has(el)) return;
    const nodos = [...el.childNodes];
    this.originales.set(el, { nodos, textos: nodos.map((n) => n.nodeValue ?? "") });
  }

  private ponerTexto(el: Element, texto: string | null) {
    const o = this.originales.get(el);
    if (!o) return;
    const enteros = o.nodos.length === el.childNodes.length && o.nodos.every((n, i) => n === el.childNodes[i]);
    if (!enteros) el.replaceChildren(...o.nodos);
    const principal = o.nodos.findIndex((n, i) => n.nodeType === 3 && o.textos[i].trim());
    o.nodos.forEach((n, i) => {
      if (n.nodeType !== 3) return;
      const v = texto === null ? o.textos[i] : i === principal ? texto : "";
      if (n.nodeValue !== v) n.nodeValue = v;
    });
  }

  volverTexto = (el: Element) => this.ponerTexto(el, null);

  private textos = new Set<Element>();

  // Lo que cambió de contenedor: una copia en el lugar nuevo y el original
  // escondido. La copia es un nodo aparte, así React no pierde los suyos.
  private mudanzas(aca: Cambio[]) {
    const idos = new Set<Element>();
    for (const c of aca) {
      const o = this.original(c);
      let cont = c.mudado && o ? this.destinos.get(c.id) : undefined;
      if (c.mudado && o && !cont?.isConnected) {
        cont = undefined;
        try {
          cont = document.querySelector(c.mudado.a) ?? undefined;
        } catch {}
        if (cont) this.destinos.set(c.id, cont);
      }
      let k = this.clones.get(c.id);
      if (!o || !c.mudado || !cont) {
        k?.remove();
        this.clones.delete(c.id);
        continue;
      }
      if (!k?.isConnected) {
        for (const t of this.textos) this.ponerTexto(t, null);
        k = o.cloneNode(true) as Element;
        k.setAttribute("data-ed-clon", String(c.id));
        k.removeAttribute("data-ed-ido");
        this.clones.set(c.id, k);
      }
      const ref = [...cont.children].filter((x) => !x.hasAttribute("data-ed-clon"))[c.mudado.lugar] ?? null;
      if (k.parentElement !== cont || k.nextElementSibling !== ref) cont.insertBefore(k, ref);
      (k as HTMLElement).style.setProperty("display", this.antes ? "none" : (o as HTMLElement).style.display, this.antes ? "important" : "");
      idos.add(o);
    }
    for (const [id, k] of this.clones)
      if (!aca.some((c) => c.id === id && c.mudado)) {
        k.remove();
        this.clones.delete(id);
      }
    for (const o of this.idos) if (!idos.has(o)) o.removeAttribute("data-ed-ido");
    for (const o of idos) o.hasAttribute("data-ed-ido") || o.setAttribute("data-ed-ido", "");
    this.idos = idos;
    return idos.size ? "[data-ed-ido]:not([data-ed-clon]){display:none!important}\n" : "";
  }

  // Los atributos que usa la hoja y los textos. Se vuelve a llamar sola si
  // React rehace un pedazo de la página.
  pintar() {
    if (!this.lista_) return this.avisar();
    if (!this.temaAhora) this.mirarTema();
    const aca = this.aca();
    let reglas = this.mudanzas(aca);
    const conTexto = new Set<Element>();
    for (const c of aca) {
      const el = this.original(c);
      if (!el) continue;
      const m = marcaDe(c.id);
      const grupo = c.todos ? iguales(el) : [el];
      const todos = new Set([...grupo, ...grupo.map((x) => this.reflejo(x))]);
      document.querySelectorAll(`[${m}]`).forEach((x) => !todos.has(x) && x.removeAttribute(m));
      todos.forEach((x) => x.hasAttribute(m) || x.setAttribute(m, ""));
      const cuerpo = Object.entries(c.css).map(([p, v]) => [p, this.vigente(p, v)] as const).filter(([, v]) => v).map(([p, v]) => `${p}:${v!.despues}!important`).join(";");
      if (cuerpo) reglas += `[${m}]{${cuerpo}}\n`;
      c.orden?.nuevo.forEach((viejo, lugar) => {
        reglas += `[${m}]>:nth-child(${viejo + 1}){order:${lugar}!important}\n`;
      });
      if (c.texto)
        for (const t of new Set([el, this.reflejo(el)])) {
          this.guardarOriginal(t);
          conTexto.add(t);
          this.ponerTexto(t, this.antes ? null : c.texto.despues);
        }
    }
    for (const el of this.textos) if (!conTexto.has(el)) this.ponerTexto(el, null);
    this.textos = conTexto;
    if (this.hoja.textContent !== reglas) this.hoja.textContent = reglas;
    this.hoja.disabled = this.antes;
    this.anotar();
    // Un rato después del último cambio, no en cada paso de un arrastre.
    clearTimeout(this.luego);
    if (this.lista.length) this.luego = window.setTimeout(() => this.completar().then(() => this.anotar(), () => {}), 400);
    this.avisar();
  }

  private luego = 0;
  private anotar() {
    const lista = this.lista.filter((c) => !vacio(c));
    try {
      lista.length ? localStorage.setItem(GUARDADO, JSON.stringify(lista)) : localStorage.removeItem(GUARDADO);
    } catch {}
  }

  revisar() {
    if (this.aca().some((c) => !vacio(c) && (!this.elementos.get(c.id)?.isConnected || !this.elementos.get(c.id)?.hasAttribute(marcaDe(c.id)))))
      this.pintar();
  }

  irse() {
    this.lista = [];
    const guardado = localStorage.getItem(GUARDADO);
    this.pintar();
    clearTimeout(this.luego);
    if (guardado) localStorage.setItem(GUARDADO, guardado);
    this.hoja.remove();
  }
}
