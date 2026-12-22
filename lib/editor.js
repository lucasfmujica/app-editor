// `retoque [puerto o url]`: el editor visual sobre el servidor de desarrollo de
// cualquier proyecto, sin tocar su código. Un proxy local reenvía todo al servidor de desarrollo
// (WebSocket del HMR incluido) y en cada HTML agrega el editor. Bajo /__retoque sirve el
// editor (lib/editor/editor.js), el buzón (lib/buzon.mjs) y los datos del proyecto (lib/proyecto.mjs).
// El editor nunca edita código: arma un pedido y el agente de la persona lo escribe.
import { readFile, realpath } from 'node:fs/promises';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import tls from 'node:tls';
import zlib from 'node:zlib';
import { abrirNavegador } from './navegador.js';
import { borrar, clave, dejar, estado, MAXIMO, permitido, ruta as rutaDelPedido } from './buzon.mjs';
import { proyecto } from './proyecto.mjs';

const PREFIJO = '/__retoque';
// Con async: React (Next y compañía) saltea al hidratar un <script async src> que no es suyo, y
// la página no se queja de que el <head> no coincide.
// Antes va cuadro.js, que corre ya mismo: GSAP y Lenis se guardan requestAnimationFrame al cargar, y
// para poder pausarlos el interruptor tiene que estar puesto desde el principio. Se saca solo del HTML.
const ETIQUETA = `<script src="${PREFIJO}/cuadro.js"></script><script type="module" async src="${PREFIJO}/editor.js"></script>`;
const PUERTO = 4747;
// Los de Next, Vite, Astro, Create React App, Angular, Remix, Gatsby, Parcel, Live Server,
// Django, Rails y compañía, en ese orden. El 5000 y el 7000 no: en la Mac son de AirPlay.
const COMUNES = [3000, 5173, 4321, 8080, 3001, 4200, 8000, 5174, 3002, 4000, 8081, 1234, 5500, 8888, 9000, 3003, 5175, 4173];
const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\]|::1)$/;

// ————— Encontrar el servidor de desarrollo

// Responde algo en esa dirección? Con `html`, solo si contesta una página.
function responde({ protocolo, ip, puerto }, html) {
  return new Promise(ok => {
    const mod = protocolo === 'https:' ? https : http;
    const r = mod.request({ host: ip, port: puerto, path: '/', method: 'GET', headers: { host: `localhost:${puerto}`, accept: 'text/html' }, timeout: 1500, rejectUnauthorized: false }, res => {
      res.resume();
      ok(!html || /html/i.test(res.headers['content-type'] || ''));
    });
    r.on('timeout', () => r.destroy());
    r.on('error', () => ok(false));
    r.end();
  });
}

// localhost puede estar en IPv4 o en IPv6 según el sistema y la herramienta (Vite, por
// ejemplo, escucha donde lo resuelva el sistema): se prueban las dos y queda la que contesta.
async function enEstePuerto(protocolo, host, puerto, html) {
  const ips = LOCAL.test(host) ? ['127.0.0.1', '::1'] : [host];
  for (const ip of ips) if (await responde({ protocolo, ip, puerto }, html)) return { protocolo, ip, puerto, host: LOCAL.test(host) ? 'localhost' : host };
  return null;
}

async function encontrar(pedido) {
  if (pedido) {
    let u;
    try {
      u = /^\d+$/.test(pedido) ? new URL(`http://localhost:${pedido}`) : new URL(/^https?:\/\//i.test(pedido) ? pedido : `http://${pedido}`);
    } catch {
      return { error: `No entiendo "${pedido}": pasá un puerto (3000) o una dirección (http://localhost:3000).` };
    }
    const puerto = Number(u.port) || (u.protocol === 'https:' ? 443 : 80);
    const d = await enEstePuerto(u.protocol, u.hostname.replace(/^\[|\]$/g, ''), puerto, false);
    return d ? { ...d, camino: u.pathname + u.search } : { error: `Nada responde en ${u.origin}. ¿Está corriendo tu servidor de desarrollo (npm run dev)?` };
  }
  const probados = await Promise.all(COMUNES.map(p => enEstePuerto('http:', 'localhost', p, true)));
  const d = probados.find(Boolean);
  return d ? { ...d, camino: '/' } : { error: `No encontré ningún servidor de desarrollo en localhost (probé ${COMUNES.join(', ')}).\nArrancalo (npm run dev) y volvé a correr esto, o decime dónde está: retoque 3000` };
}

// ————— El proxy

const origenDe = d => `${d.protocolo}//${d.host.includes(':') ? `[${d.host}]` : d.host}:${d.puerto}`;

// Lo que el navegador manda al proxy. Si el servidor de desarrollo está en localhost, va tal
// cual: Vite, Next, webpack, Django y Rails aceptan localhost en cualquier puerto, y así lo que
// la página arma con el Host (enlaces, redirecciones, server actions) sigue en el proxy. Si
// tiene otro nombre (miapp.test), Host, Origin y Referer pasan a ser los suyos, para que no lo
// rechace.
function cabecerasHacia(req, destino, propio) {
  if (destino.host === 'localhost') return { ...req.headers };
  const c = { ...req.headers, host: `${destino.host.includes(':') ? `[${destino.host}]` : destino.host}:${destino.puerto}` };
  const ajeno = origenDe(destino);
  for (const k of ['origin', 'referer']) if (typeof c[k] === 'string' && c[k].startsWith(propio)) c[k] = ajeno + c[k].slice(propio.length);
  return c;
}

// Las direcciones que el servidor de desarrollo devuelve a sí mismo, de vuelta al proxy.
function haciaPropio(valor, destino, propio) {
  if (typeof valor !== 'string') return valor;
  const puerto = destino.puerto;
  return valor.replace(new RegExp(`^${destino.protocolo}//(localhost|127\\.0\\.0\\.1|\\[::1\\]):${puerto}(?=/|$)`, 'i'), propio);
}

// Mientras hay pausa, los cuadros que pide la página esperan en una cola; `pedir` es el de siempre, para el editor.
const CUADRO = `(() => {
  document.currentScript.remove();
  const pedir = requestAnimationFrame.bind(window), cancelar = cancelAnimationFrame.bind(window), cola = new Map();
  let quieto = false, n = 0;
  const correr = (i) => pedir((t) => { const f = cola.get(i); if (cola.delete(i)) f(t); });
  window.requestAnimationFrame = (f) => quieto ? (cola.set(--n, f), n) : pedir(f);
  window.cancelAnimationFrame = (i) => { cola.delete(i) || cancelar(i); };
  window.__retoqueCuadro = { pedir, pausar(si) { quieto = si; if (!si) [...cola.keys()].forEach(correr); } };
})();`;

// Mete el editor en el <head> sin esperar el resto de la página (Next y otros mandan el HTML de
// a trozos). Lee en latin1 para no tocar ningún byte del documento, sea cual sea su codificación.
// De paso saca una Content-Security-Policy puesta con <meta>, que bloquearía el editor.
function inyectar(entrada, salida) {
  let previo = '';
  let listo = false;
  const soltar = final => {
    const fin = previo.search(/<\/head\s*>|<body\b/i);
    if (!final && fin < 0 && previo.length < 65536) return;
    let t = previo.replace(/<meta\b[^>]*http-equiv\s*=\s*["']?content-security-policy[^>]*>/gi, '');
    const lugares = [/<head\b[^>]*>/i, /<body\b[^>]*>/i, /<html\b[^>]*>/i, /<!doctype[^>]*>/i];
    // Un pedazo de HTML sin <head>, <body> ni <html> (htmx y compañía) queda como vino.
    const m = lugares.map(r => r.exec(t)).find(Boolean);
    if (m) t = t.slice(0, m.index + m[0].length) + ETIQUETA + t.slice(m.index + m[0].length);
    salida.write(Buffer.from(t, 'latin1'));
    previo = '';
    listo = true;
  };
  entrada.on('data', trozo => {
    if (listo) return salida.write(trozo);
    previo += trozo.toString('latin1');
    soltar(false);
  });
  entrada.on('end', () => {
    if (!listo && previo) soltar(true);
    salida.end();
  });
  entrada.on('error', () => salida.destroy());
}

function reenviar(req, res, destino, propio) {
  const cabeceras = cabecerasHacia(req, destino, propio);
  const pagina = req.headers['sec-fetch-dest'] === 'document' || /text\/html/i.test(req.headers.accept || '');
  if (pagina) {
    // El HTML, sin comprimir y sin caché condicional: siempre llega entero para meterle el editor.
    cabeceras['accept-encoding'] = 'identity';
    delete cabeceras['if-none-match'];
    delete cabeceras['if-modified-since'];
  }
  const mod = destino.protocolo === 'https:' ? https : http;
  const ida = mod.request({ host: destino.ip, port: destino.puerto, method: req.method, path: req.url, headers: cabeceras, servername: net.isIP(destino.host) ? undefined : destino.host, rejectUnauthorized: false }, vuelta => {
    const h = { ...vuelta.headers };
    if (h.location) h.location = haciaPropio(h.location, destino, propio);
    const conCuerpo = req.method !== 'HEAD' && vuelta.statusCode !== 204 && vuelta.statusCode !== 304;
    const html = conCuerpo && /text\/html/i.test(h['content-type'] || '');
    const codificacion = String(h['content-encoding'] || 'identity').toLowerCase();
    const descomprimir = { gzip: zlib.createGunzip, 'x-gzip': zlib.createGunzip, deflate: zlib.createInflate, br: zlib.createBrotliDecompress, identity: null }[codificacion];
    if (!html || descomprimir === undefined) {
      res.writeHead(vuelta.statusCode, vuelta.statusMessage, h);
      return vuelta.pipe(res);
    }
    for (const k of ['content-length', 'content-encoding', 'content-security-policy', 'content-security-policy-report-only', 'etag', 'last-modified']) delete h[k];
    h['cache-control'] = 'no-store';
    res.writeHead(vuelta.statusCode, vuelta.statusMessage, h);
    const cuerpo = descomprimir ? vuelta.pipe(descomprimir()) : vuelta;
    inyectar(cuerpo, res);
  });
  // Si el navegador se fue, el servidor de desarrollo no sigue trabajando para nadie (streams, SSE).
  res.on('close', () => res.writableFinished || ida.destroy());
  ida.on('error', e => {
    if (res.headersSent || res.destroyed) return res.destroy();
    res.writeHead(502, { 'content-type': 'text/plain; charset=utf-8' });
    res.end(`Retoque no llega a tu servidor de desarrollo (${origenDe(destino)}): ${e.code || e.message}`);
  });
  req.pipe(ida);
}

function leerCuerpo(req) {
  return new Promise((ok, mal) => {
    const trozos = [];
    let largo = 0;
    req.on('data', t => {
      largo += t.length;
      if (largo > MAXIMO * 4) {
        mal(new Error('demasiado grande'));
        req.destroy();
      } else trozos.push(t);
    });
    req.on('end', () => ok(Buffer.concat(trozos).toString('utf8')));
    req.on('error', mal);
  });
}

const responder = (res, estado, cuerpo, tipo = 'application/json') => {
  res.writeHead(estado, { 'content-type': tipo, 'cache-control': 'no-store' });
  res.end(cuerpo);
};

let editorJs = null;

async function propio(req, res, raiz) {
  if (!permitido({ metodo: req.method || 'GET', host: req.headers.host, origen: req.headers.origin, sitio: req.headers['sec-fetch-site'] })) return responder(res, 404, '');
  const ruta = new URL(req.url || '/', 'http://x').pathname;
  // Una pestaña vieja, de otro proyecto que usó este mismo puerto: ni guarda acá ni lee este estado.
  const suya = req.headers['x-retoque'];
  if (suya !== undefined && suya !== (await clave(raiz))) return responder(res, 409, '');
  if (ruta === PREFIJO || ruta === `${PREFIJO}/`) {
    if (req.method === 'GET') return responder(res, 200, JSON.stringify(await estado(raiz)));
    if (req.method === 'POST') {
      const texto = await leerCuerpo(req).catch(() => '');
      const archivo = await dejar(raiz, texto);
      if (!archivo) return responder(res, 400, '');
      console.log(`Pedido guardado en ${archivo}: pedile a tu agente que lo aplique.`);
      return responder(res, 200, JSON.stringify({ archivo }));
    }
    if (req.method === 'DELETE') {
      await borrar(raiz);
      return responder(res, 200, JSON.stringify(await estado(raiz)));
    }
    return responder(res, 405, '');
  }
  if (ruta === `${PREFIJO}/proyecto`) {
    if (req.method !== 'GET') return responder(res, 405, '');
    return responder(res, 200, JSON.stringify(await proyecto(raiz)));
  }
  if (ruta === `${PREFIJO}/cuadro.js`) return responder(res, 200, CUADRO, 'text/javascript; charset=utf-8');
  if (ruta === `${PREFIJO}/editor.js`) {
    editorJs ??= await readFile(new URL('./editor/editor.js', import.meta.url));
    return responder(res, 200, `window.__retoqueClave=${JSON.stringify(await clave(raiz))};${editorJs}`, 'text/javascript; charset=utf-8');
  }
  return responder(res, 404, '');
}

// El WebSocket del HMR (Vite, Next, webpack…): se reenvía tal cual, con Host y Origin del destino.
function tunel(req, socket, cabeza, destino, propio) {
  const cabeceras = cabecerasHacia(req, destino, propio);
  const otro = destino.protocolo === 'https:'
    ? tls.connect({ host: destino.ip, port: destino.puerto, servername: net.isIP(destino.host) ? undefined : destino.host, rejectUnauthorized: false })
    : net.connect({ host: destino.ip, port: destino.puerto });
  const cortar = () => {
    socket.destroy();
    otro.destroy();
  };
  otro.once(destino.protocolo === 'https:' ? 'secureConnect' : 'connect', () => {
    const lineas = [`${req.method} ${req.url} HTTP/${req.httpVersion}`];
    for (let i = 0; i < req.rawHeaders.length; i += 2) {
      const k = req.rawHeaders[i];
      const bajo = k.toLowerCase();
      lineas.push(`${k}: ${bajo in cabeceras && ['host', 'origin', 'referer'].includes(bajo) ? cabeceras[bajo] : req.rawHeaders[i + 1]}`);
    }
    otro.write(`${lineas.join('\r\n')}\r\n\r\n`);
    if (cabeza?.length) otro.write(cabeza);
    otro.pipe(socket);
    socket.pipe(otro);
  });
  otro.on('error', cortar);
  socket.on('error', cortar);
  otro.on('close', () => socket.destroy());
  socket.on('close', () => otro.destroy());
}

// Un puerto libre desde el 4747: libre en 127.0.0.1 y sin nadie en [::1], para que
// http://localhost:<puerto> llegue a este proxy y no a otro programa.
function ocupadoEnIpv6(puerto) {
  return new Promise(ok => {
    const s = net.connect({ host: '::1', port: puerto });
    s.setTimeout(500, () => (s.destroy(), ok(false)));
    s.on('connect', () => (s.destroy(), ok(true)));
    s.on('error', () => ok(false));
  });
}

async function escuchar(servidor, desde, evitar) {
  for (let p = desde; p < desde + 50; p++) {
    if (p === evitar || (await ocupadoEnIpv6(p))) continue;
    const ok = await new Promise(listo => {
      const mal = () => listo(false);
      servidor.once('error', mal);
      servidor.listen(p, '127.0.0.1', () => {
        servidor.off('error', mal);
        listo(true);
      });
    });
    if (ok) return p;
  }
  throw new Error(`No hay ningún puerto libre entre ${desde} y ${desde + 49}.`);
}

// ————— El comando

const AYUDA = `Uso: retoque [puerto o dirección] [opciones]

Abre el editor visual sobre tu servidor de desarrollo. Sin puerto, lo busca solo.
Correlo en la carpeta del proyecto.

  retoque
  retoque 3000
  retoque http://localhost:3000/precios

Opciones:
  --no-open    No abre el navegador
  -h, --help   Muestra esta ayuda
  --version    Muestra la versión`;

export async function editor(args) {
  const opciones = new Set(args.filter(a => a.startsWith('-')));
  const pedido = args.find(a => !a.startsWith('-'));
  const rara = [...opciones].find(o => !['--no-open', '--help', '-h', '--version'].includes(o));
  if (rara) {
    console.error(`No conozco la opción ${rara}. Mirá las que hay con retoque --help.`);
    process.exitCode = 1;
    return;
  }
  if (opciones.has('--help') || opciones.has('-h')) return console.log(AYUDA);
  if (opciones.has('--version')) return console.log(JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8')).version);

  const raiz = await realpath(process.cwd());
  const destino = await encontrar(pedido);
  if (destino.error) {
    console.error(destino.error);
    process.exitCode = 1;
    return;
  }

  const servidor = http.createServer((req, res) => {
    const propioOrigen = `http://${req.headers.host || `localhost:${puerto}`}`;
    const u = req.url || '/';
    if (u === PREFIJO || u.startsWith(`${PREFIJO}/`) || u.startsWith(`${PREFIJO}?`)) {
      return propio(req, res, raiz).catch(e => {
        console.error(e.message);
        if (!res.headersSent) responder(res, 500, '');
        else res.destroy();
      });
    }
    reenviar(req, res, destino, propioOrigen);
  });
  servidor.on('upgrade', (req, socket, cabeza) => {
    if ((req.url || '').startsWith(PREFIJO)) return socket.destroy();
    tunel(req, socket, cabeza, destino, `http://${req.headers.host || `localhost:${puerto}`}`);
  });
  servidor.on('clientError', (_e, socket) => socket.destroy());

  const puerto = await escuchar(servidor, PUERTO, LOCAL.test(destino.host) ? destino.puerto : undefined);
  const url = `http://localhost:${puerto}${destino.camino || '/'}`;
  console.log(`Retoque, tu editor visual

  Tu web:          ${origenDe(destino)}
  Con el editor:   ${url}

Abrí el editor con su botón en la página (o Alt E), elegí algo, probá cambios o dejá notas.
Cuando esté, tocá Copiar y pegá el pedido en cualquier agente. Si preferís Guardar, queda
fuera de tu proyecto, en ${await rutaDelPedido(raiz)},
para que tu agente lo aplique y lo borre. El editor no cambia tu código: lo escribe tu agente.
Para cortar: Ctrl+C`);

  if (!opciones.has('--no-open')) abrirNavegador(url);

  const cortar = () => {
    console.log('\nListo, corté el editor. Tu servidor de desarrollo sigue andando.');
    servidor.close();
    servidor.closeAllConnections?.();
    process.exit(0);
  };
  process.once('SIGINT', cortar);
  process.once('SIGTERM', cortar);
}
