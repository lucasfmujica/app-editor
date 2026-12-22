// Lo que el pedido cuenta del proyecto: nombre, stack, reglas y textos. Solo lee.
import { access, readdir, readFile, realpath, stat } from "node:fs/promises";
import path from "node:path";
import { ruta } from "./buzon.mjs";

/** @type {[etiqueta: string, paquetes: string[], version: "" | " " | " v"][]} */
const STACK = [
  ["Next", ["next"], " "],
  ["Vite", ["vite"], " "],
  ["Astro", ["astro"], " "],
  ["React", ["react"], " "],
  ["Tailwind", ["tailwindcss"], " v"],
  ["next-intl", ["next-intl"], ""],
  ["i18next", ["i18next", "react-i18next"], ""],
  ["GSAP", ["gsap"], ""],
  ["Lenis", ["lenis", "@studio-freight/lenis"], ""],
];
const REGLAS = ["CLAUDE.md", ".claude/CLAUDE.md", "AGENTS.md"];
const TEXTOS = ["messages", "locales", "src/messages", "src/locales", "public/locales", "src/i18n"];
const MAXIMO_TEXTOS = 12;
const IDIOMA = /^[a-z]{2,3}([-_][a-z0-9]{2,8})*$/i;

/** @param {string} r */
const existe = (r) => access(r).then(() => true, () => false);
/** @param {string} r */
const esArchivo = (r) => stat(r).then((s) => s.isFile(), () => false);
/** @param {string} r */
const listar = (r) => readdir(r, { withFileTypes: true }).catch(() => []);

/** @param {string} r @returns {Promise<Record<string, any>>} */
async function json(r) {
  try {
    const v = JSON.parse((await readFile(r, "utf8")).replace(/^\uFEFF/, ""));
    return v && typeof v === "object" ? v : {};
  } catch {
    return {};
  }
}

// La raíz y las carpetas de arriba hasta la del repo, para monorepos. Sin repo, solo la raíz.
/** @param {string} raiz */
async function haciaElRepo(raiz) {
  const carpetas = [];
  for (let c = raiz; ; c = path.dirname(c)) {
    carpetas.push(c);
    if (await existe(path.join(c, ".git"))) return carpetas;
    if (c === path.dirname(c)) return [raiz];
  }
}

// La versión mayor instalada (en un monorepo suele estar arriba) o, si no, la del rango.
/** @param {string[]} carpetas @param {string} paquete @param {unknown} rango */
async function mayor(carpetas, paquete, rango) {
  for (const c of carpetas) {
    const { version } = await json(path.join(c, "node_modules", paquete, "package.json"));
    const m = /^\d+/.exec(String(version ?? ""));
    if (m) return m[0];
  }
  return /^(?:workspace:|npm:.+@)?[\^~<>=v\s]*(\d+)/.exec(String(rango))?.[1] ?? "";
}

/** @param {string} raiz @param {string[]} carpetas @param {Record<string, any>} pkg */
async function stack(raiz, carpetas, pkg) {
  /** @type {Record<string, unknown>} */
  const deps = { ...pkg.devDependencies, ...pkg.dependencies };
  const salida = [];
  for (const [etiqueta, paquetes, separador] of STACK) {
    const paquete = paquetes.find((p) => Object.hasOwn(deps, p));
    if (!paquete) continue;
    // Con Next, Vite suele estar por Vitest: cuenta solo si tiene su configuración.
    if (paquete === "vite" && Object.hasOwn(deps, "next")
      && !(await listar(raiz)).some((f) => /^vite\.config\.[cm]?[jt]s$/.test(f.name))) continue;
    const version = separador && (await mayor(carpetas, paquete, deps[paquete]));
    salida.push(version ? etiqueta + separador + version : etiqueta);
  }
  return salida;
}

/** @param {string} raiz @param {string[]} carpetas */
async function reglas(raiz, carpetas) {
  const salida = [];
  for (const c of carpetas) for (const r of REGLAS) {
    if (await esArchivo(path.join(c, r))) salida.push(path.relative(raiz, path.join(c, r)).split(path.sep).join("/"));
  }
  return salida;
}

/** @param {string} raiz */
async function textos(raiz) {
  /** @type {string[]} */
  const salida = [];
  /** @param {string} carpeta @param {boolean} entrar */
  const juntar = async (carpeta, entrar) => {
    for (const f of await listar(path.join(raiz, carpeta))) {
      if (f.isFile() && f.name.endsWith(".json")) salida.push(`${carpeta}/${f.name}`);
      else if (entrar && f.isDirectory() && IDIOMA.test(f.name)) await juntar(`${carpeta}/${f.name}`, false);
    }
  };
  for (const t of TEXTOS) await juntar(t, true);
  return salida.sort().slice(0, MAXIMO_TEXTOS);
}

/** @param {string} carpeta @returns {Promise<import("../src/contratos").Proyecto>} */
export async function proyecto(carpeta) {
  const raiz = await realpath(carpeta).catch(() => path.resolve(carpeta));
  const pkg = await json(path.join(raiz, "package.json"));
  const carpetas = await haciaElRepo(raiz);
  return {
    raiz,
    nombre: (typeof pkg.name === "string" && pkg.name.trim()) || path.basename(raiz) || "proyecto",
    stack: await stack(raiz, carpetas, pkg),
    reglas: await reglas(raiz, carpetas),
    textos: await textos(raiz),
    pedido: await ruta(raiz),
  };
}
