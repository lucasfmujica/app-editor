// Leer source maps: de una posición del archivo compilado a la del original.
// Recorre los mappings en cada búsqueda en vez de guardarlos abiertos: son
// pocas búsquedas, y en un mapa por secciones solo se abre la que toca.

type Seccion = { offset: { line: number; column: number }; map?: Mapa };
export type Mapa = {
  sources?: (string | null)[];
  sourceRoot?: string;
  mappings?: string;
  ignoreList?: number[];
  x_google_ignoreList?: number[];
  sections?: Seccion[];
};
/** Línea desde 1, columna desde 0. */
export type Posicion = { fuente: string; linea: number; columna: number; ignorada: boolean };

const LETRAS = new Uint8Array(128).fill(255);
[..."ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"].forEach((c, i) => (LETRAS[c.charCodeAt(0)] = i));

/** Dónde está en el original la posición `linea` (desde 1) y `columna` (desde 0). */
export function buscar(mapa: Mapa, linea: number, columna: number): Posicion | null {
  if (mapa.sections) {
    let s: Seccion | undefined;
    for (const x of mapa.sections) {
      if (x.offset.line > linea - 1 || (x.offset.line === linea - 1 && x.offset.column > columna)) break;
      s = x;
    }
    if (!s?.map) return null;
    return buscar(s.map, linea - s.offset.line, s.offset.line === linea - 1 ? columna - s.offset.column : columna);
  }
  const m = mapa.mappings ?? "";
  // Columna generada, fuente, línea, columna y nombre: cada uno suma sobre el anterior.
  const n = [0, 0, 0, 0, 0];
  let campo = 0;
  let valor = 0;
  let corrido = 0;
  let fila = 1;
  let mejor: { col: number; f: number; l: number; c: number } | null = null;
  for (let i = 0; i <= m.length; i++) {
    const c = i < m.length ? m.charCodeAt(i) : 59;
    if (c === 44 || c === 59) {
      if (campo && fila === linea && n[0] <= columna && (!mejor || n[0] >= mejor.col)) mejor = { col: n[0], f: campo >= 4 ? n[1] : -1, l: n[2], c: n[3] };
      campo = valor = corrido = 0;
      if (c === 59) {
        if (fila++ === linea) break;
        n[0] = 0;
      }
      continue;
    }
    const d = c < 128 ? LETRAS[c] : 255;
    if (d === 255) return null;
    valor += (d & 31) * 2 ** corrido;
    if (d & 32) corrido += 5;
    else {
      if (campo < 5) n[campo] += valor % 2 ? -Math.floor(valor / 2) : valor / 2;
      campo++;
      valor = corrido = 0;
    }
  }
  const fuente = mejor && mapa.sources?.[mejor.f];
  if (!mejor || !fuente) return null;
  const raiz = mapa.sourceRoot && !/^([a-z][\w+.-]*:|[\\/])/i.test(fuente) ? `${mapa.sourceRoot.replace(/\/$/, "")}/` : "";
  return { fuente: raiz + fuente, linea: mejor.l + 1, columna: mejor.c, ignorada: !!(mapa.ignoreList ?? mapa.x_google_ignoreList)?.includes(mejor.f) };
}

/** El último sourceMappingURL del archivo: el código puede traer otros adentro de un texto. */
export function urlDelMapa(texto: string): string | null {
  const i = texto.lastIndexOf("sourceMappingURL=");
  if (i < 3 || !/\/[/*][#@]\s*$/.test(texto.slice(Math.max(0, i - 8), i))) return null;
  return texto.slice(i + 17).match(/^[^\s'"*]+/)?.[0] ?? null;
}

/** El mapa que viene adentro del mismo archivo (`data:`), en UTF-8. */
export function mapaIncluido(url: string): Mapa | null {
  const m = url.match(/^data:[^,]*?(;base64)?,/);
  if (!m) return null;
  try {
    const datos = url.slice(m[0].length);
    return JSON.parse(m[1] ? new TextDecoder().decode(Uint8Array.from(atob(datos), (c) => c.charCodeAt(0))) : decodeURIComponent(datos)) as Mapa;
  } catch {
    return null;
  }
}
