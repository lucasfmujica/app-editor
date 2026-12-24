import type { Proyecto } from "./contratos";
import { Cambios, clave, huella, vacio, type Cambio, type Nota } from "./cambios";
import { cerrarColor, type Mando } from "./controles";
import { estilos } from "./estilos";
import { alCuadro, cuadros, arrastrar, conDedo, sinScrollAlAgarrar, h } from "./h";
import { icono, marca } from "./iconos";
import { ponerIdioma, t } from "./idioma";
import { corrido, medida, moverA, panelDe } from "./panel";
import { avisoGuardado, breve, cierreGuardado, paraBreve, pedido, resumen } from "./pedido";
import { baseDeAnchos, cortes } from "./tokens";
import { webflow } from "./webflow";
import { color, debajo, detalle, entero, hex, iguales, nombre, selector, soloTexto, textoPropio } from "./pagina";

// El editor visual: se elige algo de la página, se prueba (tamaño, aire,
// esquinas, color, lugar) o se le deja una nota, y sale todo junto para tu agente.
// No depende de React: se monta en un shadow root propio.

type El = HTMLElement;
type Herramienta = "editar" | "notas" | "usar";
type Formato = "completo" | "breve" | "sincss";

const LADOS = ["top", "right", "bottom", "left"] as const;
const redondo = Math.round;

// Si la página es clara. En tres puntos de la pantalla se busca el primer
// fondo opaco detrás de lo que se ve, subiendo hasta <html> (el body solo no
// alcanza: muchos sitios pintan el fondo en un contenedor), y gana la mayoría.
// Sin ningún fondo, lo que pide su color-scheme (sin nada, el navegador pinta
// blanco).
function fondoEn(x: number, y: number): boolean | null {
  let el: Element | null = document.elementsFromPoint(x, y).find((e) => !e.closest("[data-retoque]")) ?? null;
  for (; el; el = el.parentElement) {
    const c = getComputedStyle(el).backgroundColor.match(/[\d.]+/g)?.map(Number);
    if (c && c.length >= 3 && (c.length < 4 || c[3] > 0.5)) return 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2] > 140;
  }
  return null;
}

function paginaClara(): boolean {
  const votos = [
    [0.5, 0.5],
    [0.08, 0.3],
    [0.92, 0.7],
  ].map(([x, y]) => fondoEn(innerWidth * x, innerHeight * y)).filter((v) => v !== null);
  if (votos.length) return votos.filter(Boolean).length * 2 > votos.length;
  const esquema = getComputedStyle(document.documentElement).colorScheme;
  if (!esquema.includes("dark")) return true;
  return esquema.includes("light") && matchMedia("(prefers-color-scheme: light)").matches;
}

// `base`: dónde está el buzón que sirve el proxy (lib/editor.js).
// Si la página ya tiene un editor (el proxy sobre este mismo sitio), no monta otro.
export function montar({ base = "/__retoque" }: { base?: string } = {}): () => void {
  if (document.querySelector("[data-retoque]")) return () => {};
  const api = base;
  ponerIdioma();
  const anfitrion = document.createElement("div");
  anfitrion.setAttribute("data-retoque", "");
  const sombra = anfitrion.attachShadow({ mode: "open" });
  const hoja = h("style");
  hoja.textContent = estilos;
  // Sin transiciones de la página mientras se arrastra: el cambio sigue a la mano.
  const quieta = h("style");
  quieta.textContent = "*{transition:none!important}";
  // Lo que se está moviendo, antes de soltarlo.
  const flotando = h("style");
  document.head.append(quieta, flotando);
  quieta.disabled = true;

  let activo = false;
  let herramienta: Herramienta = "editar";
  let elegido: El | null = null;
  // Con Shift se suman otros: lo que se le cambia al elegido, les cambia igual.
  let otros: El[] = [];
  let encima: El | null = null;
  let zona: "padding" | "margin" | null = null;
  let ocupado = false;
  let alt = false;
  // Lo enviado sobrevive a la recarga que hace el servidor cuando el agente guarda
  // un archivo: si no, la prueba quedaba puesta encima del código nuevo.
  const ENVIADO = `retoque-enviado:${clave}`;
  let enviado: Record<number, string> | null = null;
  try {
    enviado = JSON.parse(localStorage.getItem(ENVIADO) ?? "null");
  } catch {}
  const anotarEnviado = (foto: typeof enviado) => {
    enviado = foto;
    try {
      foto ? localStorage.setItem(ENVIADO, JSON.stringify(foto)) : localStorage.removeItem(ENVIADO);
    } catch {}
  };
  // Lo que ya se copió, para no decir "Copiado" si después cambió algo.
  let copiado = "";
  // Qué se copia: el pedido completo o la copia breve, con o sin CSS. Se recuerda entre páginas y proyectos.
  const FORMATO = "retoque-formato";
  let preferido: Formato = "completo";
  try {
    const f = localStorage.getItem(FORMATO);
    if (f === "breve" || f === "sincss") preferido = f;
  } catch {}
  // Si todo lo probado es CSS, sin CSS no queda nada: mientras tanto va la breve.
  const formato = (): Formato => (preferido === "sincss" && !paraBreve(cambios.lista, false).length ? "breve" : preferido);
  // Dónde quedó guardado, si el aviso no se pudo copiar.
  let sinAviso = "";
  const firmaDeTodo = () => formato() + cambios.lista.map(huella).join();
  let sabeElegir = false;

  // ————— Lo que se dibuja sobre la página
  const capa = h("div", { clase: "capa" });
  const marcoEncima = h("div", { clase: "marco encima" });
  const hermanos = h("div");
  const tambien = h("div");
  const dibujos = h("div");
  const guias = h("div");
  const pines = h("div");
  const med = h("span", { clase: "medida" });
  const manos = ["n", "e", "s", "w"].map((m) => h("div", { "data-mano": m }));
  const esquinas = ["nw", "ne", "se", "sw"].map((m) => h("div", { "data-mano": m, clase: "esquina" }));
  const radios = [0, 1, 2, 3].map((i) => h("div", { "data-mano": `radio-${i}`, clase: "radio", title: t("Esquinas", "Corners") }));
  const barritas = LADOS.map((l, i) => h("div", { "data-mano": `padding-${l}`, clase: `barrita${i % 2 ? " parada" : ""}`, title: "Padding" }));
  const huecos = h("div");
  const marco = h("div", { clase: "marco elegido" }, ...manos, ...radios, ...barritas, ...esquinas, huecos, med);

  // ————— Lo que flota
  const panel = h("div", { clase: "panel flota", role: "dialog", "aria-label": t("Editar lo elegido", "Edit the selection") });
  const envio = h("div", { clase: "envio flota", role: "dialog", "aria-label": t("Cambios para tu agente", "Changes for your agent") });
  const pista = h("div", { clase: "pista", role: "status" });
  const tip = h("div", { clase: "tip", "aria-hidden": "true" });
  const cuenta = h("span");
  const boton = (n: Parameters<typeof icono>[0], titulo: string, click: () => void) =>
    h("button", { type: "button", clase: "icono", title: titulo, "aria-label": titulo.replace(/ \(.+\)$/, ""), html: icono(n), click: (e: Event) => {
      click();
      if ((e as PointerEvent).detail) (e.currentTarget as HTMLElement).blur();
    } });
  const bEditar = boton("cursor", t("Editar (V)", "Edit (V)"), () => usar("editar"));
  const bNotas = boton("nota", t("Dejar notas (C)", "Leave notes (C)"), () => usar("notas"));
  const bUsar = boton("mano", t("Usar la página (H)", "Use the page (H)"), () => usar("usar"));
  const bPausa = boton("pausa", t("Pausar la página (P)", "Pause the page (P)"), () => pausar(!pausa));
  const bAtras = boton("deshacer", t("Deshacer (Cmd Z)", "Undo (Cmd Z)"), () => deshacer(false));
  const bAdelante = boton("rehacer", t("Rehacer (Cmd Shift Z)", "Redo (Cmd Shift Z)"), () => deshacer(true));
  const bAntes = boton("ojo", t("Ver cómo era (A)", "See the original (A)"), () => verAntes(!cambios.antes));
  const bEnviar = h("button", { type: "button", clase: "boton claro enviar", title: t("Ver los cambios (E)", "See the changes (E)"), click: () => verEnvio(!envio.classList.contains("va")) }, t("Cambios", "Changes"), cuenta);
  // En una pantalla angosta se van las que tienen tecla y se usan menos.
  for (const b of [bPausa, bAdelante]) b.classList.add("ancha");
  // La barra se lleva a cualquier esquina y se queda ahí.
  const ESQUINA = "retoque-esquina";
  let llevada = false;
  const aEsquina = (izq: boolean, arriba: boolean) => {
    raiz.classList.toggle("izq", izq);
    raiz.classList.toggle("arriba", arriba);
  };
  const bAbrir = h("button", { type: "button", clase: "abrir", title: t("Editor (Opción E)", "Editor (Option E)"), "aria-label": t("Abrir el editor", "Open the editor"), "aria-expanded": "false", html: marca(20) + icono("cerrar"), click: () => (llevada ? (llevada = false) : prender(!activo)) });
  const rayaEnviar = h("s");
  const herramientas = h("div", { clase: "herramientas" }, bEditar, bNotas, bUsar, h("s"), bAtras, bAdelante, bAntes, bPausa, rayaEnviar, bEnviar);
  bAntes.classList.add("azul");
  bPausa.classList.add("azul");
  const barra = h("div", { clase: "barra", role: "toolbar", "aria-label": "Editor" }, herramientas, bAbrir);
  barra.addEventListener("pointerdown", (e) => {
    const t = e.target as Element;
    if (e.button || (t.closest("button") && t.closest("button") !== bAbrir)) return;
    arrastrar(e, {
      empezar: () => {
        tip.classList.remove("va");
        barra.style.transition = "none";
      },
      mover: (dx, dy) => (barra.style.translate = `${dx}px ${dy}px`),
      soltar: (m) => {
        llevada = t.closest("button") === bAbrir;
        const antes = barra.getBoundingClientRect();
        const [izq, arriba] = [m.clientX < innerWidth / 2, m.clientY < innerHeight / 2];
        barra.style.translate = "";
        aEsquina(izq, arriba);
        try {
          localStorage.setItem(ESQUINA, `${izq ? "izq" : ""} ${arriba ? "arriba" : ""}`);
        } catch {}
        const ahora = barra.getBoundingClientRect();
        const ancla = izq ? "left" : "right";
        barra.animate({ translate: [`${antes[ancla] - ahora[ancla]}px ${antes.top - ahora.top}px`, "0px 0px"] }, { duration: 450, easing: "cubic-bezier(0.165, 0.84, 0.44, 1)" });
        barra.style.transition = "";
        setTimeout(() => (llevada = false), 50);
      },
    });
  });
  const raiz = h("div", { clase: "ed" }, capa, marcoEncima, hermanos, tambien, dibujos, marco, guias, pines, panel, envio, pista, barra, tip);
  try {
    const e = localStorage.getItem(ESQUINA) ?? "";
    aEsquina(e.includes("izq"), e.includes("arriba"));
  } catch {}
  sombra.append(hoja, raiz);
  // Arriba de todo, siempre: en la capa superior del navegador (la de los
  // diálogos), que le gana a cualquier z-index, y colgado de <html> para que
  // ningún transform ni overflow del body lo recorte. Si la página abre otro
  // diálogo o popover, o alguien lo saca, vuelve a subir.
  anfitrion.setAttribute("popover", "manual");
  const alFrente = () => {
    if (!anfitrion.isConnected) document.documentElement.append(anfitrion);
    try {
      if (anfitrion.matches(":popover-open")) anfitrion.hidePopover();
      anfitrion.showPopover();
    } catch {}
  };
  alFrente();
  const otroArriba = (e: Event) => e.target !== anfitrion && (e as ToggleEvent).newState === "open" && alFrente();
  document.addEventListener("toggle", otroArriba, true);
  document.addEventListener("fullscreenchange", alFrente);
  const vigia = new MutationObserver((cambiosDom) => {
    if (!anfitrion.isConnected || cambiosDom.some((c) => c.type === "attributes" && (c.target as Element).tagName === "DIALOG" && (c.target as Element).hasAttribute("open"))) alFrente();
  });
  vigia.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ["open"] });

  // Claro u oscuro, como la página donde está abierto. Se
  // mira el fondo de la página cada tanto: así sigue a cualquier botón de tema
  // sin saber cómo lo hace cada sitio.
  // El cambio es suave: mientras dura, todo el editor
  // funde fondo, letra y bordes; la primera vez entra ya en su tono.
  let relojFundido = 0;
  // Mientras se arrastra no se mira: un bloque oscuro que pasa por encima de
  // una página clara daba vuelta el editor a mitad del movimiento (21/12/2026).
  const tono = (suave = true) => {
    if (suave && ocupado) return;
    const claro = paginaClara();
    if (raiz.classList.contains("claro") === claro) return;
    if (suave) {
      raiz.classList.add("fundiendo");
      clearTimeout(relojFundido);
      relojFundido = window.setTimeout(() => raiz.classList.remove("fundiendo"), 500);
    }
    raiz.classList.toggle("claro", claro);
  };
  tono(false);
  const relojTono = setInterval(() => tono(), 700);
  const alSistema = () => tono();
  const sistema = matchMedia("(prefers-color-scheme: light)");
  sistema.addEventListener("change", alSistema);

  // El nombre y la tecla de cada botón, al pasar: sale de su título, "Editar (V)".
  let conTip: HTMLElement | null = null;
  raiz.addEventListener("pointerover", (e) => {
    const b = (e.target as Element).closest<HTMLElement>("[title], [data-ayuda]");
    if (b === conTip) return;
    conTip = b;
    const partes = b?.title.match(/^(.+?) \((.+)\)$/);
    if (b && partes) {
      b.dataset.ayuda = partes[1];
      b.dataset.tecla = partes[2];
      b.removeAttribute("title");
    }
    // Junto a Copiar la ayuda va abajo, para no tapar qué se copia; con el dedo quedaría pegada.
    const enAcciones = !!b?.closest(".acciones");
    if (!b?.dataset.ayuda || (enAcciones && e.pointerType === "touch")) return void tip.classList.remove("va");
    tip.replaceChildren(b.dataset.ayuda, ...b.dataset.tecla!.split(" ").map((t) => h("kbd", {}, t === "Cmd" ? "⌘" : t === "Shift" ? "⇧" : t === "Enter" ? "↵" : t)));
    const r = b.getBoundingClientRect();
    const ancho = tip.offsetWidth;
    tip.style.left = `${Math.max(8, Math.min(innerWidth - ancho - 8, r.left + r.width / 2 - ancho / 2))}px`;
    const abajo = r.top < 60 || enAcciones;
    tip.style.top = `${abajo ? r.bottom + 8 : r.top - 8}px`;
    tip.style.translate = abajo ? "0 0" : "";
    tip.classList.add("va");
  });
  raiz.addEventListener("pointerdown", () => tip.classList.remove("va"), true);

  let mano = { x: -1, y: -1 };
  raiz.addEventListener("pointermove", (e) => (mano = { x: e.clientX, y: e.clientY }), true);

  const mando: Mando = {
    raiz: panel,
    empezar: () => cambios.marcar(),
    moviendo: (si) => {
      quieta.disabled = !si;
      ocupado = si;
    },
    refrescos: [],
  };

  // Qué proyecto es y qué reglas tiene: lo lee el proxy de la carpeta donde se corrió.
  let proyecto: Proyecto | null = null;
  const leido: Promise<Proyecto | null> = fetch(`${api}/proyecto`).then((r) => (r.ok ? r.json() : null), () => null).then((p) => (proyecto = p));
  const cambios = new Cambios(() => queueMicrotask(refrescar), leido);
  cambios.alEditar = () => verAntes(false);
  // El tema y el ancho pueden cambiar con el editor abierto: lo probado es de cada uno.
  let espera = 0;
  const ambiente = () => {
    clearTimeout(espera);
    espera = window.setTimeout(() => cambios.ambiente(), 60);
  };
  const vigiaTema = new MutationObserver(ambiente);
  for (const x of [document.documentElement, document.body]) vigiaTema.observe(x, { attributeFilter: ["class", "data-theme", "data-mode", "data-color-scheme"] });
  const oscuro = matchMedia("(prefers-color-scheme: dark)");
  oscuro.addEventListener("change", ambiente);
  addEventListener("resize", ambiente);
  const [ponerUno, sacarUno] = [cambios.poner.bind(cambios), cambios.sacar.bind(cambios)];
  cambios.poner = (el, props) => {
    const varios = el === elegido && otros.length > 0;
    ponerUno(el, props, varios);
    if (varios) otros.forEach((x) => ponerUno(x, props, true));
  };
  cambios.sacar = (el, props) => {
    sacarUno(el, props);
    if (el === elegido) otros.forEach((x) => sacarUno(x, props));
  };

  // ————— Pausar la página: animaciones, videos y lo que se mueve cuadro a cuadro.
  let pausa: { anims: Animation[]; videos: HTMLVideoElement[] } | null = null;
  const frenar = () => {
    for (const a of document.getAnimations()) {
      const de = (a.effect as KeyframeEffect | null)?.target;
      if (a.playState !== "running" || !de || de.getRootNode() === sombra) continue;
      a.pause();
      pausa?.anims.push(a);
    }
  };
  function pausar(si: boolean) {
    if (si === !!pausa) return;
    bPausa.ariaPressed = String(si);
    if (si) {
      const p: NonNullable<typeof pausa> = (pausa = { anims: [], videos: [] });
      frenar();
      document.querySelectorAll("video").forEach((v) => !v.paused && (v.pause(), p.videos.push(v)));
      cuadros?.pausar(true);
      return decir(t("Página en pausa. Tocá de nuevo o la P para seguir.", "Page paused. Click again or press P to resume."), 3000);
    }
    const p = pausa!;
    pausa = null;
    cuadros?.pausar(false);
    p.anims.forEach((a) => a.playState === "paused" && a.play());
    p.videos.forEach((v) => void v.play().catch(() => {}));
    pista.classList.remove("va");
  }
  // En pausa el scroll suave de la página no corre: la rueda vuelve a ser la del navegador.
  const rueda = (e: Event) => pausa && e.stopImmediatePropagation();
  addEventListener("wheel", rueda, true);

  function refrescar() {
    const n = cambios.cuantos();
    if (copiado && copiado !== firmaDeTodo()) copiado = "";
    cuenta.textContent = n ? String(n) : "";
    // Sin nada para enviar, el botón no está.
    bEnviar.disabled = !n;
    bEnviar.classList.toggle("nada", !n);
    rayaEnviar.classList.toggle("nada", !n);
    bAtras.disabled = !cambios.hayAtras();
    bAdelante.disabled = !cambios.hayAdelante();
    mando.refrescos.forEach((f) => f());
    if (envio.classList.contains("va")) pintarEnvio();
    pintarPines();
  }

  let reloj = 0;
  function decir(texto: string, ms = 4000) {
    pista.textContent = texto;
    pista.classList.add("va");
    clearTimeout(reloj);
    reloj = window.setTimeout(() => pista.classList.remove("va"), ms);
  }

  // ————— Prender, elegir, soltar
  function prender(si: boolean) {
    // Una nota a medio escribir no se pierde: se sacude y queda.
    if (!si && !soltarNota()) return;
    activo = si;
    raiz.classList.toggle("activo", si);
    bAbrir.ariaExpanded = String(si);
    bAbrir.ariaLabel = si ? t("Cerrar el editor", "Close the editor") : t("Abrir el editor", "Open the editor");
    herramientas.inert = !si;
    if (!si) {
      verAntes(false);
      pausar(false);
      elegir(null);
      verEnvio(false);
      cerrarNota();
      pista.classList.remove("va");
    } else {
      usar("editar");
      if (!sabeElegir) decir(matchMedia("(hover: none)").matches
        ? t("Tocá algo para editarlo. Mantenelo apretado y arrastrá para moverlo. Doble toque cambia el texto.", "Tap anything to edit it. Press and hold, then drag to move it. Double-tap to change the text.")
        : t("Tocá algo para editarlo. Arrastralo para moverlo. Doble clic cambia el texto.", "Click anything to edit it. Drag to move it. Double-click to change the text."), 6000);
    }
  }

  function usar(cual: Herramienta) {
    if (cual !== "notas" && !soltarNota()) return;
    herramienta = cual;
    raiz.classList.toggle("notas", cual === "notas");
    raiz.classList.toggle("usando", cual === "usar");
    bEditar.ariaPressed = String(cual === "editar");
    bNotas.ariaPressed = String(cual === "notas");
    bUsar.ariaPressed = String(cual === "usar");
    if (cual !== "editar") elegir(null);
    if (cual !== "notas") cerrarNota();
    if (cual === "usar") {
      encima = null;
      decir(t("La página responde a tus clics. V para volver a editar.", "The page responds to your clicks. Press V to edit again."), 3000);
    }
  }

  function elegir(el: El | null) {
    cerrarColor();
    zona = null;
    if (el === elegido && !otros.length) return;
    otros = [];
    if (el === elegido) return verGrupo();
    elegido = el;
    encima = null;
    mando.refrescos = [];
    if (!el) return void panel.classList.remove("va");
    sabeElegir = true;
    pista.classList.remove("va");
    verEnvio(false);
    panel.replaceChildren(...panelDe(el, cambios, mando, {
      padre: subir,
      nota: () => {
        const r = el.getBoundingClientRect();
        escribirNota(el, Math.min(innerWidth - 20, r.right), Math.max(20, r.top), undefined, true);
      },
      cerrar: () => elegir(null),
      zona: (z) => (zona = z),
    }));
    panel.classList.add("va");
    mando.refrescos.forEach((f) => f());
    apartar();
  }

  function verGrupo() {
    const b = panel.querySelector(".cabeza b");
    const d = panel.querySelector(".cabeza span");
    if (!elegido || !b || !d) return;
    b.textContent = otros.length ? t(`${otros.length + 1} elementos`, `${otros.length + 1} elements`) : nombre(elegido);
    d.textContent = otros.length ? "" : soloTexto(elegido) || /^(BUTTON|A)$/.test(elegido.tagName) ? detalle(elegido) : "";
    panel.querySelector(`[aria-label="${t("A cuáles se aplica", "Apply to")}"]`)?.closest<HTMLElement>(".fila")?.style.setProperty("display", otros.length ? "none" : "");
  }

  const valido = (el: Element | null | undefined): el is El => !!el && el !== document.body && el !== document.documentElement && el !== anfitrion;
  const subir = () => valido(elegido?.parentElement) && elegir(elegido!.parentElement);
  const bajar = () => {
    const c = elegido && !(elegido instanceof SVGElement) && ([...elegido.children].find((x) => x.getBoundingClientRect().width > 0) as El | undefined);
    if (c) elegir(c);
  };
  const vecino = (paso: number) => {
    const lista = [...(elegido?.parentElement?.children ?? [])].filter((x) => x.getBoundingClientRect().width > 0 && valido(x)) as El[];
    if (elegido && lista.length) elegir(lista[(lista.indexOf(elegido) + paso + lista.length) % lista.length]);
  };

  // El panel se corre solo si tapa lo elegido, y la mano manda: una vez que la
  // persona lo movió, se queda donde lo dejó.
  let lugar: { x: number; y: number } | null = null;
  const llevar = (x: number, y: number) => (panel.style.translate = `${x}px ${y}px`);
  function apartar() {
    if (lugar || !elegido) return;
    const r = elegido.getBoundingClientRect();
    const tapa = r.right > innerWidth - 300 && r.left > 300 && r.bottom > innerHeight - 76 - panel.offsetHeight;
    llevar(tapa ? -(innerWidth - 264 - 40) : 0, 0);
  }
  panel.addEventListener("pointerdown", (e) => {
    const t = e.target as Element;
    if (!t.closest(".cabeza") || t.closest("button")) return;
    e.preventDefault();
    cerrarColor();
    const [x, y] = (panel.style.translate || "0px 0px").split(" ").map(parseFloat);
    const r = panel.getBoundingClientRect();
    arrastrar(e, { mover: (dx, dy) => {
      const mx = Math.min(innerWidth - r.right - 8, Math.max(8 - r.left, dx));
      const my = Math.min(innerHeight - r.bottom - 8, Math.max(8 - r.top, dy));
      lugar = { x: (x || 0) + mx, y: (y || 0) + my };
      llevar(lugar.x, lugar.y);
    } });
  });

  // ————— Arrastrar: medidas, esquinas, padding, espacio y lugar
  marco.addEventListener("pointerdown", (e) => {
    const mano = (e.target as Element).closest<HTMLElement>("[data-mano]")?.dataset.mano;
    if (!mano || !elegido || e.button) return;
    e.preventDefault();
    e.stopPropagation();
    // Con el dedo, solo las esquinas van directo: los bordes no se ven y las barritas están en el camino del scroll.
    if (e.pointerType !== "touch" || mano.length === 2) return estirar(e, mano);
    conDedo(e, { agarrar: (ev) => (avisarAgarre(), estirar(ev, mano)) });
  });
  function estirar(e: PointerEvent, mano: string) {
    const el = elegido;
    if (!el) return;
    const est = getComputedStyle(el);
    const empezar = () => (cambios.marcar(), mando.moviendo(true));
    const soltar = () => mando.moviendo(false);
    if (mano.startsWith("radio")) {
      const r0 = parseFloat(est.borderTopLeftRadius) || 0;
      const i = Number(mano.at(-1));
      const r = el.getBoundingClientRect();
      const sx = i === 0 || i === 3 ? 1 : -1;
      const sy = i < 2 ? 1 : -1;
      const tope = Math.min(r.width, r.height) / 2;
      arrastrar(e, { empezar, soltar, mover: (dx, dy) =>
        cambios.poner(el, { "border-radius": `${redondo(Math.max(0, Math.min(tope, Math.min(r0, tope) + (dx * sx + dy * sy) / 2)))}px` }) });
    } else if (mano.startsWith("padding")) {
      const l = mano.split("-")[1];
      const p0 = parseFloat(est.getPropertyValue(mano));
      const opuesto = { top: "bottom", bottom: "top", left: "right", right: "left" }[l];
      arrastrar(e, { empezar, soltar, mover: (dx, dy, ev) => {
        const v = `${Math.max(0, redondo(p0 + { top: dy, bottom: -dy, left: dx, right: -dx }[l]!))}px`;
        const props: Record<string, string> = { [mano]: v };
        if (ev.altKey) props[`padding-${opuesto}`] = v;
        if (ev.altKey && ev.shiftKey) LADOS.forEach((x) => (props[`padding-${x}`] = v));
        cambios.poner(el, props);
      } });
    } else if (mano.startsWith("hueco")) {
      const x = mano === "hueco-x";
      const g0 = parseFloat(x ? est.columnGap : est.rowGap) || 0;
      arrastrar(e, { empezar, soltar, mover: (dx, dy) => cambios.poner(el, { gap: `${Math.max(0, redondo(g0 + (x ? dx : dy)))}px` }) });
    } else {
      const r = el.getBoundingClientRect();
      const borde = est.boxSizing === "border-box" || est.display === "inline";
      const resta = (a: string, b: string) => (borde ? 0 : [`padding-${a}`, `padding-${b}`, `border-${a}-width`, `border-${b}-width`].reduce((s, p) => s + parseFloat(est.getPropertyValue(p)), 0));
      const [rx, ry] = [resta("left", "right"), resta("top", "bottom")];
      const foto = /^(img|video|svg|canvas)$/i.test(el.tagName);
      arrastrar(e, { empezar, soltar, mover: (dx, dy, ev) => {
        let w = r.width + (mano.includes("e") ? dx : mano.includes("w") ? -dx : 0);
        let alto = r.height + (mano.includes("s") ? dy : mano.includes("n") ? -dy : 0);
        if (mano.length === 2 && ev.shiftKey !== foto) {
          const k = Math.max(w / r.width, alto / r.height);
          w = r.width * k;
          alto = r.height * k;
        }
        const props: Record<string, string> = {};
        if (/[ew]/.test(mano)) Object.assign(props, medida(el, "width", Math.max(1, redondo(w - rx))));
        if (/[ns]/.test(mano)) Object.assign(props, medida(el, "height", Math.max(1, redondo(alto - ry))));
        cambios.poner(el, props);
      } });
    }
  }
  // Que se note que el dedo ya agarró: el marco se engrosa un instante.
  const avisarAgarre = () => marco.animate({ outlineWidth: ["1.5px", "5px", "1.5px"] }, { duration: 300, easing: "ease-out" });
  sinScrollAlAgarrar(marco);
  sinScrollAlAgarrar(capa);

  // En una fila, columna o grilla se mueve entre los de al lado (como en un
  // stack de Framer); si está solo, o con Cmd, se mueve libre.
  function fila(el: El) {
    const padre = el.parentElement;
    if (!padre) return null;
    const e = getComputedStyle(padre);
    if (!/flex|grid/.test(e.display)) return null;
    const orden = (x: Element) => Number(getComputedStyle(x).order) || 0;
    const lista = ([...padre.children] as El[])
      .filter((x) => !/absolute|fixed/.test(getComputedStyle(x).position) && x.getBoundingClientRect().width > 0)
      .map((x, i) => ({ x, i }))
      .sort((a, b) => orden(a.x) - orden(b.x) || a.i - b.i)
      .map((o) => o.x);
    if (lista.length < 2 || !lista.includes(el)) return null;
    return { padre, lista, columna: apilados(lista) || (e.display.includes("flex") && e.flexDirection.startsWith("column")) };
  }

  function ordenar(padre: El, lista: El[]) {
    const hijos = [...padre.children] as El[];
    const antes = new Map(lista.map((x) => [x, x.getBoundingClientRect()]));
    const nuevo = [...lista, ...hijos.filter((x) => !lista.includes(x))].map((x) => hijos.indexOf(x));
    const c = cambios.de(padre);
    c.orden = nuevo.every((n, i) => n === i) ? undefined : { quienes: hijos.map((x) => `${nombre(x)}${detalle(x) ? ` "${detalle(x)}"` : ""}`), nuevo };
    flotando.textContent = "";
    cambios.pintar();
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    for (const [x, a] of antes) {
      const b = x.getBoundingClientRect();
      if (Math.hypot(a.left - b.left, a.top - b.top) > 1)
        x.animate({ translate: [`${a.left - b.left}px ${a.top - b.top}px`, "0px 0px"] }, { duration: 350, easing: "cubic-bezier(0.165, 0.84, 0.44, 1)", composite: "add" });
    }
  }

  function llevarElemento(e: PointerEvent, el: El) {
    const f = e.metaKey || e.ctrlKey ? null : fila(el);
    const r0 = el.getBoundingClientRect();
    const [bx, by] = corrido(el);
    if (f) {
      const otros = f.lista.filter((x) => x !== el);
      const rects = otros.map((x) => x.getBoundingClientRect());
      const sy = scrollY;
      let destino = f.lista.indexOf(el);
      // Afuera de su lista, cae en la que tenga abajo.
      let otra: { cont: El; lista: El[]; destino: number } | null = null;
      const caida = (rs: DOMRect[], columna: boolean, x: number, y: number, corre: number) => {
        const d = rs.filter((r) => (columna ? r.top + r.height / 2 < y : r.bottom < y || (r.top <= y && r.left + r.width / 2 < x))).length;
        const b = rs[d - 1];
        // Al final de un renglón, la línea va pegada al último y no al primero del siguiente.
        const alFinal = !columna && b && rs[d] && rs[d].top >= b.bottom && y <= b.bottom;
        const a = alFinal ? undefined : rs[d];
        const junto = a && b && (columna || Math.abs(a.top - b.top) < Math.max(a.height, b.height) / 2);
        const linea = columna
          ? { left: (a ?? b).left, width: (a ?? b).width, height: 3, top: (junto ? (a.top + b.bottom) / 2 : a ? a.top - 4 : b.bottom + 4) - 1.5 - corre }
          : { top: (a ?? b).top - corre, height: (a ?? b).height, width: 3, left: (junto ? (a.left + b.right) / 2 : a ? a.left - 4 : b.right + 4) - 1.5 };
        return { d, linea: h("div", { clase: "destino", style: Object.entries(linea).map(([k, v]) => `${k}:${v}px`).join(";") }) };
      };
      arrastrar(e, {
        empezar: () => {
          mando.moviendo(true);
          raiz.classList.add("moviendo");
          el.setAttribute("data-ed-flota", "");
        },
        mover: (dx, dy, ev) => {
          const corre = scrollY - sy;
          flotando.textContent = `[data-ed-flota]{translate:${bx + dx}px ${by + dy + corre}px!important;opacity:.85!important;z-index:10!important}`;
          const p = f.padre.getBoundingClientRect();
          const cont = ev.clientX < p.left || ev.clientX > p.right || ev.clientY < p.top || ev.clientY > p.bottom ? contenedorEn(ev.clientX, ev.clientY, el, f.padre) : null;
          if (cont) {
            const lista = hijosDe(cont.el, el);
            const c = caida(lista.map((x) => x.getBoundingClientRect()), cont.columna, ev.clientX, ev.clientY, 0);
            const r = cont.el.getBoundingClientRect();
            otra = { cont: cont.el, lista, destino: c.d };
            return guias.replaceChildren(h("div", { clase: "cae", style: `left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px` }), c.linea);
          }
          otra = null;
          const c = caida(rects, f.columna, ev.clientX, ev.clientY + corre, corre);
          destino = c.d;
          guias.replaceChildren(c.linea);
        },
        soltar: () => {
          guias.replaceChildren();
          cambios.marcar();
          if (otra || el.hasAttribute("data-ed-clon")) {
            const cont = otra?.cont ?? f.padre;
            const ref = (otra?.lista ?? otros)[otra?.destino ?? destino] ?? null;
            flotando.textContent = "";
            el.removeAttribute("data-ed-flota");
            raiz.classList.remove("moviendo");
            mando.moviendo(false);
            return elegir(cambios.mudar(el, cont, ref, t(`adentro de ${quienEs(cont)}, ${ref ? `antes de ${quienEs(ref)}` : "al final"}`, `inside ${quienEs(cont)}, ${ref ? `before ${quienEs(ref)}` : "at the end"}`)) as El);
          }
          const lista = [...otros];
          lista.splice(destino, 0, el);
          ordenar(f.padre, lista);
          el.removeAttribute("data-ed-flota");
          raiz.classList.remove("moviendo");
          mando.moviendo(false);
        },
      });
      return;
    }
    // Libre. Se pega a los vecinos, a los márgenes de lo que lo contiene, a las
    // columnas de la grilla y a los espacios que la página ya usa; y se acuerda
    // de contra qué quedó, para contárselo al agente.
    type Iman = { d: number; de: string; marcas: HTMLElement[] };
    const padre = el.parentElement;
    const vecinos = (padre ? ([...padre.children] as El[]) : [])
      .filter((x) => x !== el && x !== anfitrion && !/absolute|fixed/.test(getComputedStyle(x).position))
      .map((x) => ({ x, r: x.getBoundingClientRect() }))
      .filter((v) => v.r.width && v.r.height)
      .slice(0, 40);
    const ejeX: { en: number; de: string }[] = [];
    const ejeY: { en: number; de: string }[] = [];
    for (const v of vecinos) {
      const n = quienEs(v.x);
      ejeX.push({ en: v.r.left, de: t(`el borde izquierdo de ${n}`, `the left edge of ${n}`) }, { en: v.r.left + v.r.width / 2, de: t(`el centro de ${n}`, `the center of ${n}`) }, { en: v.r.right, de: t(`el borde derecho de ${n}`, `the right edge of ${n}`) });
      ejeY.push({ en: v.r.top, de: t(`el borde de arriba de ${n}`, `the top edge of ${n}`) }, { en: v.r.top + v.r.height / 2, de: t(`el centro de ${n}`, `the center of ${n}`) }, { en: v.r.bottom, de: t(`el borde de abajo de ${n}`, `the bottom edge of ${n}`) });
    }
    let sube: Element | null = padre;
    for (let i = 0; sube && sube !== document.documentElement && i < 8; i++, sube = sube.parentElement) {
      const s = getComputedStyle(sube);
      const r = sube.getBoundingClientRect();
      if (!r.width) continue;
      const n = quienEs(sube);
      const izq = r.left + parseFloat(s.borderLeftWidth) + parseFloat(s.paddingLeft);
      const der = r.right - parseFloat(s.borderRightWidth) - parseFloat(s.paddingRight);
      ejeX.push({ en: izq, de: t(`el margen izquierdo de ${n}`, `the left inner edge of ${n}`) }, { en: der, de: t(`el margen derecho de ${n}`, `the right inner edge of ${n}`) }, { en: (izq + der) / 2, de: t(`el centro de ${n}`, `the center of ${n}`) });
      if (!i) {
        const arriba = r.top + parseFloat(s.borderTopWidth) + parseFloat(s.paddingTop);
        const abajo = r.bottom - parseFloat(s.borderBottomWidth) - parseFloat(s.paddingBottom);
        ejeY.push({ en: arriba, de: t(`el margen de arriba de ${n}`, `the top inner edge of ${n}`) }, { en: abajo, de: t(`el margen de abajo de ${n}`, `the bottom inner edge of ${n}`) }, { en: (arriba + abajo) / 2, de: t(`el centro de ${n}`, `the center of ${n}`) });
      }
      const pistas = s.display.includes("grid") ? (s.gridTemplateColumns.match(/[\d.]+px/g) ?? []).map(parseFloat) : [];
      let x = izq;
      if (pistas.length > 1)
        pistas.forEach((ancho, k) => {
          ejeX.push({ en: x, de: t(`el inicio de la columna ${k + 1} de ${pistas.length} de ${n}`, `the start of column ${k + 1} of ${pistas.length} in ${n}`) }, { en: x + ancho, de: t(`el final de la columna ${k + 1} de ${pistas.length} de ${n}`, `the end of column ${k + 1} of ${pistas.length} in ${n}`) });
          x += ancho + (parseFloat(s.columnGap) || 0);
        });
    }
    // El espacio que ya hay entre los vecinos: el gap del contenedor o, si no tiene, el que más se repite.
    const habitual = (gap: string, a: "top" | "left", b: "bottom" | "right") => {
      const g = parseFloat(gap);
      if (g > 0) return Math.round(g);
      const orden = [...vecinos].sort((p, q) => p.r[a] - q.r[a]);
      const veces = new Map<number, number>();
      orden.forEach((v, i) => {
        const d = i ? Math.round(v.r[a] - orden[i - 1].r[b]) : 0;
        if (d > 0) veces.set(d, (veces.get(d) ?? 0) + 1);
      });
      return [...veces].sort((p, q) => q[1] - p[1])[0]?.[0] ?? 0;
    };
    const ep = padre && getComputedStyle(padre);
    const gapY = ep ? habitual(ep.rowGap, "top", "bottom") : 0;
    const gapX = ep ? habitual(ep.columnGap, "left", "right") : 0;
    const dePadre = padre ? quienEs(padre) : "";
    const tramo = (vertical: boolean, fijo: number, desde: number, hasta: number) =>
      h("div", { clase: "guia", style: vertical ? `left:${fijo}px;top:${desde}px;width:1px;height:${hasta - desde}px` : `top:${fijo}px;left:${desde}px;height:1px;width:${hasta - desde}px` }, h("span", {}, String(Math.round(hasta - desde))));
    const MIO_X = [t("Su borde izquierdo", "Its left edge"), t("Su centro", "Its center"), t("Su borde derecho", "Its right edge")];
    const MIO_Y = [t("Su borde de arriba", "Its top edge"), t("Su centro", "Its center"), t("Su borde de abajo", "Its bottom edge")];
    // Lo que tiene pegado en un sentido: el vecino de antes y el de después.
    const alLado = (vertical: boolean, yo: { left: number; right: number; top: number; bottom: number }) => {
      const [a, b, ca, cb] = vertical ? (["top", "bottom", "left", "right"] as const) : (["left", "right", "top", "bottom"] as const);
      const cruza = vecinos.filter((v) => v.r[ca] < yo[cb] && v.r[cb] > yo[ca]);
      const antes = cruza.filter((v) => v.r[b] <= yo[a] + 6).sort((p, q) => q.r[b] - p.r[b])[0];
      const despues = cruza.filter((v) => v.r[a] >= yo[b] - 6).sort((p, q) => p.r[a] - q.r[a])[0];
      return { antes, despues, a, b, ca, cb };
    };
    let ultimo: { x: Iman | null; y: Iman | null } = { x: null, y: null };
    arrastrar(e, {
      empezar: () => {
        cambios.marcar();
        mando.moviendo(true);
        raiz.classList.add("moviendo");
      },
      mover: (dx, dy, ev) => {
        if (ev.shiftKey) Math.abs(dx) > Math.abs(dy) ? (dy = 0) : (dx = 0);
        const yo = { left: r0.left + dx, right: r0.right + dx, top: r0.top + dy, bottom: r0.bottom + dy };
        const iman = (vertical: boolean): Iman | null => {
          const lista: Iman[] = [];
          // Bordes y centros.
          const mios = vertical ? [yo.top, (yo.top + yo.bottom) / 2, yo.bottom] : [yo.left, (yo.left + yo.right) / 2, yo.right];
          mios.forEach((m, k) => {
            for (const eje of vertical ? ejeY : ejeX)
              lista.push({ d: eje.en - m, de: t(`${(vertical ? MIO_Y : MIO_X)[k]} queda en línea con ${eje.de}.`, `${(vertical ? MIO_Y : MIO_X)[k]} lines up with ${eje.de}.`), marcas: [h("div", { clase: "guia", style: vertical ? `top:${eje.en}px;left:0;height:1px;width:100%` : `left:${eje.en}px;top:0;width:1px;height:100%` })] });
          });
          // Espacios: igual a los dos lados, o el que ya usa la página.
          const { antes, despues, a, b, ca, cb } = alLado(vertical, yo);
          const largo = yo[b] - yo[a];
          const medio = (v: { r: DOMRect }) => (Math.max(v.r[ca], yo[ca]) + Math.min(v.r[cb], yo[cb])) / 2;
          const gap = vertical ? gapY : gapX;
          if (antes && despues) {
            const g = (despues.r[a] - antes.r[b] - largo) / 2;
            if (g > 0)
              lista.push({ d: antes.r[b] + g - yo[a], de: t(`Queda a la misma distancia (${Math.round(g)} px) de ${quienEs(antes.x)} y de ${quienEs(despues.x)}.`, `It sits at the same distance (${Math.round(g)} px) from ${quienEs(antes.x)} and from ${quienEs(despues.x)}.`),
                marcas: [tramo(vertical, medio(antes), antes.r[b], antes.r[b] + g), tramo(vertical, medio(despues), despues.r[a] - g, despues.r[a])] });
          }
          if (gap && antes)
            lista.push({ d: antes.r[b] + gap - yo[a], de: t(`Queda a ${gap} px de ${quienEs(antes.x)}, el espacio que ya usa ${dePadre}.`, `It sits ${gap} px from ${quienEs(antes.x)}, the spacing ${dePadre} already uses.`), marcas: [tramo(vertical, medio(antes), antes.r[b], antes.r[b] + gap)] });
          if (gap && despues)
            lista.push({ d: despues.r[a] - gap - yo[b], de: t(`Queda a ${gap} px de ${quienEs(despues.x)}, el espacio que ya usa ${dePadre}.`, `It sits ${gap} px from ${quienEs(despues.x)}, the spacing ${dePadre} already uses.`), marcas: [tramo(vertical, medio(despues), despues.r[a] - gap, despues.r[a])] });
          let mejor: Iman | null = null;
          for (const c of lista) if (Math.abs(c.d) < 5 && (!mejor || Math.abs(c.d) < Math.abs(mejor.d) - 0.01)) mejor = c;
          return mejor;
        };
        ultimo = { x: ev.altKey ? null : iman(false), y: ev.altKey ? null : iman(true) };
        guias.replaceChildren(...(ultimo.x?.marcas ?? []), ...(ultimo.y?.marcas ?? []));
        cambios.poner(el, moverA(el, redondo(bx + dx + (ultimo.x?.d ?? 0)), redondo(by + dy + (ultimo.y?.d ?? 0))));
      },
      soltar: () => {
        guias.replaceChildren();
        raiz.classList.remove("moviendo");
        mando.moviendo(false);
        // Para el agente: contra qué quedó y a cuánto de lo que tiene al lado.
        const c = cambios.buscar(el);
        if (!c?.css.translate) return;
        const r = el.getBoundingClientRect();
        const lineas = [ultimo.x?.de, ultimo.y?.de].filter((x): x is string => !!x);
        for (const vertical of [true, false]) {
          const { antes, despues, a, b } = alLado(vertical, r);
          const lado = vertical ? [t("debajo", "below"), t("arriba", "above")] : [t("a la derecha", "to the right"), t("a la izquierda", "to the left")];
          if (antes) lineas.push(t(`Ahora está a ${Math.round(r[a] - antes.r[b])} px ${lado[0]} de ${quienEs(antes.x)}.`, `It is now ${Math.round(r[a] - antes.r[b])} px ${lado[0]} ${quienEs(antes.x)}.`));
          if (despues) lineas.push(t(`Ahora está a ${Math.round(despues.r[a] - r[b])} px ${lado[1]} de ${quienEs(despues.x)}.`, `It is now ${Math.round(despues.r[a] - r[b])} px ${lado[1]} ${quienEs(despues.x)}.`));
        }
        c.movido = { a: c.css.translate.despues, lineas: [...new Set(lineas)] };
        cambios.pintar();
      },
    });
  }

  // Uno debajo del otro, sea cual sea el display: una grilla de una sola columna también.
  const apilados = (lista: Element[]) => {
    const rs = lista.map((x) => x.getBoundingClientRect());
    return rs.length > 1 && rs.every((r, i) => !i || r.top >= rs[i - 1].bottom - 1);
  };
  // Lo que toca el lazo: los hijos del contenedor más chico que lo abarca entero.
  function enLazo(l: { left: number; top: number; right: number; bottom: number }, x: number, y: number): El[] {
    const abarca = (n: Element) => {
      const q = n.getBoundingClientRect();
      return q.left <= l.left && q.top <= l.top && q.right >= l.right && q.bottom >= l.bottom;
    };
    let c: Element = document.elementsFromPoint(x, y).find((n) => n !== anfitrion) ?? document.body;
    while (c !== document.body && !abarca(c)) c = c.parentElement ?? document.body;
    for (let hijo; (hijo = [...c.children].find((n) => n !== anfitrion && abarca(n))); ) c = hijo;
    return hijosDe(c, anfitrion).filter((n) => {
      const q = n.getBoundingClientRect();
      return q.height > 0 && q.left < l.right && q.right > l.left && q.top < l.bottom && q.bottom > l.top;
    }).slice(0, 40);
  }
  const quienEs = (x: Element) => `${nombre(x)}${detalle(x) ? ` "${detalle(x)}"` : ""}`;
  const hijosDe = (cont: Element, menos: Element) =>
    ([...cont.children] as El[]).filter((x) => x !== menos && x !== anfitrion && !/absolute|fixed/.test(getComputedStyle(x).position) && x.getBoundingClientRect().width > 0);
  // El contenedor que hay bajo el cursor y que ordena a sus hijos: una fila, una columna, una grilla o una pila de bloques.
  function contenedorEn(x: number, y: number, el: El, padre: Element): { el: El; columna: boolean } | null {
    const abajo = document.elementsFromPoint(x, y).find((n) => n !== anfitrion && !el.contains(n));
    for (let n = abajo; n && n !== document.documentElement; n = n.parentElement ?? undefined) {
      if (n === padre) return null;
      if (n.closest("[data-ed-clon]") || !hijosDe(n, el).length) continue;
      const s = getComputedStyle(n);
      if (/flex|grid/.test(s.display)) return { el: n as El, columna: apilados(hijosDe(n, el)) || (s.display.includes("flex") && s.flexDirection.startsWith("column")) };
      if (/^(block|flow-root|list-item)$/.test(s.display) && hijosDe(n, el).filter((h) => !getComputedStyle(h).display.startsWith("inline")).length > 1) return { el: n as El, columna: true };
    }
    return null;
  }

  // Con Cmd, lo más profundo de una; adentro de lo ya elegido, lo siguiente.
  const apuntado = (e: PointerEvent) => {
    const el = debajo(e.clientX, e.clientY, anfitrion);
    if (!el || e.metaKey) return el;
    const t = entero(el);
    return t === elegido || (elegido && t.contains(elegido)) ? el : t;
  };
  capa.addEventListener("pointermove", (e) => {
    if (!ocupado && e.pointerType !== "touch") encima = apuntado(e);
  });
  capa.addEventListener("pointerleave", () => (encima = null));
  capa.addEventListener("pointerdown", (e) => {
    if (e.button) return;
    e.preventDefault();
    if (e.pointerType !== "touch") return apretar(e);
    conDedo(e, { toque: (ev) => apretar(ev, true), agarrar: (ev) => (apretar(ev), avisarAgarre()) });
  });
  // `suelto`: fue un toque con el dedo y ya terminó, no hay nada para arrastrar.
  function apretar(e: PointerEvent, suelto = false) {
    (sombra.activeElement as HTMLElement | null)?.blur();
    const el = apuntado(e);
    if (herramienta === "notas") {
      if (compositor) return void soltarNota();
      if (el) escribirNota(el, e.clientX, e.clientY);
      return;
    }
    if (!soltarNota()) return;
    verEnvio(false);
    // Con Shift un toque suma o saca de lo elegido.
    const alternar = () => {
      if (!e.shiftKey || !elegido || !el) return elegir(el);
      if (el === elegido) {
        const [primero, ...resto] = otros;
        if (!primero) return;
        elegir(primero);
        otros = resto;
      } else otros = otros.includes(el) ? otros.filter((x) => x !== el) : [...otros, el];
      verGrupo();
    };
    if (suelto) return alternar();
    // Arrastrar sobre el fondo, o con Shift en cualquier lado, es un lazo: elige todo lo que toca.
    const r = el?.getBoundingClientRect();
    const fondo = !r || r.width * r.height > innerWidth * innerHeight * 0.4 || (r.width > innerWidth * 0.9 && r.height > innerHeight * 0.5);
    if (e.shiftKey || (fondo && el !== elegido)) {
      const ya = e.shiftKey && elegido ? [elegido, ...otros] : [];
      let dentro: El[] = [];
      return arrastrar(e, {
        empezar: () => {
          encima = null;
          mando.moviendo(true);
        },
        mover: (_dx, _dy, ev) => {
          const l = { left: Math.min(e.clientX, ev.clientX), top: Math.min(e.clientY, ev.clientY), right: Math.max(e.clientX, ev.clientX), bottom: Math.max(e.clientY, ev.clientY) };
          dentro = enLazo(l, e.clientX, e.clientY);
          const caja = (c: string, q: { left: number; top: number; right: number; bottom: number }) => h("div", { clase: c, style: `left:${q.left}px;top:${q.top}px;width:${q.right - q.left}px;height:${q.bottom - q.top}px` });
          guias.replaceChildren(caja("lazo", l), ...dentro.map((x) => caja("cae", x.getBoundingClientRect())));
        },
        soltar: () => {
          guias.replaceChildren();
          mando.moviendo(false);
          const todos = [...new Set([...ya, ...dentro])];
          elegir(todos[0] ?? null);
          otros = todos.slice(1);
          verGrupo();
        },
        toque: alternar,
      });
    }
    // Si lo que se arrastra está adentro de lo elegido, se mueve lo elegido; un toque elige lo de abajo.
    const dentro = elegido && el && elegido.contains(el);
    if (dentro) {
      let movio = false;
      llevarElemento(e, elegido!);
      arrastrar(e, { mover: () => (movio = true), toque: () => !movio && elegir(el) });
    } else {
      elegir(el);
      if (el) llevarElemento(e, el);
    }
  }
  capa.addEventListener("dblclick", () => elegido && escribirTexto(elegido));

  // ————— Cambiar el texto en el lugar
  function escribirTexto(el: El) {
    if (!soloTexto(el)) return decir(t("Ese texto tiene partes adentro. Tocá la palabra que querés cambiar.", "That text has parts inside. Click the word you want to change."));
    cambios.guardarOriginal(el);
    const inicial = textoPropio(el);
    let dejar = false;
    el.setAttribute("contenteditable", "plaintext-only");
    el.style.userSelect = "text";
    raiz.classList.add("escribiendo");
    el.focus({ preventScroll: true });
    const suyos = [...el.childNodes].filter((n) => n.nodeType === 3 && n.nodeValue?.trim());
    getSelection()?.setBaseAndExtent(suyos[0], 0, suyos.at(-1)!, suyos.at(-1)!.nodeValue!.length);
    const tecla = (e: KeyboardEvent) => {
      e.stopPropagation();
      if (e.key === "Escape") dejar = true;
      if (e.key === "Escape" || (e.key === "Enter" && !e.shiftKey)) {
        e.preventDefault();
        el.blur();
      }
    };
    // Un enlace o un botón que se está escribiendo no se dispara.
    const freno = (e: Event) => e.preventDefault();
    const fin = () => {
      el.removeEventListener("keydown", tecla);
      el.removeEventListener("click", freno);
      el.removeAttribute("contenteditable");
      el.style.userSelect = "";
      if (!el.getAttribute("style")) el.removeAttribute("style");
      raiz.classList.remove("escribiendo");
      const nuevo = textoPropio(el).replace(/\s+/g, " ").trim();
      if (!cambios.buscar(el)?.texto) cambios.volverTexto(el);
      if (!dejar && nuevo && nuevo !== inicial.trim()) {
        cambios.marcar();
        const c = cambios.de(el);
        const antes = c.texto?.antes ?? inicial;
        c.texto = nuevo === antes ? undefined : { antes, despues: nuevo };
      }
      cambios.pintar();
    };
    el.addEventListener("keydown", tecla);
    el.addEventListener("click", freno);
    el.addEventListener("blur", fin, { once: true });
  }

  // ————— Notas
  let compositor: HTMLElement | null = null;
  let pinNuevo: HTMLElement | null = null;

  // Una nota con algo escrito no se cierra por un clic afuera ni por
  // cambiar de herramienta: se pierde lo escrito. Se cierra
  // con la X, Escape o al agregarla; acá solo se sacude y vuelve el foco.
  let pendiente: (() => boolean) | null = null;
  function soltarNota() {
    const c = compositor;
    if (!c || !pendiente?.()) return (cerrarNota(), true);
    c.animate({ translate: ["0", "-5px", "4px", "-2px", "0"] }, { duration: 320, easing: "ease-out" });
    // Después del clic: el navegador mueve el foco al soltar el botón.
    setTimeout(() => compositor === c && c.querySelector("textarea")?.focus({ preventScroll: true }), 0);
    return false;
  }

  function cerrarNota() {
    pendiente = null;
    const c = compositor;
    compositor = null;
    if (c) encima = null;
    // Se va con una transición, pero el teclado vuelve ya mismo a la página.
    c?.querySelector("textarea")?.blur();
    c?.classList.remove("va");
    setTimeout(() => c?.remove(), 250);
    pinNuevo?.remove();
    pinNuevo = null;
  }

  function escribirNota(el: El, x: number, y: number, ya?: { c: Cambio; n: Nota }, volver = false) {
    cerrarNota();
    encima = el;
    const texto = h("textarea", { "aria-label": t("Nota para tu agente", "Note for your agent") });
    texto.placeholder = t("¿Qué cambiarías acá?", "What would you change here?");
    texto.rows = 1;
    texto.value = ya?.n.texto ?? "";
    const ok = h("button", { type: "button", clase: "mandar", title: ya ? t("Guardar (Enter)", "Save (Enter)") : t("Agregar (Enter)", "Add (Enter)"), "aria-label": ya ? t("Guardar", "Save") : t("Agregar", "Add"), html: icono("mandar"), click: guardar });
    const activar = () => {
      ok.disabled = !texto.value.trim();
      texto.style.height = "0";
      texto.style.height = `${Math.min(160, texto.scrollHeight)}px`;
    };
    function guardar() {
      const t = texto.value.trim();
      if (!t || compositor !== caja) return;
      cambios.marcar();
      if (ya) ya.n.texto = t;
      else {
        const r = el.getBoundingClientRect();
        const junto = el === elegido && otros.length ? otros.map((x) => selector(cambios.espejo(x))) : undefined;
        cambios.de(el).notas.push({ texto: t, x: (x - r.left) / (r.width || 1), y: (y - r.top) / (r.height || 1), ...(junto && { junto }) });
      }
      cerrarNota();
      cambios.pintar();
      if (!volver && !ya) return;
      usar("editar");
    }
    texto.addEventListener("input", activar);
    texto.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if (e.key === "Escape") cerrarNota();
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        guardar();
        // Cmd Enter: la nota queda y sale todo copiado.
        if ((e.metaKey || e.ctrlKey) && cambios.cuantos()) verEnvio(true), copiar();
      }
    });
    const caja = h("div", { clase: "nota", role: "dialog", "aria-label": t("Nota", "Note") },
      h("div", { clase: "quien" }, h("b", {}, nombre(el)), h("span", {}, detalle(el)),
        ya && h("button", { type: "button", clase: "icono chico", title: t("Borrar la nota", "Delete the note"), "aria-label": t("Borrar la nota", "Delete the note"), html: icono("borrar"), click: () => {
          cambios.marcar();
          ya.c.notas = ya.c.notas.filter((n) => n !== ya.n);
          cerrarNota();
          cambios.pintar();
        } }),
        h("button", { type: "button", clase: "icono chico", title: t("Cerrar (Esc)", "Close (Esc)"), "aria-label": t("Cerrar", "Close"), html: icono("cerrar"), click: cerrarNota })),
      texto,
      h("div", { clase: "pie" }, ok));
    caja.addEventListener("pointerdown", (e) => !(e.target as Element).closest("textarea, button") && e.preventDefault());
    compositor = caja;
    pendiente = () => texto.value.trim() !== (ya?.n.texto ?? "");
    raiz.append(caja);
    activar();
    if (!ya) {
      pinNuevo = h("div", { clase: "pin", style: `transform:translate(${x}px, ${y}px)` }, String(enPines.length + 1));
      pines.after(pinNuevo);
    }
    const aDerecha = x + 24 + 280 < innerWidth - 12;
    caja.style.left = `${Math.max(12, aDerecha ? x + 24 : x - 304)}px`;
    caja.style.top = `${Math.max(12, Math.min(innerHeight - 220, y - 20))}px`;
    alCuadro(() => caja.classList.add("va"));
    texto.focus({ preventScroll: true });
  }

  let enPines: { pin: HTMLElement; c: Cambio; n: Nota }[] = [];
  function pintarPines() {
    const lista = cambios.aca().flatMap((c) => c.notas.map((n) => ({ c, n })));
    const firma = JSON.stringify(lista.map(({ n }) => n));
    if (pines.dataset.firma === firma && enPines.every((p, i) => p.n === lista[i]?.n)) return;
    pines.dataset.firma = firma;
    enPines = lista.map(({ c, n }, i) => {
      const pin = h("button", { type: "button", clase: "pin", "aria-label": t(`Nota ${i + 1}: ${n.texto}`, `Note ${i + 1}: ${n.texto}`), click: () => {
        const el = cambios.elemento(c) as El | null;
        const r = pin.getBoundingClientRect();
        if (el) escribirNota(el, r.left + 13, r.top + 13, { c, n });
      }, pointerenter: () => activo && !compositor && (encima = cambios.elemento(c) as El | null), pointerleave: () => !compositor && (encima = null) }, String(i + 1), h("span", { clase: "dice" }, n.texto));
      return { pin, c, n };
    });
    pines.replaceChildren(...enPines.map((p) => p.pin));
  }

  // ————— El pedido para el agente
  function verEnvio(si: boolean) {
    if (si === envio.classList.contains("va")) return;
    if (si && !soltarNota()) return;
    if (si) {
      elegir(null);
      cerrarNota();
      pintarEnvio();
      void cambios.completar();
      pista.classList.remove("va");
    }
    envio.classList.toggle("va", si);
  }

  function pintarEnvio() {
    const lista = cambios.lista.filter((c) => !vacio(c));
    if (!lista.length) return void envio.classList.remove("va");
    const items = lista.map((c) => {
      const corto = (v: string) => (/^rgb/.test(v) ? hex(color(v)) : v);
      const linea = (a: string, b: string, d: string) => h("span", { clase: "linea" }, h("span", {}, a), h("em", {}, b && h("s", {}, corto(b)), corto(d)));
      const item = h("button", { type: "button", clase: "item", click: () => {
        const el = c.ruta === location.pathname ? (cambios.elemento(c) as El | null) : null;
        if (!el) return decir(t(`Ese cambio está en ${c.ruta}.`, `That change is on ${c.ruta}.`));
        el.scrollIntoView({ block: "center", behavior: "smooth" });
        usar("editar");
        elegir(el);
      } },
        h("b", {}, c.nombre, h("span", {}, ` ${c.todos ? t(`y sus ${c.iguales - 1} iguales`, `and ${c.iguales - 1} alike`) : c.detalle}`)),
        ...resumen(c).filter((f) => !/^(flex-(grow|shrink|basis)|display|(min|max)-(width|height))$/.test(f.prop)).map((f, _, l) => linea(l.some((x) => x !== f && x.prop === f.prop) ? `${f.prop} (${f.tema ? (f.tema === "claro" ? t("claro", "light") : t("oscuro", "dark")) : `${f.ancho} px`})` : f.prop, f.antes, f.despues)),
        c.texto && linea(t("texto", "text"), "", `“${c.texto.despues}”`),
        c.orden && linea(t("orden", "order"), "", t("cambiado", "changed")),
        c.mudado && linea(t("lugar", "place"), "", t("en otro contenedor", "in another container")),
        ...c.notas.map((n) => h("span", { clase: "dicho" }, n.texto)));
      return h("div", { clase: "caja" }, item, h("button", { type: "button", clase: "icono chico", title: t("Descartar", "Discard"), "aria-label": t(`Descartar lo de ${c.nombre}`, `Discard the ${c.nombre} change`), html: icono("cerrar"), click: () => {
        cambios.marcar();
        cambios.quitar(c);
      } }));
    });
    const alto = envio.querySelector(".lista")?.scrollTop ?? 0;
    envio.replaceChildren(
      h("div", { clase: "cabeza", style: "cursor:default" }, h("b", {}, lista.length === 1 ? t("1 cambio", "1 change") : t(`${lista.length} cambios`, `${lista.length} changes`)), h("span"),
        h("button", { type: "button", clase: "icono chico", title: t("Borrar todo", "Delete all"), "aria-label": t("Borrar todo", "Delete all"), html: icono("borrar"), click: () => {
          cambios.marcar();
          cambios.vaciar();
          elegir(null);
          decir(t("Borré todo. Cmd Z lo trae de vuelta.", "Deleted everything. Cmd Z brings it back."));
        } }),
        h("button", { type: "button", clase: "icono chico", title: t("Cerrar", "Close"), "aria-label": t("Cerrar", "Close"), html: icono("cerrar"), click: () => verEnvio(false) })),
      h("div", { clase: "lista", "data-lenis-prevent": true }, ...items),
      h("div", { clase: "pie" },
        (enviado || copiado) && h("p", {}, h("i", { html: icono("listo") }), enviado && sinAviso ? t(`Guardado en ${sinAviso}`, `Saved to ${sinAviso}`) : enviado ? t("Guardado. Pegale el aviso a tu agente.", "Saved. Paste the prompt to your agent.") : t("Copiado. Pegáselo a tu agente.", "Copied. Paste it to your agent.")),
        elegirFormato(),
        h("div", { clase: "acciones" },
          h("button", { type: "button", clase: "boton solo", title: t("Guardar completo en un archivo temporal (S)", "Save the full request to a temporary file (S)"), "aria-label": t("Guardar en un archivo temporal", "Save to a temporary file"), html: icono("guardar"), click: guardar }),
          h("button", { type: "button", clase: "boton claro", title: t("Copiar el pedido (Cmd Enter)", "Copy the request (Cmd Enter)"), click: copiar }, h("i", { html: icono("copiar") }), t("Copiar pedido", "Copy request")))));
    envio.querySelector(".lista")!.scrollTop = alto;
  }

  function elegirFormato() {
    const actual = formato();
    const lista: [Formato, string, string][] = [
      ["completo", t("Completo", "Full"), t("Pedido completo, con reglas y detalles", "Full request, with rules and details")],
      ["breve", t("Breve", "Short"), t("Breve: notas, selectores y cambios CSS", "Short: notes, selectors and CSS changes")],
      ["sincss", t("Sin CSS", "No CSS"), t("Breve, sin los cambios CSS", "Short, without the CSS changes")],
    ];
    return h("div", { clase: "opciones", role: "group", "aria-label": t("Qué copiar", "What to copy"), style: "--n:3" },
      h("i", { style: `translate:${lista.findIndex(([f]) => f === actual) * 100}% 0` }),
      ...lista.map(([f, texto, titulo]) => h("button", { type: "button", title: titulo, "aria-label": titulo, "aria-pressed": String(f === actual), "data-formato": f, disabled: f === "sincss" && !paraBreve(cambios.lista, false).length, click: () => {
        preferido = f;
        try {
          localStorage.setItem(FORMATO, f);
        } catch {}
        refrescar();
        // Se volvió a dibujar: el foco sigue en el que se eligió.
        envio.querySelector<HTMLElement>(`[data-formato="${f}"]`)?.focus({ preventScroll: true });
      } }, texto)));
  }

  // El texto se termina de armar (archivos, tokens) mientras el navegador ya tiene el permiso
  // del clic: Safari lo pierde si se espera antes de llamar al portapapeles.
  async function alPortapapeles(texto: Promise<string>): Promise<boolean> {
    try {
      await navigator.clipboard.write([new ClipboardItem({ "text/plain": texto.then((x) => new Blob([x], { type: "text/plain" })) })]);
      return true;
    } catch {}
    return texto.then((x) => navigator.clipboard.writeText(x)).then(() => true, () => false);
  }

  // Si algún archivo tarda en aparecer, el pedido sale igual: se busca por componente y selector.
  async function armar(f: Formato): Promise<string> {
    await Promise.race([cambios.completar(), new Promise((r) => setTimeout(r, 2500))]).catch(() => {});
    const contexto = { proyecto, cortes: cortes(), base: baseDeAnchos(), webflow: webflow() };
    return f === "completo" ? pedido(cambios.lista, contexto) : breve(cambios.lista, contexto, f === "breve");
  }

  // Lo principal: al portapapeles en el formato elegido, para pegarlo en cualquier agente.
  async function copiar() {
    if (!cambios.cuantos()) return;
    const f = formato();
    const afuera = f === "sincss" ? cambios.cuantos() - paraBreve(cambios.lista, false).length : 0;
    if (!(await alPortapapeles(armar(f)))) return decir(t("No se pudo copiar. Probá con Guardar.", "Could not copy. Try Save."));
    copiado = firmaDeTodo();
    decir(afuera
      ? t(`Copiado sin CSS. ${afuera === 1 ? "Quedó afuera 1 cambio que era" : `Quedaron afuera ${afuera} cambios que eran`} solo CSS.`, `Copied without CSS. Left out ${afuera} ${afuera === 1 ? "change that was" : "changes that were"} CSS only.`)
      : t("Copiado. Cuando tu agente termine, limpiá la prueba con el tacho.", "Copied. Once your agent is done, clear the trial with the bin."), 5000);
    refrescar();
  }

  // Lo otro: queda en un archivo temporal, afuera del proyecto, y se copia el aviso de una línea.
  async function guardar() {
    if (!cambios.cuantos()) return;
    let archivo = "";
    const aviso = (async () => {
      const cuerpo = await armar("completo");
      const foto = Object.fromEntries(cambios.lista.map((c) => [c.id, huella(c)]));
      const destino = (await leido)?.pedido;
      const r = await fetch(api, { method: "POST", headers: { "x-retoque": clave }, body: destino ? `${cuerpo}\n---\n\n${cierreGuardado(destino)}\n` : cuerpo });
      if (!r.ok) throw new Error(String(r.status));
      archivo = (await r.json()).archivo;
      anotarEnviado(foto);
      return avisoGuardado(archivo);
    })();
    const copio = await alPortapapeles(aviso);
    sinAviso = copio ? "" : archivo;
    if (!archivo) return decir(t("No se pudo guardar. Usá Copiar.", "Could not save. Use Copy."));
    decir(copio ? t(`Guardado en ${archivo}. Copié el aviso para tu agente.`, `Saved to ${archivo}. The prompt for your agent is copied.`) : t(`Guardado en ${archivo}.`, `Saved to ${archivo}.`), 6000);
    refrescar();
  }

  // El agente borra el pedido cuando lo aplicó: la prueba se va y queda el código nuevo.
  const buzon = window.setInterval(async () => {
    if (!enviado) return;
    const r = await fetch(api, { headers: { "x-retoque": clave } }).then((x) => (x.ok ? x.json() : null), () => null);
    if (!r || r.pendiente || !enviado) return;
    const foto = enviado;
    anotarEnviado(null);
    // Se fue la carpeta entera: la limpió el sistema, no el agente. La prueba sigue.
    if (r.perdido) return decir(t("El sistema borró el archivo guardado. Tu prueba sigue acá: volvé a copiarla o guardarla.", "The system removed the saved file. Your trial is still here: copy or save it again."), 8000);
    cambios.lista = cambios.lista.filter((c) => foto[c.id] !== huella(c));
    cambios.pintar();
    decir(t("Tu agente ya lo escribió en el código.", "Your agent already wrote it into the code."));
  }, 2000);
  function deshacer(adelante: boolean) {
    cambios.ir(adelante);
  }
  const verAntes = (si: boolean) => {
    if (cambios.antes === si) return;
    cambios.antes = si;
    raiz.classList.toggle("viendo-antes", si);
    cambios.pintar();
    bAntes.ariaPressed = String(si);
    if (si) decir(t("Así estaba antes. Tocá el ojo o la A para volver a tu prueba.", "This is how it was. Click the eye or press A to go back to your changes."), 3000);
    else pista.classList.remove("va");
  };
  // ————— Teclado, como en Figma
  function tecla(e: KeyboardEvent) {
    const blanco = e.composedPath()[0] as HTMLElement;
    if (e.altKey && e.code === "KeyE") {
      e.preventDefault();
      return prender(!activo);
    }
    if (!activo || raiz.classList.contains("escribiendo") || /^(textarea|select)$/i.test(blanco.tagName) || (blanco.tagName === "INPUT" && sombra.contains(blanco))) return;
    if (!sombra.contains(blanco) && (blanco.isContentEditable || /^(input|textarea|select)$/i.test(blanco.tagName))) return;
    alt = e.altKey;
    const listo = () => {
      e.preventDefault();
      e.stopPropagation();
    };
    if (e.metaKey || e.ctrlKey) {
      if (e.key.toLowerCase() === "z") listo(), deshacer(e.shiftKey);
      else if (e.key === "Enter" && cambios.cuantos()) listo(), verEnvio(true), copiar();
      return;
    }
    const k = e.key.toLowerCase();
    if (k === "v") listo(), usar("editar");
    else if (k === "h") listo(), usar("usar");
    else if (k === "p") listo(), !e.repeat && pausar(!pausa);
    else if (k === "c") listo(), elegido ? panel.querySelectorAll<HTMLElement>(".cabeza button")[1]?.click() : usar("notas");
    else if (k === "a") listo(), !e.repeat && verAntes(!cambios.antes);
    else if (k === "e" && cambios.cuantos()) listo(), verEnvio(!envio.classList.contains("va"));
    else if (k === "s" && envio.classList.contains("va")) listo(), guardar();
    else if (k === "escape") {
      listo();
      if (cerrarColor()) return;
      if (compositor) cerrarNota();
      else if (envio.classList.contains("va")) verEnvio(false);
      else if (elegido) elegir(null);
      else if (herramienta !== "editar") usar("editar");
      else prender(false);
    } else if (elegido && !(blanco instanceof HTMLButtonElement)) {
      const el = elegido;
      if (k === "enter") listo(), e.shiftKey ? subir() : soloTexto(el) ? escribirTexto(el) : bajar();
      else if (k === "tab") listo(), vecino(e.shiftKey ? -1 : 1);
      else if (k === "backspace" || k === "delete") {
        listo();
        cambios.marcar();
        cambios.poner(el, { display: "none" });
        elegir(null);
        decir(t("Lo saqué de la página. Cmd Z lo trae de vuelta.", "Removed it from the page. Cmd Z brings it back."));
      } else if (k.startsWith("arrow")) {
        listo();
        const dx = k === "arrowleft" ? -1 : k === "arrowright" ? 1 : 0;
        const dy = k === "arrowup" ? -1 : k === "arrowdown" ? 1 : 0;
        const f = fila(el);
        cambios.marcar();
        if (f && (f.columna ? dy : dx)) {
          const i = f.lista.indexOf(el);
          const j = i + dx + dy;
          if (j < 0 || j >= f.lista.length) return;
          f.lista.splice(i, 1);
          f.lista.splice(j, 0, el);
          // Lo que vino de otra lista se acomoda cambiándole el lugar, no con un orden nuevo.
          if (el.hasAttribute("data-ed-clon")) {
            const ref = f.lista[j + 1] ?? null;
            return elegir(cambios.mudar(el, f.padre, ref, t(`adentro de ${quienEs(f.padre)}, ${ref ? `antes de ${quienEs(ref)}` : "al final"}`, `inside ${quienEs(f.padre)}, ${ref ? `before ${quienEs(ref)}` : "at the end"}`)) as El);
          }
          ordenar(f.padre, f.lista);
        } else {
          const [x, y] = corrido(el);
          const n = e.shiftKey ? 10 : 1;
          cambios.poner(el, moverA(el, x + dx * n, y + dy * n));
        }
      }
    }
  }
  const suelta = (e: KeyboardEvent) => {
    alt = e.altKey;
  };
  addEventListener("keydown", tecla, true);
  addEventListener("keyup", suelta, true);

  // ————— Cada cuadro: los marcos siguen a la página
  const poner = (m: HTMLElement, r: DOMRect | null) => {
    m.classList.toggle("va", !!r);
    if (!r) return;
    m.style.transform = `translate(${r.left}px, ${r.top}px)`;
    m.style.width = `${r.width}px`;
    m.style.height = `${r.height}px`;
  };

  function zonas(el: El, base: "padding" | "margin") {
    const e = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    const [t, d, b, i] = LADOS.map((l) => parseFloat(e.getPropertyValue(`${base}-${l}`)) || 0);
    const c = base === "padding" ? { x: r.left, y: r.top, w: r.width, h: r.height } : { x: r.left - i, y: r.top - t, w: r.width + i + d, h: r.height + t + b };
    return [[c.x, c.y, c.w, t], [c.x, c.y + c.h - b, c.w, b], [c.x, c.y + t, i, c.h - t - b], [c.x + c.w - d, c.y + t, d, c.h - t - b]]
      .filter(([, , w, alto]) => w > 0 && alto > 0)
      .map(([x, y, w, alto]) => h("div", { clase: "zona", style: `left:${x}px;top:${y}px;width:${w}px;height:${alto}px` }));
  }

  // Con Opción, cuánto hay entre lo elegido y lo que está bajo el cursor.
  function distancias(a: DOMRect, b: DOMRect) {
    const l: HTMLElement[] = [];
    const tira = (x1: number, y1: number, x2: number, y2: number) => {
      const largo = redondo(Math.abs(x2 - x1) + Math.abs(y2 - y1));
      if (largo < 1) return;
      l.push(h("div", { clase: "guia", style: `left:${Math.min(x1, x2)}px;top:${Math.min(y1, y2)}px;width:${Math.abs(x2 - x1) || 1}px;height:${Math.abs(y2 - y1) || 1}px` }, h("span", {}, String(largo))));
    };
    const cx = a.left + a.width / 2;
    const cy = a.top + a.height / 2;
    const dentro = b.left <= a.left && b.right >= a.right && b.top <= a.top && b.bottom >= a.bottom;
    if (dentro) {
      tira(b.left, cy, a.left, cy);
      tira(a.right, cy, b.right, cy);
      tira(cx, b.top, cx, a.top);
      tira(cx, a.bottom, cx, b.bottom);
    } else {
      if (b.left >= a.right) tira(a.right, cy, b.left, cy);
      else if (b.right <= a.left) tira(b.right, cy, a.left, cy);
      if (b.top >= a.bottom) tira(cx, a.bottom, cx, b.top);
      else if (b.bottom <= a.top) tira(cx, b.bottom, cx, a.top);
    }
    return l;
  }

  let cuadro = 0;
  let vuelta = 0;
  let ruta = location.pathname;
  let ventana = innerWidth;
  function seguir() {
    cuadro = alCuadro(seguir);
    if (location.pathname !== ruta) {
      ruta = location.pathname;
      elegir(null);
      cerrarNota();
      setTimeout(() => cambios.pintar(), 400);
    }
    if (ventana !== innerWidth) {
      ventana = innerWidth;
      refrescar();
    }
    if (++vuelta % 30 === 0) cambios.revisar();
    if (elegido && !elegido.isConnected) elegir(null);
    if (pausa && vuelta % 15 === 0) frenar();
    otros = otros.filter((x) => x.isConnected);
    while (tambien.children.length > otros.length) tambien.lastChild!.remove();
    otros.forEach((x, i) => poner((tambien.children[i] as HTMLElement) ?? tambien.appendChild(h("div", { clase: "marco tambien" })), x.getBoundingClientRect()));
    for (const p of enPines) {
      const r = cambios.elemento(p.c)?.getBoundingClientRect();
      p.pin.style.display = r && r.width ? "" : "none";
      if (r) p.pin.style.transform = `translate(${r.left + r.width * p.n.x}px, ${r.top + r.height * p.n.y}px)`;
    }
    if (!activo) return;
    const bajo = encima && encima !== elegido && !ocupado ? encima.getBoundingClientRect() : null;
    poner(marcoEncima, bajo);
    const r = elegido?.getBoundingClientRect() ?? null;
    poner(marco, r);
    if (!elegido || !r) {
      dibujos.replaceChildren();
      hermanos.replaceChildren();
      return;
    }
    // Las manijas de adentro aparecen con el cursor encima: en reposo queda solo el marco.
    marco.classList.toggle("cerca", ocupado || (mano.x > r.left - 10 && mano.x < r.right + 10 && mano.y > r.top - 10 && mano.y < r.bottom + 10));
    const e = getComputedStyle(elegido);
    med.textContent = `${redondo(r.width)} × ${redondo(r.height)}`;
    med.classList.toggle("arriba", r.bottom > innerHeight - 34);
    const rad = Math.min(parseFloat(e.borderTopLeftRadius) || 0, Math.min(r.width, r.height) / 2);
    const en = Math.min(Math.max(rad, 14), Math.min(r.width, r.height) / 2);
    const conRadio = r.width > 56 && r.height > 56 && !(elegido instanceof SVGElement);
    radios.forEach((m, i) => {
      m.style.display = conRadio ? "" : "none";
      m.style.left = i === 0 || i === 3 ? `${en}px` : `${r.width - en}px`;
      m.style.top = i < 2 ? `${en}px` : `${r.height - en}px`;
    });
    barritas.forEach((m, i) => {
      const p = parseFloat(e.getPropertyValue(`padding-${LADOS[i]}`)) || 0;
      const si = p >= 12 && (i % 2 ? r.height : r.width) > 70;
      m.style.display = si ? "" : "none";
      m.style.left = i % 2 ? `${i === 1 ? r.width - p / 2 : p / 2}px` : "50%";
      m.style.top = i % 2 ? "50%" : `${i === 0 ? p / 2 : r.height - p / 2}px`;
    });
    // Las barritas del espacio entre los de adentro.
    const medios: { x: number; y: number; eje: string }[] = [];
    if (/flex|grid/.test(e.display) && (parseFloat(e.columnGap) || parseFloat(e.rowGap))) {
      const hijos = [...elegido.children].filter((x) => !/absolute|fixed/.test(getComputedStyle(x).position)).map((x) => x.getBoundingClientRect()).filter((q) => q.width);
      for (let i = 1; i < hijos.length && medios.length < 6; i++) {
        const [a, b] = [hijos[i - 1], hijos[i]];
        if (b.left - a.right >= 4 && Math.abs(a.top - b.top) < a.height) medios.push({ x: (a.right + b.left) / 2 - r.left, y: (Math.max(a.top, b.top) + Math.min(a.bottom, b.bottom)) / 2 - r.top, eje: "x" });
        else if (b.top - a.bottom >= 4) medios.push({ x: (Math.max(a.left, b.left) + Math.min(a.right, b.right)) / 2 - r.left, y: (a.bottom + b.top) / 2 - r.top, eje: "y" });
      }
    }
    while (huecos.children.length > medios.length) huecos.lastChild!.remove();
    medios.forEach((m, i) => {
      const b = (huecos.children[i] as HTMLElement) ?? huecos.appendChild(h("div", { title: t("Espacio", "Gap") }));
      b.className = `barrita${m.eje === "x" ? " parada" : ""}`;
      b.dataset.mano = `hueco-${m.eje}`;
      b.style.left = `${m.x}px`;
      b.style.top = `${m.y}px`;
    });
    const otro = alt && !ocupado ? (encima && encima !== elegido ? encima : elegido.parentElement) : null;
    med.style.opacity = otro ? "0" : "1";
    dibujos.replaceChildren(...(zona ? zonas(elegido, zona) : []), ...(otro ? distancias(r, otro.getBoundingClientRect()) : []));
    const c = cambios.buscar(elegido);
    const grupo = c?.todos ? iguales(elegido).filter((x) => x !== elegido).slice(0, 40) : [];
    while (hermanos.children.length > grupo.length) hermanos.lastChild!.remove();
    grupo.forEach((x, i) => poner((hermanos.children[i] as HTMLElement) ?? hermanos.appendChild(h("div", { clase: "marco hermano" })), x.getBoundingClientRect()));
  }

  herramientas.inert = true;
  refrescar();
  seguir();

  return () => {
    vigiaTema.disconnect();
    oscuro.removeEventListener("change", ambiente);
    removeEventListener("resize", ambiente);
    clearTimeout(espera);
    cancelAnimationFrame(cuadro);
    clearInterval(buzon);
    clearTimeout(reloj);
    pausar(false);
    removeEventListener("wheel", rueda, true);
    removeEventListener("keydown", tecla, true);
    removeEventListener("keyup", suelta, true);
    cambios.irse();
    quieta.remove();
    flotando.remove();
    vigia.disconnect();
    clearInterval(relojTono);
    clearTimeout(relojFundido);
    sistema.removeEventListener("change", alSistema);
    document.removeEventListener("toggle", otroArriba, true);
    document.removeEventListener("fullscreenchange", alFrente);
    anfitrion.remove();
  };
}
