// De qué archivo y línea sale un elemento. React en desarrollo guarda en cada
// fibra dónde se escribió su JSX: en el 18 el archivo (_debugSource), en el 19
// una pila de llamadas al código compilado, que hay que llevar al original con
// los source maps o preguntándole al servidor de Next.

import type { Lugar, Origen } from "./contratos";
import { buscar, mapaIncluido, urlDelMapa, type Mapa } from "./mapas";

type Fuente = { fileName: string; lineNumber: number; columnNumber?: number };
/** Una fibra, o la ficha de un componente de servidor (`owner`, `debugStack`). */
type Nodo = {
  tag?: number;
  key?: string | null;
  type?: unknown;
  elementType?: unknown;
  memoizedProps?: unknown;
  return?: Nodo | null;
  child?: Nodo | null;
  sibling?: Nodo | null;
  alternate?: Nodo | null;
  stateNode?: { current?: Nodo } | null;
  _debugSource?: Fuente | null;
  _debugStack?: Error | null;
  debugStack?: Error | null;
  _debugOwner?: Nodo | null;
  owner?: Nodo | null;
};
export type Cuadro = { url: string; nombre: string; linea: number; columna: number };
type Pila = { dev: boolean; cuadros: Cuadro[] };

const ESPERA = 4000;

// ---- La pila de llamadas

/** Una línea de `error.stack`, como la escriben Chrome, Safari y Firefox. */
export function cuadro(renglon: string): Cuadro | null {
  const m =
    renglon.match(/^\s*at (?:async )?(.+?) \((.+):(\d+):(\d+)\)$/) ??
    renglon.match(/^\s*at (?:async )?()(.+):(\d+):(\d+)$/) ??
    renglon.match(/^([^@:]*)@(.+):(\d+):(\d+)$/) ??
    renglon.match(/^()([a-z][\w+.-]*:.+):(\d+):(\d+)$/i);
  if (!m || /^(<anonymous>|\[native code\]|native|eval at )/.test(m[2]) || / > (eval|Function)$/.test(m[2])) return null;
  return { nombre: m[1], url: m[2], linea: +m[3], columna: +m[4] };
}

const decodificar = (s: string) =>
  s.replace(/(%[\da-f]{2})+/gi, (x) => {
    try {
      return decodeURIComponent(x);
    } catch {
      return x;
    }
  });

/** Lo que ya se sabe que no es del proyecto con solo ver la dirección. */
const ajeno = (url: string) =>
  /(^|[\\/])node_modules[\\/]|\/chunks\/(?:.*\/)?_?node_modules_|^node:|^\[(?!project\])|\/@(vite|id|react-refresh)\b/.test(url.includes("%") ? decodificar(url) : url);

/** Los lugares del proyecto en la pila, del JSX hacia afuera. `dev`: lo creó jsxDEV. */
export function leerPila(pila: string): Pila {
  const cuadros: Cuadro[] = [];
  let dev = false;
  let desde = 0;
  while (desde < pila.length && cuadros.length < 6) {
    const hasta = pila.indexOf("\n", desde);
    const renglon = pila.slice(desde, hasta < 0 ? pila.length : hasta);
    desde = hasta < 0 ? pila.length : hasta + 1;
    // Más abajo ya es React llamando al componente.
    if (/react[-_]stack[-_]bottom[-_]frame/.test(renglon)) break;
    if (/^(?:\s*at )?(?:[\w$]+\.)*(?:jsx|jsxs|jsxDEV|jsxsDEV|createElement|cloneElement|fakeJSXCallSite|jsxWithValidation\w*|react[-_]stack[-_]top[-_]frame)(?:\$\d+)?(?: \[as .+?\])?(?: \(|@)/.test(renglon)) {
      dev ||= renglon.includes("jsxDEV");
      continue;
    }
    const c = cuadro(renglon);
    if (c && !ajeno(c.url)) cuadros.push(c);
  }
  return { dev, cuadros };
}

const pilas = new WeakMap<Error, Pila>();
function pilaDe(e: Error | null | undefined): Pila | null {
  if (!e || typeof e !== "object") return null;
  let p = pilas.get(e);
  if (!p) pilas.set(e, (p = leerPila(String(e.stack ?? ""))));
  return p;
}

// ---- Las fibras

/** React guarda dos copias de cada fibra y el elemento puede apuntar a la vieja: la vigente cuelga de la raíz. */
export function vigente(f: Nodo): Nodo {
  if (!f.alternate) return f;
  const rama: Nodo[] = [];
  let n: Nodo | null | undefined = f;
  while (n) {
    rama.push(n);
    n = n.return;
  }
  const raiz = rama.pop();
  let padre = raiz?.stateNode?.current;
  if (!padre) return f;
  while (rama.length) {
    const x = rama.pop()!;
    if (!x.alternate) {
      padre = x;
      continue;
    }
    let h: Nodo | null | undefined = padre.child;
    while (h && h !== x && h !== x.alternate) h = h.sibling;
    padre = h ?? x;
  }
  return padre;
}

function fibra(el: Element): Nodo | null {
  const clave = Object.keys(el).find((k) => k.startsWith("__reactFiber$") || k.startsWith("__reactInternalInstance$"));
  return clave ? vigente((el as unknown as Record<string, Nodo>)[clave]) : null;
}

const dueno = (n: Nodo): Nodo | null => {
  const d = n._debugOwner ?? n.owner;
  return d ? vigente(d) : null;
};

type Pieza = { $$typeof?: symbol; type?: unknown; key?: string | null; props?: { children?: unknown }; _debugStack?: Error; _source?: Fuente | null; _payload?: unknown; status?: string; value?: unknown };

/** Las piezas de JSX que hay en unos `children`, también las que llegaron del servidor. */
function* piezas(x: unknown): Generator<Pieza> {
  if (!x || typeof x !== "object") return;
  if (Array.isArray(x)) {
    for (const y of x) yield* piezas(y);
    return;
  }
  const p = x as Pieza;
  if (p.props) {
    yield p;
    if (p.type === Symbol.for("react.fragment")) yield* piezas(p.props.children);
  } else if (p._payload) yield* piezas(p._payload);
  else if (p.status === "fulfilled") yield* piezas(p.value);
}

type Sitio = { fuente?: Fuente | null; pila: Pila | null; vieja: boolean };

/**
 * Dónde se escribió el JSX de ahora. React no siempre lo renueva cuando reusa una
 * fibra: después de editar el archivo queda el de la primera vez. El nuevo está en
 * los `children` del padre; la raíz de un componente no está en ninguno, y queda `vieja`.
 */
function sitio(n: Nodo): Sitio {
  const propio = (vieja: boolean): Sitio => ({ fuente: n._debugSource, pila: pilaDe(n._debugStack ?? n.debugStack), vieja });
  if (!n.alternate || !n.return) return propio(false);
  const padre = vigente(n.return);
  const props = padre.memoizedProps as { children?: unknown } | null;
  let parecida: Pieza | null | undefined;
  for (const p of piezas(padre.tag === 7 ? props : props?.children)) {
    if (p.props === n.memoizedProps) {
      parecida = p;
      break;
    }
    if ((p.type === n.type || p.type === n.elementType) && (p.key ?? null) === (n.key ?? null)) parecida = parecida === undefined ? p : null;
  }
  return parecida && (parecida._source || parecida._debugStack) ? { fuente: parecida._source, pila: pilaDe(parecida._debugStack), vieja: false } : propio(!parecida);
}

/** Identifica el JSX que escribió el elemento, sin esperar nada. Null si no es React en desarrollo. */
export function firma(el: Element): string | null {
  let otra: string | null = null;
  let n = fibra(el);
  for (let i = 0; n && i < 12; i++, n = dueno(n)) {
    const { fuente: s, pila: p } = sitio(n);
    if (s && !ajeno(s.fileName)) return `${s.fileName}:${s.lineNumber}:${s.columnNumber ?? 0}`;
    const c = p?.cuadros[0];
    if (!c) continue;
    const texto = `${c.url.replace(/^about:\/\/React\/[^/]*\/(.*?)(\?\w+)?$/, "$1")}:${c.linea}:${c.columna}`;
    // Las librerías vienen compiladas con jsx y no jsxDEV: el <a> de un Link se
    // reconoce por dónde se escribió el Link. Desde el servidor no se distingue.
    if (p.dev || c.url.startsWith("about:")) return texto;
    otra ??= texto;
  }
  return otra;
}

// ---- Las rutas

const DISCO = /^[a-z]:\//i;

/** La ruta como la escribe el proyecto: relativa a `raiz` si está adentro. Null si no es un archivo suyo. */
export function ruta(cruda: string, raiz = "", base = "/"): string | null {
  let r = cruda.replace(/^about:\/\/React\/[^/]*\//, "");
  if (/^[a-z]:\\|^\\\\/i.test(r)) r = r.replace(/\\/g, "/");
  else r = decodificar(r.replace(/\?[^/]*$/, ""));
  if (/^https?:/i.test(r)) {
    r = r.replace(/^https?:\/\/[^/]*/i, "");
    if (base !== "/" && r.startsWith(base)) r = `/${r.slice(base.length)}`;
    r = r.startsWith("/@fs/") ? r.slice(4) : r.slice(1);
  } else if (/^file:/i.test(r)) r = r.replace(/^file:(\/\/(localhost)?(?=\/))?/i, "");
  else if (/^webpack-internal:/.test(r)) r = r.replace(/^webpack-internal:\/{3}/, "");
  else if (/^webpack:/.test(r)) r = r.replace(/^webpack:\/\/[^/]*\//, "");
  r = r.replace(/^\([\w-]+\)\/(?=\.{0,2}\/)/, "").replace(/^turbopack:\/{2,3}/, "").replace(/^\[project\]\//, "");
  if (/^\/[a-z]:\//i.test(r)) r = r.slice(1);
  if (!r || /^(\[(next|turbopack|externals|root-of-the-server)\]|[a-z][\w+.-]+:|<|@|\/@|webpack\/)/i.test(r)) return null;

  const adentro = raiz.replace(/\\/g, "/").replace(/\/+$/, "");
  let entera = r.startsWith("/") || DISCO.test(r);
  const partes: string[] = [];
  for (const p of r.split("/")) {
    if (!p || p === ".") continue;
    if (p === ".." && !partes.length && !entera) {
      if (!adentro) return null;
      partes.push(...adentro.split("/").filter(Boolean));
      entera = true;
    }
    if (p === "..") partes.pop();
    else partes.push(p);
  }
  r = partes.join("/");
  if (entera) {
    if (!DISCO.test(`${r}/`)) r = `/${r}`;
    const igual = DISCO.test(r) ? (s: string) => s.toLowerCase() : (s: string) => s;
    if (adentro && igual(r).startsWith(`${igual(adentro)}/`)) r = r.slice(adentro.length + 1);
  }
  return !r || /(^|\/)(node_modules|\.next)\/|^next\/(dist|src)\//.test(r) ? null : r;
}

// ---- Del código compilado al original

const pedir = async (url: string, opciones: RequestInit = {}): Promise<Response | null> => {
  try {
    const r = await fetch(url, { ...opciones, signal: AbortSignal.timeout(ESPERA) });
    return r.ok ? r : null;
  } catch {
    return null;
  }
};

/** El comienzo de cada módulo adentro de un archivo de Turbopack: su nombre y su renglón (desde 1). */
export function modulos(texto: string): Map<string, { linea: number; codigo: string }> {
  const hallados = [...texto.matchAll(/"(\[[^"\n]+)"[,:]\s*\(+(?:function\s*\(\s*)?__turbopack/g)];
  const lista = new Map<string, { linea: number; codigo: string }>();
  let linea = 1;
  let visto = 0;
  hallados.forEach((m, i) => {
    const desde = m.index + m[0].length;
    for (let j = texto.indexOf("\n", visto); j >= 0 && j < desde; j = texto.indexOf("\n", j + 1)) linea++;
    visto = desde;
    lista.set(m[1], { linea, codigo: texto.slice(desde, hallados[i + 1]?.index).replace(/((?:line|column)Number: )\d+/g, "$1") });
  });
  return lista;
}

/** El renglón que tiene en `ahora` lo que en `antes` estaba en `linea`. Null si ese módulo cambió. */
export function correr(antes: string, ahora: string, linea: number): number | null {
  if (antes === ahora) return linea;
  let id = "";
  let viejo = { linea: 0, codigo: "" };
  for (const [k, m] of modulos(antes)) if (m.linea <= linea) [id, viejo] = [k, m];
  const nuevo = modulos(ahora).get(id);
  // El último módulo arrastra el cierre del archivo, que no cambia.
  return nuevo && nuevo.codigo.trimEnd() === viejo.codigo.trimEnd() ? nuevo.linea + linea - viejo.linea : null;
}

type Llamada = { que: string; archivo?: string; linea: number; columna: number };

/** Los JSX que hay en el código de un componente: en desarrollo cada uno termina con su línea original. */
export function llamadas(codigo: string): Llamada[] {
  const abiertas: string[] = [];
  const lista: Llamada[] = [];
  for (const m of codigo.matchAll(/jsxs?DEV[^(,]{0,12}\(\s*("[^"]*"|[^\s,/]+)|fileName:\s*(?:"([^"]*)"|[\w$]+),\s*lineNumber:\s*(\d+),\s*columnNumber:\s*(\d+)/g)) {
    if (m[1]) abiertas.push(m[1]);
    else if (abiertas.length) lista.push({ que: abiertas.pop()!, archivo: m[2], linea: +m[3], columna: +m[4] });
  }
  return lista;
}

const funcion = (t: unknown): ((...x: unknown[]) => unknown) | null => {
  const o = t as { render?: unknown; type?: unknown } | null;
  return typeof t === "function" ? (t as () => unknown) : o && typeof o === "object" ? funcion(o.render ?? o.type) : null;
};

/** Con la pila vieja, la línea sale del código que está corriendo: el JSX de esa etiqueta más cercano al que había. */
function porCodigo(n: Nodo, viejo: Lugar | undefined, raiz: string): Lugar | undefined {
  const codigo = funcion(dueno(n)?.type)?.toString();
  const nombre = typeof n.type === "string" ? "" : funcion(n.type)?.name;
  if (!codigo || nombre === undefined) return viejo;
  const cerca = (l: Llamada) => Math.abs(l.linea - (viejo?.linea ?? 0));
  const l = llamadas(codigo)
    .filter(({ que }) => (nombre ? que.replace(/"\]$/, "").split(/[."]/).pop() === nombre : que === `"${n.type}"`))
    .sort((a, b) => cerca(a) - cerca(b))[0];
  const archivo = viejo?.archivo ?? (l?.archivo && ruta(l.archivo, raiz));
  return l && archivo ? { archivo, linea: l.linea, columna: l.columna } : viejo;
}

type Archivo = { texto: string; js: boolean };
const cargados = new Map<string, Promise<Archivo | null>>();
const mapas = new Map<string, { texto: string; mapa: Promise<Mapa | null> }>();
const recientes = new Map<string, { hora: number; texto: Promise<string | null> }>();

/** El archivo tal como lo cargó la página: sale del caché del navegador aunque en el servidor ya haya otro. */
function cargado(url: string): Promise<Archivo | null> {
  let a = cargados.get(url);
  if (!a) {
    // Cada cambio en caliente trae una dirección nueva.
    if (cargados.size > 200) cargados.delete(cargados.keys().next().value!);
    a = pedir(url, { cache: "force-cache" }).then(async (r) => {
      if (!r) return null;
      const uso = performance.getEntriesByName(url).find((e) => (e as PerformanceResourceTiming).initiatorType !== "fetch") as PerformanceResourceTiming | undefined;
      const cambio = Date.parse(r.headers.get("last-modified") ?? "");
      if (uso && cambio > performance.timeOrigin + uso.responseEnd) return null;
      return { texto: await r.text(), js: /javascript/.test(r.headers.get("content-type") ?? "") };
    });
    cargados.set(url, a);
    // Lo que falló se puede volver a pedir.
    void a.then((x) => x ?? cargados.delete(url), () => cargados.delete(url));
  }
  return a;
}

/** Lo que el servidor da ahora. Primero se guarda lo cargado: este pedido lo pisa en el caché del navegador. */
function actual(url: string): Promise<string | null> {
  let a = recientes.get(url);
  // Un segundo alcanza para no repetirlo adentro de un mismo pedido.
  if (!a || Date.now() - a.hora > 1000) {
    const texto = cargado(url).catch(() => null).then(() => pedir(url, { cache: "no-cache" })).then((r) => r && r.text()).catch(() => null);
    recientes.set(url, (a = { hora: Date.now(), texto }));
  }
  return a.texto;
}

function mapaDe(url: string, texto: string): Promise<Mapa | null> {
  let m = mapas.get(url);
  if (m?.texto !== texto) {
    const u = urlDelMapa(texto);
    const mapa = !u ? null : u.startsWith("data:") ? mapaIncluido(u) : pedir(new URL(u, url).href, { cache: "no-cache" }).then((r) => r && (r.json() as Promise<Mapa>)).catch(() => null);
    if (mapas.size > 200) mapas.delete(mapas.keys().next().value!);
    mapas.set(url, (m = { texto, mapa: Promise.resolve(mapa) }));
    void m.mapa.then((x) => x || mapas.get(url) !== m || mapas.delete(url));
  }
  return m!.mapa;
}

const scripts = () => [...document.querySelectorAll<HTMLScriptElement>("script[src]")].map((s) => new URL(s.src, location.href));

// Cada forma de buscar da null si el código es de una librería, y nada si no lo pudo ubicar.

async function porMapa(c: Cuadro, raiz: string): Promise<Lugar | null | undefined> {
  const u = new URL(c.url);
  if (u.origin !== location.origin && (siguiente() !== null || !/^(localhost|127\.0\.0\.1|\[::1\])$/.test(u.hostname))) return;
  // Turbopack evalúa cada módulo que cambia con el nombre `archivo.js?id=módulo`,
  // y numera sus renglones desde el comienzo del módulo.
  const id = u.pathname.includes("/_next/") ? u.search.match(/[?&]id=([^&]+)/)?.[1] : undefined;
  const url = id ? u.origin + u.pathname : c.url;
  let texto: string | null;
  let linea: number | null = c.linea;
  if (id) {
    texto = await actual(url);
    const m = texto && modulos(texto).get(decodificar(decodificar(id.replace(/\+/g, " "))));
    linea = m ? m.linea + c.linea - 1 : null;
  } else {
    const a = await cargado(url);
    if (!a) return;
    texto = a.texto;
    const mapa = urlDelMapa(texto);
    if (mapa && !mapa.startsWith("data:")) {
      // El mapa es siempre el de ahora: hay que ubicar el mismo código en el archivo de ahora.
      const ahora = await actual(url);
      linea = ahora === null ? null : correr(texto, ahora, linea);
      texto = ahora;
    } else if (!mapa) {
      // Sin mapa, lo que corre es lo que está escrito.
      const archivo = a.js && siguiente() === null ? ruta(url, raiz, baseVite()) : null;
      return archivo ? { archivo, linea, columna: c.columna } : undefined;
    }
  }
  if (texto === null || linea === null) return;
  const mapa = await mapaDe(url, texto);
  const p = mapa && buscar(mapa, linea, c.columna - 1);
  if (!p) return;
  if (p.ignorada) return null;
  const suelta = !/^([a-z][\w+.-]*:|\/|\[)/i.test(p.fuente);
  const archivo = ruta(suelta ? url.replace(/\?.*$/, "").replace(/[^/]*$/, "") + p.fuente : p.fuente, raiz, baseVite());
  return archivo ? { archivo, linea: p.linea, columna: p.columna + 1 } : null;
}

const baseVite = () => scripts().find((u) => u.pathname.endsWith("/@vite/client"))?.pathname.slice(0, -12) ?? "/";

/** El basePath si la página es de Next; null si no lo es, y entonces no hay a quién preguntarle. */
function siguiente(): string | null {
  for (const u of scripts()) if (u.origin === location.origin && u.pathname.includes("/_next/")) return u.pathname.split("/_next/")[0];
  return "next" in window || document.getElementById("__NEXT_DATA__") ? "" : null;
}

async function porNext(c: Cuadro, raiz: string): Promise<Lugar | null | undefined> {
  const base = siguiente();
  if (base === null) return;
  const r = await pedir(`${base}/__nextjs_original-stack-frames`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      // Next 16 lee line1 y column1; los anteriores, lineNumber y column.
      frames: [{ file: c.url, methodName: c.nombre, arguments: [], line1: c.linea, column1: c.columna, lineNumber: c.linea, column: c.columna }],
      isServer: /^about:|\((rsc|ssr)\)\//.test(c.url),
      isEdgeServer: false,
      isAppDirectory: !document.getElementById("__NEXT_DATA__"),
    }),
  });
  type Respuesta = { value?: { originalStackFrame?: { file?: string | null; line1?: number; lineNumber?: number; column1?: number; column?: number; ignored?: boolean } | null } }[];
  const f = ((await r?.json()) as Respuesta | undefined)?.[0]?.value?.originalStackFrame;
  const linea = f?.line1 ?? f?.lineNumber;
  // Si no lo pudo ubicar devuelve el mismo lugar compilado que se le mandó.
  if (f?.ignored) return null;
  if (!f?.file || !linea || /^(https?|about|webpack-internal):|(^|\/)\.next\//.test(f.file)) return;
  const archivo = ruta(f.file, raiz);
  return archivo ? { archivo, linea, columna: f.column1 ?? f.column } : null;
}

/** Null si lo escribió una librería; "perdido" si es del proyecto pero no se pudo ubicar. */
async function lugar(n: Nodo, raiz: string): Promise<Lugar | null | "perdido"> {
  const { fuente, pila, vieja } = sitio(n);
  if (fuente) {
    const archivo = ruta(fuente.fileName, raiz);
    const l = { archivo: archivo ?? "", linea: fuente.lineNumber, columna: fuente.columnNumber };
    return archivo ? ((vieja && porCodigo(n, l, raiz)) || l) : null;
  }
  for (const c of pila?.cuadros ?? []) {
    let l: Lugar | null | undefined;
    try {
      l = /^https?:/.test(c.url) ? await porMapa(c, raiz) : undefined;
      if (l === undefined) l = await porNext(c, raiz);
    } catch {
      // Un cuadro que no se puede leer es uno que no se pudo ubicar.
    }
    if (l !== null) return (vieja ? porCodigo(n, l, raiz) : l) ?? "perdido";
  }
  return null;
}

/** El primer lugar del proyecto subiendo por los dueños: lo que escribió una librería se busca donde se la usó. */
async function subir(n: Nodo | null, raiz: string, vueltas: number): Promise<{ lugar?: Lugar; nodo: Nodo } | null> {
  for (let i = 0; n && i < vueltas; i++, n = dueno(n)) {
    const l = await lugar(n, raiz);
    // Si se perdió, seguir subiendo daría el lugar de otra cosa.
    if (l) return { lugar: l === "perdido" ? undefined : l, nodo: n };
  }
  return null;
}

/** Archivo y línea del elemento y del uso de su componente. Vacío si no se puede saber. */
export async function origen(el: Element, raiz = ""): Promise<Origen> {
  try {
    const d = await subir(fibra(el), raiz, 12);
    if (!d) return {};
    // Pocas vueltas: alcanza para un componente envuelto por una librería sin
    // llegar a decir que una página "se usa" donde está el router.
    const u = await subir(dueno(d.nodo), raiz, 4);
    const [definido, usado] = [d.lugar, u?.lugar];
    const igual = !usado || (usado.archivo === definido?.archivo && usado.linea === definido.linea);
    return { ...(definido && { definido }), ...(!igual && { usado }) };
  } catch {
    return {};
  }
}
