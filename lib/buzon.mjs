// El buzón del pedido. JavaScript sin dependencias, con Node 20 o más.
import { createHash, randomBytes } from "node:crypto";
import { lstat, mkdir, realpath, rename, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

// ————— Quién puede usarlo

// Solo la propia página en esta computadora: el host tiene que ser localhost y,
// para escribir, el Origin el mismo. Otra web abierta no deja pedidos ni lee nada:
// `sitio` es el Sec-Fetch-Site que pone el navegador, y otro puerto de localhost es "same-site".
/** @param {{ metodo: string, host: string | null | undefined, origen: string | null | undefined, sitio?: string | null | undefined }} pedido */
export function permitido({ metodo, host, origen, sitio }) {
  if (!/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host ?? "")) return false;
  if (sitio != null && sitio !== "same-origin" && sitio !== "none") return false;
  return metodo === "GET" || metodo === "HEAD" || origen === `http://${host}`;
}

// ————— Dónde queda: /tmp/retoque/<carpeta>-<hash>/pedido.md, nunca adentro del proyecto.
// "Guardar" lo deja ahí y el agente lo borra cuando lo aplicó. El hash sale de la ruta
// real, así dos worktrees con el mismo nombre no se pisan.

export const MAXIMO = 200_000;
const ARCHIVO = "pedido.md";
const yo = process.getuid?.();

/** @param {string} ruta */
const mirar = (ruta) => lstat(ruta).catch((e) => {
  if (e.code === "ENOENT") return null;
  throw e;
});

// Si /tmp/retoque es de otra persona (el /tmp es compartido), la propia es /tmp/retoque-<uid>.
async function base() {
  const b = path.resolve(process.env.RETOQUE_DIR || path.join(process.platform === "win32" ? tmpdir() : "/tmp", "retoque"));
  const s = await lstat(b).catch(() => null);
  return s && yo !== undefined && s.uid !== yo ? `${b}-${yo}` : b;
}

/** @param {string} real */
const huella = (real) => createHash("sha256").update(real).digest("hex").slice(0, 12);

/** Lo que distingue a esta carpeta de cualquier otra. @param {string} raiz */
export const clave = async (raiz) => huella(await realpath(raiz).catch(() => path.resolve(raiz)));

/** La ruta absoluta del pedido de ese proyecto. No crea nada. @param {string} raiz */
export async function ruta(raiz) {
  const real = await realpath(raiz).catch(() => path.resolve(raiz));
  const nombre = path.basename(real).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").slice(0, 40).replace(/^-|-$/g, "") || "proyecto";
  return path.join(await base(), `${nombre}-${huella(real)}`, ARCHIVO);
}

// Lo que ya existe tiene que ser propio y no un enlace: en un /tmp compartido, otra persona
// podría haberlo puesto para leer el pedido o para que se escriba en otro lado.
/** @param {string} donde @param {"carpeta" | "archivo"} tipo @returns {Promise<boolean>} existe */
async function revisar(donde, tipo) {
  const s = await mirar(donde);
  if (!s) return false;
  if (s.isSymbolicLink()) throw new Error(`${donde} es un enlace simbólico: por seguridad no lo uso. Borralo y probá de nuevo.`);
  if (tipo === "carpeta" ? !s.isDirectory() : !s.isFile()) throw new Error(`${donde} no es ${tipo === "carpeta" ? "una carpeta" : "un archivo"}: borralo y probá de nuevo.`);
  if (yo !== undefined && s.uid !== yo) throw new Error(`${donde} es de otro usuario: por seguridad no lo uso.`);
  if (yo !== undefined && tipo === "carpeta" && s.mode & 0o022) throw new Error(`Otros usuarios pueden escribir en ${donde}: por seguridad no lo uso. Probá con chmod 700.`);
  return true;
}

/** @param {string} archivo */
async function carpetaLista(archivo) {
  const carpeta = path.dirname(archivo);
  return (await revisar(path.dirname(carpeta), "carpeta")) && revisar(carpeta, "carpeta");
}

/** @param {string} carpeta */
async function crear(carpeta) {
  await mkdir(carpeta, { mode: 0o700 }).catch((e) => {
    if (e.code !== "EEXIST") throw e;
  });
  await revisar(carpeta, "carpeta");
}

// ————— El buzón

// Sin archivo pero con su carpeta, el agente lo aplicó. Sin la carpeta (se limpió /tmp, se
// reinició) o con algo raro en su lugar, se perdió: el navegador no descarta los cambios.
/** @param {string} raiz @returns {Promise<{ pendiente: boolean, perdido: boolean }>} */
export async function estado(raiz) {
  try {
    const archivo = await ruta(raiz);
    if (!(await carpetaLista(archivo))) return { pendiente: false, perdido: true };
    return { pendiente: await revisar(archivo, "archivo"), perdido: false };
  } catch {
    return { pendiente: false, perdido: true };
  }
}

// Devuelve la ruta, o null si el texto no sirve. Si el lugar no es seguro, tira el motivo.
/** @param {string} raiz @param {string} texto @returns {Promise<string | null>} */
export async function dejar(raiz, texto) {
  if (!texto || texto.length > MAXIMO) return null;
  const archivo = await ruta(raiz);
  const carpeta = path.dirname(archivo);
  await mkdir(path.dirname(path.dirname(carpeta)), { recursive: true });
  await crear(path.dirname(carpeta));
  await crear(carpeta);
  await revisar(archivo, "archivo");
  // Primero aparte y después el cambio de nombre: no sigue enlaces y nadie lee un pedido a medias.
  const aparte = path.join(carpeta, `.${randomBytes(8).toString("hex")}`);
  try {
    await writeFile(aparte, texto, { flag: "wx", mode: 0o600 });
    await rename(aparte, archivo);
  } catch (e) {
    await rm(aparte, { force: true });
    throw e;
  }
  return archivo;
}

// Saca el pedido y deja la carpeta.
/** @param {string} raiz */
export async function borrar(raiz) {
  const archivo = await ruta(raiz);
  if ((await carpetaLista(archivo)) && (await revisar(archivo, "archivo"))) await rm(archivo, { force: true });
}
