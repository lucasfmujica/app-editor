// El estilo del editor: una herramienta, no una página. Va como
// Framer: tarjetas negras con un filo de luz arriba, campos
// apenas más claros, íconos de línea fina y el azul de Apple para lo elegido.
// La marca va sola en el botón y apagada. Sin píxeles y sin sombras.
export const estilos = /* css */ `
:host { all: initial; position: fixed; inset: 0; z-index: 2147483647; display: block; width: auto; height: auto; margin: 0; padding: 0; border: 0; background: none; overflow: visible; pointer-events: none; }
* { box-sizing: border-box; margin: 0; padding: 0; }
.ed {
  --negro: #060606; --campo: #171717; --campo-2: #202020; --alto: #2e2e2e; --raya: #1b1b1b; --tinta: #f5f5f5; --gris: #8f8f8f;
  --marca: #0a84ff; --lleno: #0071e3;
  --filo: linear-gradient(#505050, #262626 64px, #202020);
  --tarjeta: linear-gradient(var(--negro), var(--negro)) padding-box, var(--filo) border-box;
  --velo: rgb(255 255 255 / 0.08); --sobre: #121212; --raya-2: #2a2a2a; --riel: #2c2c2c; --punto: #5c5c5c; --punto-2: #777; --hover: #3a3a3a;
  --anillo: rgb(255 255 255 / 0.14); --cuadros: #555 0 25%, #333 0 50%; --principal: #fff; --principal-hover: #dedede; --sobre-principal: #000;
  --perilla: 0 0 0 2px var(--negro);
  --curva: cubic-bezier(0.165, 0.84, 0.44, 1);
  position: fixed; inset: 0; z-index: 2147483647; pointer-events: none;
  color: var(--tinta); color-scheme: dark;
  font: 400 12px/1.35 var(--font-sans, "Helvetica Neue"), "Helvetica Neue", Helvetica, Arial, sans-serif;
  -webkit-font-smoothing: antialiased; user-select: none; -webkit-user-select: none;
}
/* En claro: sigue a la página donde está abierto. Tarjetas
   blancas con un filo gris, campos gris claro y el mismo azul. */
.ed.fundiendo,
.ed.fundiendo * {
  transition: background-color 0.4s ease, color 0.4s ease, border-color 0.4s ease, box-shadow 0.4s ease, fill 0.4s ease, stroke 0.4s ease !important;
}

.ed.claro {
  --negro: #fff; --campo: #f2f2f2; --campo-2: #e9e9e9; --alto: #e4e4e4; --raya: #ececec; --tinta: #111; --gris: #737373;
  --filo: linear-gradient(#dedede, #dedede);
  --velo: rgb(0 0 0 / 0.05); --sobre: #f5f5f5; --raya-2: #e2e2e2; --riel: #dcdcdc; --punto: #b5b5b5; --punto-2: #8a8a8a; --hover: #e0e0e0;
  --anillo: rgb(0 0 0 / 0.12); --cuadros: #e5e5e5 0 25%, #fff 0 50%; --principal: #111; --principal-hover: #333; --sobre-principal: #fff;
  --perilla: 0 0 0 1px #c8c8c8;
  color-scheme: light;
}
button, input, textarea { font: inherit; color: inherit; letter-spacing: inherit; }
button { border: 0; background: none; cursor: pointer; }
:focus-visible { outline: 2px solid var(--marca); outline-offset: 1px; }
svg { display: block; flex: none; }

.capa { position: absolute; inset: 0; pointer-events: none; }
.activo .capa { pointer-events: auto; cursor: default; }
.activo.notas .capa { cursor: crosshair; }
.escribiendo .capa, .escribiendo .elegido > * { pointer-events: none !important; }

/* Lo marcado sobre la página */
.marco { position: absolute; left: 0; top: 0; pointer-events: none; opacity: 0; }
.marco.va { opacity: 1; }
.encima { outline: 1px solid var(--marca); outline-offset: -1px; border-radius: 2px; background: color-mix(in srgb, var(--marca) 10%, transparent); }
.tambien { outline: 1.5px solid var(--marca); outline-offset: -0.5px; }
.usando .capa { pointer-events: none !important; }
.viendo-antes .pin { display: none; }
.hermano { outline: 1px dashed color-mix(in srgb, var(--marca) 65%, transparent); outline-offset: -1px; }
.elegido { outline: 1.5px solid var(--marca); outline-offset: -0.5px; }
.medida {
  position: absolute; left: 50%; top: calc(100% + 8px); translate: -50% 0; padding: 2px 6px; border-radius: 5px;
  background: var(--lleno); color: #fff; font-weight: 500; font-size: 11px; white-space: nowrap;
}
.medida.arriba { top: auto; bottom: 8px; }
[data-mano] { position: absolute; pointer-events: auto; }
[data-mano="n"], [data-mano="s"] { left: 6px; right: 6px; height: 8px; cursor: ns-resize; }
[data-mano="e"], [data-mano="w"] { top: 6px; bottom: 6px; width: 8px; cursor: ew-resize; }
[data-mano="n"] { top: -5px; } [data-mano="s"] { bottom: -5px; } [data-mano="w"] { left: -5px; } [data-mano="e"] { right: -5px; }
.esquina { touch-action: none; width: 16px; height: 16px; display: grid; place-items: center; }
.esquina::before { content: ""; width: 7px; height: 7px; border-radius: 1.5px; background: #fff; box-shadow: 0 0 0 1px var(--marca); }
[data-mano="nw"] { left: -8px; top: -8px; cursor: nwse-resize; } [data-mano="se"] { right: -8px; bottom: -8px; cursor: nwse-resize; }
[data-mano="ne"] { right: -8px; top: -8px; cursor: nesw-resize; } [data-mano="sw"] { left: -8px; bottom: -8px; cursor: nesw-resize; }
.radio { width: 18px; height: 18px; margin: -9px; display: grid; place-items: center; cursor: pointer; }
.radio::before { content: ""; width: 7px; height: 7px; border-radius: 50%; background: #fff; box-shadow: 0 0 0 1px var(--marca); }
.radio, .barrita { opacity: 0; transition: opacity 0.2s; }
.cerca .radio, .cerca .barrita { opacity: 1; }
.barrita { display: grid; place-items: center; width: 28px; height: 14px; translate: -50% -50%; cursor: ns-resize; }
.barrita::before { content: ""; width: 16px; height: 3px; border-radius: 2px; background: var(--marca); transition: width 0.2s var(--curva), height 0.2s var(--curva); }
.barrita:hover::before { width: 22px; }
.barrita.parada { width: 14px; height: 28px; cursor: ew-resize; }
.barrita.parada::before { width: 3px; height: 16px; }
.barrita.parada:hover::before { width: 3px; height: 22px; }
.zona { position: absolute; background: color-mix(in srgb, var(--marca) 20%, transparent); }
.guia { position: absolute; background: var(--marca); }
.guia span { position: absolute; left: 50%; top: 50%; translate: -50% -50%; padding: 1px 5px; border-radius: 4px; background: var(--lleno); color: #fff; font-size: 11px; font-weight: 500; }
.destino { position: absolute; background: var(--marca); border-radius: 2px; }
.lazo { position: absolute; border: 1px solid var(--marca); background: color-mix(in srgb, var(--marca) 10%, transparent); }
.cae { position: absolute; outline: 1.5px solid var(--marca); outline-offset: -1px; background: color-mix(in srgb, var(--marca) 8%, transparent); border-radius: 3px; }
.izq .barra { right: auto; left: 20px; flex-direction: row-reverse; }
.izq .herramientas { padding-left: 0; padding-right: 6px; }
.arriba .barra { bottom: auto; top: 20px; }
.izq .flota { right: auto; left: 20px; }
.arriba .flota { bottom: auto; top: 76px; }
.izq .color { right: auto; left: calc(100% + 8px); }

.pin {
  position: absolute; left: 0; top: 0; margin: -13px 0 0 -13px; width: 26px; height: 26px; border-radius: 50%;
  display: grid; place-items: center; background: var(--marca); color: #fff; font-weight: 600; font-size: 12px; pointer-events: auto;
  cursor: pointer; animation: entra 0.35s var(--curva);
}
.pin .dice { position: absolute; left: calc(100% + 8px); top: -4px; width: max-content; max-width: 240px; padding: 7px 11px; border: 1px solid transparent; border-radius: 12px;
  background: var(--tarjeta); color: var(--tinta); font-weight: 400; line-height: 1.4; text-align: left; opacity: 0; visibility: hidden; translate: -4px 0; pointer-events: none;
  transition: opacity 0.2s var(--curva), translate 0.2s var(--curva), visibility 0.2s; }
.pin:hover .dice, .pin:focus-visible .dice { opacity: 1; visibility: visible; translate: none; }
@keyframes entra { from { scale: 0.6; opacity: 0; } }

.moviendo [data-mano] { display: none !important; }

/* Lo que flota */
.panel, .nota, .color, .envio {
  pointer-events: auto; background: var(--tarjeta); border: 1px solid transparent; border-radius: 16px;
}
.flota { position: absolute; right: 20px; bottom: 76px; width: 256px; opacity: 0; visibility: hidden; transform: translateY(8px);
  transition: opacity 0.3s var(--curva), transform 0.3s var(--curva), visibility 0.3s; }
.flota.va { opacity: 1; visibility: visible; transform: none; }
.panel, .envio { display: flex; flex-direction: column; max-height: calc(100vh - 96px); }
.flota:not(.va), .flota:not(.va) * { pointer-events: none; }

.cabeza { display: flex; align-items: center; gap: 2px; padding: 9px 8px 5px 14px; cursor: grab; touch-action: none; }
.cabeza:active { cursor: grabbing; }
.cabeza b { font-weight: 500; font-size: 13px; white-space: nowrap; }
.cabeza span { flex: 1; min-width: 0; margin-left: 6px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--gris); }
.cuerpo { padding: 6px 12px 14px 14px; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: none; display: grid; grid-template-columns: minmax(0, 1fr); gap: 6px; }
.cuerpo hr { border: 0; height: 1px; margin: 7px -12px 7px -14px; background: var(--raya); }
.fila { display: flex; align-items: center; gap: 6px; min-height: 28px; }
.rotulo { flex: none; width: 66px; text-align: left; color: var(--gris); cursor: default; transition: color 0.2s; }
.rotulo.tocado { color: var(--tinta); cursor: pointer; }
.rotulo.tocado::after { content: ""; display: inline-block; width: 5px; height: 5px; border-radius: 50%; margin-left: 6px; vertical-align: 1px; background: var(--marca); }
.rotulo.tocado:hover { text-decoration: line-through; }
.par { flex: 1; min-width: 0; display: flex; gap: 6px; }

.campo { flex: 1; min-width: 0; display: flex; align-items: center; height: 28px; padding: 0 8px; border-radius: 8px; background: var(--campo);
  box-shadow: inset 0 0 0 1px transparent; cursor: ew-resize; transition: background-color 0.2s, box-shadow 0.2s; touch-action: pan-y; }
.campo:hover { background: var(--campo-2); }
.campo:focus-within { box-shadow: inset 0 0 0 1px var(--marca); cursor: text; }
.campo input { width: 100%; min-width: 0; border: 0; outline: 0; background: none; cursor: inherit; }
.campo.mixto .pre { display: none; }
.campo .pre { flex: none; min-width: 14px; margin-right: 6px; color: var(--gris); }
.campo .pre svg { width: 14px; height: 14px; }
.riel ~ .campo { flex: 0 0 48px; }
.muestra { cursor: text; padding-left: 5px; gap: 7px; }
.muestra + .campo { flex: 0 0 44px; }
.tinte { flex: none; width: 18px; height: 18px; border-radius: 5px; overflow: hidden; background: repeating-conic-gradient(var(--cuadros)) 0 0 / 10px 10px; box-shadow: 0 0 0 1px var(--anillo); }
.tinte i { display: block; width: 100%; height: 100%; }

.riel { flex: 1; min-width: 0; height: 20px; appearance: none; background: none; cursor: pointer; --v: 0%; }
.riel::-webkit-slider-runnable-track { height: 3px; border-radius: 2px; background: linear-gradient(to right, var(--tinta) var(--v), var(--riel) var(--v)); }
.riel::-webkit-slider-thumb { appearance: none; width: 12px; height: 12px; margin-top: -4.5px; border-radius: 50%; background: #fff; box-shadow: var(--perilla); }
.riel::-moz-range-track { height: 3px; border-radius: 2px; background: linear-gradient(to right, var(--tinta) var(--v), var(--riel) var(--v)); }
.riel::-moz-range-thumb { width: 14px; height: 14px; border: 0; border-radius: 50%; background: #fff; box-shadow: var(--perilla); }
.riel.tono::-webkit-slider-runnable-track { background: linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00); }
.riel.tono::-moz-range-track { background: linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00); }

.opciones { position: relative; flex: 1; display: grid; grid-template-columns: repeat(var(--n), 1fr); height: 28px; padding: 2px; border-radius: 8px; background: var(--campo); }
.opciones i { position: absolute; left: 2px; top: 2px; bottom: 2px; width: calc((100% - 4px) / var(--n)); border-radius: 6px; background: var(--alto); transition: translate 0.35s var(--curva), opacity 0.2s; }
.opciones button { position: relative; display: grid; place-items: center; border-radius: 6px; color: var(--gris); transition: color 0.2s; }
.opciones button:hover, .opciones [aria-pressed="true"] { color: var(--tinta); }
.opciones button:disabled { opacity: 0.4; pointer-events: none; }

.matriz { display: grid; grid-template: repeat(3, 1fr) / repeat(3, 1fr); flex: 1; height: 60px; padding: 4px; border-radius: 8px; background: var(--campo); }
.matriz button { display: grid; place-items: center; border-radius: 5px; }
.matriz button::before { content: ""; width: 3px; height: 3px; border-radius: 2px; background: var(--punto); transition: width 0.2s var(--curva), height 0.2s var(--curva), background-color 0.2s; }
.matriz button:hover::before { width: 8px; height: 8px; background: var(--punto-2); }
.matriz [aria-pressed="true"]::before { width: 10px; height: 10px; background: var(--tinta) !important; }

.cuatro { display: grid; grid-template-rows: 0fr; opacity: 0; visibility: hidden; transition: grid-template-rows 0.35s var(--curva), opacity 0.3s, visibility 0.3s; }
.cuatro.va { grid-template-rows: 1fr; opacity: 1; visibility: visible; }
.cuatro > div { overflow: hidden; min-height: 0; display: grid; grid-template-columns: 1fr 1fr; gap: 6px; padding-left: 72px; }
.cuatro.va > div { padding-top: 6px; padding-right: 34px; }

.usados { position: absolute; right: calc(100% + 8px); z-index: 2; display: flex; align-items: center; gap: 4px; width: max-content; padding: 6px 7px 6px 11px; border-radius: 12px; background: var(--tarjeta); border: 1px solid transparent; opacity: 0; translate: 6px 0; pointer-events: none; transition: opacity 0.2s, translate 0.3s var(--curva); }
.usados.der { right: auto; left: calc(100% + 8px); translate: -6px 0; }
.usados.va { opacity: 1; translate: 0 0; pointer-events: auto; }
.usados span { flex: none; margin-right: 5px; font-size: 11px; color: var(--gris); }
.usados button { height: 22px; min-width: 22px; padding: 0 5px; border-radius: 6px; background: var(--campo); font-size: 11px; transition: background-color 0.2s; }
.usados button:hover { background: var(--hover); }
.toques { gap: 2px; }
.toques button { transition: color 0.2s, background-color 0.2s; }
.toques [aria-pressed="true"] { background: var(--alto); }

.icono { display: grid; place-items: center; flex: none; width: 34px; height: 34px; border-radius: 10px; color: var(--gris); transition: color 0.2s, background-color 0.2s; }
.icono.chico { width: 26px; height: 26px; border-radius: 7px; }
.icono.chico svg { width: 14px; height: 14px; }
.icono:hover { color: var(--tinta); background: var(--velo); }
.icono:disabled { opacity: 0.35; pointer-events: none; }
.icono[aria-expanded="true"] { color: var(--tinta); }

.color { position: absolute; right: calc(100% + 8px); width: 220px; padding: 10px; display: grid; gap: 10px; opacity: 0; transform: translateX(6px); transition: opacity 0.25s var(--curva), transform 0.25s var(--curva); cursor: default; }
.color.derecha { right: auto; left: calc(100% + 8px); }
.color.va { opacity: 1; transform: none; }
.plano { position: relative; height: 140px; border-radius: 8px; cursor: crosshair; touch-action: none; }
.plano i { position: absolute; width: 14px; height: 14px; margin: -7px; border-radius: 50%; border: 2px solid #fff; box-shadow: 0 0 0 1px #000; }
.rieles { display: flex; align-items: center; gap: 6px; }
.rieles > div { flex: 1; display: grid; }
.rieles .riel { width: 100%; }
span.chico { font-size: 11px; color: var(--gris); }
.paleta { display: grid; grid-template-columns: repeat(8, 1fr); gap: 5px; margin-top: -4px; }
.paleta button { aspect-ratio: 1; border-radius: 5px; box-shadow: inset 0 0 0 1px var(--anillo); transition: scale 0.2s var(--curva); }
.paleta button:hover { scale: 1.12; }

/* La nota */
.nota { position: absolute; width: 280px; opacity: 0; transform: translateY(4px); transition: opacity 0.25s var(--curva), transform 0.25s var(--curva); }
.nota.va { opacity: 1; transform: none; }
.quien { display: flex; align-items: center; gap: 2px; padding: 7px 7px 0 14px; }
.quien b { flex: none; font-weight: 500; }
.quien span { flex: 1; min-width: 0; margin-left: 5px; color: var(--gris); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.nota textarea { display: block; width: 100%; min-height: 38px; padding: 8px 14px 10px; border: 0; outline: 0; resize: none; background: none; font-size: 14px; line-height: 1.43; scrollbar-width: none; user-select: text; -webkit-user-select: text; caret-color: var(--marca); }
/* La selección hereda el color de la página (en negro no se veía): la del editor es su azul. */
::selection { background: color-mix(in srgb, var(--marca) 45%, transparent); color: inherit; }
.nota textarea::placeholder { color: #7c7c7c; }
.nota .pie { display: flex; align-items: center; justify-content: flex-end; gap: 8px; padding: 0 8px 8px; }
.mandar { display: grid; place-items: center; flex: none; width: 28px; height: 28px; border-radius: 50%; background: var(--lleno); color: #fff; transition: background-color 0.2s, color 0.2s, scale 0.15s; }
.mandar:hover { background: var(--marca); }
.mandar:active { scale: 0.94; }
.mandar:disabled { background: var(--campo-2); color: #6a6a6a; pointer-events: none; }
.boton { display: inline-flex; align-items: center; justify-content: center; height: 32px; padding: 0 12px; border-radius: 9px; background: var(--campo); font-weight: 500; white-space: nowrap; transition: background-color 0.2s, opacity 0.2s, transform 0.15s; }
.boton:hover { background: var(--alto); }
.boton:active { transform: scale(0.97); }
.boton.solo { width: 32px; padding: 0; }
.boton.hecho { color: var(--marca); }
.boton.claro { background: var(--principal); color: var(--sobre-principal); }
.boton.claro:hover { background: var(--principal-hover); }
.boton:disabled { opacity: 0.4; pointer-events: none; }

/* Lo que sale para el agente */
.lista { overflow-y: auto; scrollbar-width: none; overscroll-behavior: contain; padding: 0 6px 6px; max-height: 46vh; }
.item { display: grid; grid-template-columns: minmax(0, 1fr); gap: 4px; width: 100%; padding: 8px; border-radius: 10px; text-align: left; transition: background-color 0.2s; }
.caja:hover .item { background: var(--sobre); }
.item b { font-weight: 500; padding-right: 26px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.item b span { font-weight: 400; color: var(--gris); }
.linea { display: flex; justify-content: space-between; gap: 12px; color: var(--gris); }
.linea > span { flex: none; }
.linea em { min-width: 0; font-style: normal; color: var(--tinta); text-align: right; overflow-wrap: anywhere; }
.linea s { margin-right: 7px; color: #7c7c7c; }
.dicho { position: relative; padding-left: 12px; line-height: 1.45; overflow-wrap: anywhere; }
.dicho::before { content: ""; position: absolute; left: 0; top: 3px; bottom: 3px; width: 2px; border-radius: 1px; background: var(--marca); }
.caja { position: relative; }
.caja .icono { position: absolute; right: 4px; top: 4px; opacity: 0; transition: opacity 0.2s, color 0.2s, background-color 0.2s; }
.caja:hover .icono, .caja .icono:focus-visible { opacity: 1; }
/* Con el dedo no hay hover: descartar está siempre a la vista y se toca en 44 px. */
@media (hover: none), (any-pointer: coarse) {
  .caja .icono { right: 0; top: 0; width: 44px; height: 44px; opacity: 1; }
  .caja .item { min-height: 44px; padding-right: 44px; }
  .caja .item b { padding-right: 0; }
}
.envio .pie { display: grid; grid-template-columns: minmax(0, 1fr); gap: 10px; padding: 11px 12px 12px 14px; border-top: 1px solid var(--raya); }
.envio .pie > .acciones { display: flex; gap: 6px; margin-left: -2px; }
.envio .pie .claro { flex: 1; }
.envio .pie p { display: flex; align-items: center; gap: 7px; color: var(--gris); line-height: 1.4; overflow-wrap: anywhere; }
.envio .pie p i { flex: none; }
.boton i { display: flex; gap: 4px; margin-right: 8px; }
.envio .pie p i { color: var(--marca); }

/* La barra: cerrada es un círculo, abierta es una pastilla */
.barra { position: absolute; right: 20px; bottom: 20px; display: flex; align-items: center; justify-content: flex-end; height: 44px; max-width: 44px; overflow: hidden; pointer-events: auto;
  border-radius: 22px; background: var(--tarjeta); border: 1px solid transparent; transition: max-width 0.5s var(--curva), border-radius 0.5s var(--curva); }
.activo .barra { max-width: min(560px, calc(100vw - 40px)); border-radius: 15px; }
/* La marca, apagada para que no moleste. Abre y cierra en el mismo lugar, a la derecha; abierta, con el cursor encima es la cruz. */
.abrir { position: relative; flex: none; width: 42px; height: 42px; color: var(--tinta); touch-action: none; }
.abrir svg { position: absolute; inset: 0; margin: auto; transition: opacity 0.25s, rotate 0.4s var(--curva), scale 0.4s var(--curva); }
.abrir svg:last-child, .activo .abrir:is(:hover, :focus-visible) svg:first-child { opacity: 0; scale: 0.6; rotate: -45deg; }
.activo .abrir:is(:hover, :focus-visible) svg:last-child { opacity: 1; scale: 1; rotate: 0deg; }
.herramientas { display: flex; align-items: center; gap: 2px; padding-left: 6px; opacity: 0; visibility: hidden; transition: opacity 0.3s var(--curva), visibility 0.3s; }
.activo .herramientas { opacity: 1; visibility: visible; }
.herramientas [aria-pressed="true"] { color: var(--tinta); background: var(--alto); }
.herramientas .azul[aria-pressed="true"] { color: var(--marca); background: color-mix(in srgb, var(--marca) 20%, transparent); }
.herramientas s { flex: none; width: 1px; height: 16px; margin: 0 5px; background: var(--raya-2); transition: width 0.35s var(--curva), margin 0.35s var(--curva), opacity 0.25s; }
.herramientas s.nada { width: 0; margin: 0 2px 0 0; opacity: 0; }
.enviar { height: 30px; padding: 0 11px; max-width: 130px; overflow: hidden; white-space: nowrap; transition: max-width 0.35s var(--curva), padding 0.35s var(--curva), opacity 0.25s, visibility 0.35s; }
.enviar.nada { max-width: 0; padding: 0; opacity: 0; visibility: hidden; }
.enviar span:not(:empty) { margin-left: 5px; color: #6b6b6b; }

.pista { position: absolute; left: 50%; bottom: 76px; translate: -50% 0; width: max-content; max-width: min(440px, calc(100vw - 40px)); overflow-wrap: anywhere; padding: 9px 13px; border-radius: 14px; background: var(--tarjeta); border: 1px solid transparent; color: var(--tinta);
  opacity: 0; transform: translateY(6px); transition: opacity 0.3s var(--curva), transform 0.3s var(--curva); }
.pista.va { opacity: 1; transform: none; }
.tip { position: absolute; left: 0; top: 0; translate: 0 -100%; display: flex; align-items: center; gap: 4px; padding: 5px 6px 5px 9px; border: 1px solid transparent; border-radius: 9px; background: var(--tarjeta);
  white-space: nowrap; pointer-events: none; opacity: 0; visibility: hidden; transition: opacity 0.15s, visibility 0.15s; }
.tip.va { opacity: 1; visibility: visible; transition-delay: 0.35s; }
.tip kbd { min-width: 18px; padding: 1px 4px; margin-left: 2px; border-radius: 5px; background: var(--campo-2); color: var(--gris); font: inherit; font-size: 11px; text-align: center; }
.tip kbd:first-of-type { margin-left: 5px; }
/* En un teléfono, la barra entra entera, el aviso va arriba y el panel deja ver la página. */
@media (max-width: 480px) {
  .herramientas { min-width: 0; overflow-x: auto; scrollbar-width: none; }
  .herramientas s, .herramientas .ancha { display: none; }
  .pista { top: 16px; bottom: auto; }
  .panel, .envio { max-height: 48vh; }
}
@media (prefers-reduced-motion: reduce) { *, *::before, *::after { transition-duration: 0.01ms !important; animation: none !important; } }
`;
