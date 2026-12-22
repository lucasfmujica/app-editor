// El buzón del pedido. JavaScript sin dependencias, con Node 20 o más.
import { mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";

// ————— Quién puede usarlo

// Solo la propia página en esta computadora: el host tiene que ser localhost y,
// para escribir, el Origin el mismo. Otra web abierta no deja pedidos.
/** @param {{ metodo: string, host: string | null | undefined, origen: string | null | undefined }} pedido */
export function permitido({ metodo, host, origen }) {
  if (!/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host ?? "")) return false;
  return metodo === "GET" || metodo === "HEAD" || origen === `http://${host}`;
}

// ————— El buzón: "Enviar a tu agente" deja el pedido en .retoque/pedido.md
// y el agente lo borra cuando lo aplicó.

export const PEDIDO = ".retoque/pedido.md";
export const MAXIMO = 200_000;
/** @param {string} raiz */
const archivo = (raiz) => path.join(raiz, ...PEDIDO.split("/"));

/** @param {string} raiz */
export const pendiente = (raiz) => stat(archivo(raiz)).then(() => true, () => false);

/** @param {string} raiz @returns {Promise<string | null>} */
export const leer = (raiz) => readFile(archivo(raiz), "utf8").catch(() => null);

/** @param {string} raiz @param {string} texto @returns {Promise<boolean>} */
export async function dejar(raiz, texto) {
  if (!texto || texto.length > MAXIMO) return false;
  await mkdir(path.dirname(archivo(raiz)), { recursive: true });
  await writeFile(archivo(raiz), texto);
  return true;
}

/** @param {string} raiz */
export const borrar = (raiz) => rm(archivo(raiz), { force: true });
