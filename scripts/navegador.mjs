// Prueba el editor de punta a punta en Chromium sobre seis proyectos de verdad:
//   node scripts/navegador.mjs            todos
//   node scripts/navegador.mjs next16     uno
// Necesita Playwright (global o en NODE_PATH). Los proyectos se arman una vez en una carpeta
// temporal (RETOQUE_PRUEBAS la cambia) y quedan para la próxima.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium, devices } = createRequire(import.meta.url)('playwright');
const AQUI = dirname(fileURLToPath(import.meta.url));
const BASE = process.env.RETOQUE_PRUEBAS || join(tmpdir(), 'retoque-pruebas');
const esperar = ms => new Promise(r => setTimeout(r, ms));

const CSS = `:root{--fondo:#ffffff;--tinta:#171717;--accent:#d9480f;--space-6:24px}
.dark{--fondo:#0a0a0a;--tinta:#ededed;--accent:#ff922b}
body{background:var(--fondo);color:var(--tinta);margin:40px;font-family:Arial,sans-serif}
.card{padding:10px;border:1px solid;margin:8px 0;max-width:400px}
.boton{padding:4px 12px;background:#eeeeee;color:#111111;border:0;height:60px}
@media (min-width:640px){.card{padding:12px}}
@media (min-width:1024px){.card{padding:14px}}
`;
const TARJETAS = `import { Boton } from "./Boton";

export function Tarjetas() {
  const lista = ["Uno", "Dos", "Tres"];
  return (
    <section>
      {lista.map((x) => (
        <article className="card" key={x}>{x}</article>
      ))}
      <Boton>Reservar</Boton>
    </section>
  );
}
`;
const BOTON = `type Props = { children: React.ReactNode };

export function Boton({ children }: Props) {
  return (
    <button className="boton">{children}</button>
  );
}
`;
const reglas = { 'CLAUDE.md': '# Reglas\nUsá los tokens.\n', '.gitignore': 'node_modules\n.next\nnext-env.d.ts\ntsconfig.tsbuildinfo\n', 'messages/es.json': '{"hola":"Hola"}\n', 'messages/en.json': '{"hola":"Hello"}\n' };
const TS = JSON.stringify({ compilerOptions: { target: 'ES2022', lib: ['dom', 'dom.iterable', 'esnext'], strict: true, noEmit: true, skipLibCheck: true, module: 'esnext', moduleResolution: 'bundler', jsx: 'preserve', esModuleInterop: true, isolatedModules: true, resolveJsonModule: true, allowJs: true, incremental: true, plugins: [{ name: 'next' }] }, include: ['**/*.ts', '**/*.tsx', '.next/types/**/*.ts', '.next/dev/types/**/*.ts', 'next-env.d.ts'], exclude: ['node_modules'] }, null, 2) + '\n';
const paquete = (nombre, dependencies) => JSON.stringify({ name: nombre, private: true, type: 'module', dependencies }, null, 2) + '\n';
const vite = v => ({
  archivos: {
    ...reglas,
    'package.json': paquete(`prueba-vite${v}`, { react: `^${v}.0.0`, 'react-dom': `^${v}.0.0`, vite: '^8.0.0', '@vitejs/plugin-react': '^6.0.0' }),
    'vite.config.js': 'import react from "@vitejs/plugin-react";\nexport default { plugins: [react()] };\n',
    'index.html': '<!doctype html><html lang="es"><head><title>Prueba</title><link rel="icon" href="data:,"></head><body><div id="root"></div><script type="module" src="/src/main.tsx"></script></body></html>\n',
    'src/main.tsx': 'import { createRoot } from "react-dom/client";\nimport "./estilos.css";\nimport { Tarjetas } from "./Tarjetas";\n\ncreateRoot(document.getElementById("root")!).render(<main><h1>Hola</h1><Tarjetas /></main>);\n',
    'src/estilos.css': CSS, 'src/Tarjetas.tsx': TARJETAS, 'src/Boton.tsx': BOTON,
  },
  comando: puerto => ['node_modules/vite/bin/vite.js', '--port', puerto, '--strictPort'],
  boton: 'src/Boton.tsx', tarjetas: 'src/Tarjetas.tsx',
});
const next = v => ({
  archivos: {
    ...reglas,
    'package.json': paquete(`prueba-next${v}`, { next: `^${v}.0.0`, react: '^19.0.0', 'react-dom': '^19.0.0', typescript: '^5.9.0', '@types/react': '^19.0.0', '@types/node': '^22.0.0' }),
    'tsconfig.json': TS,
    'next.config.mjs': 'import { fileURLToPath } from "node:url";\nconst raiz = fileURLToPath(new URL(".", import.meta.url));\nexport default { outputFileTracingRoot: raiz, turbopack: { root: raiz } };\n',
    'app/layout.tsx': 'import "./estilos.css";\n\nexport const metadata = { title: "Prueba", icons: "data:," };\n\nexport default function Layout({ children }: { children: React.ReactNode }) {\n  return <html lang="es"><body>{children}</body></html>;\n}\n',
    'app/page.tsx': 'import { Tarjetas } from "./Tarjetas";\n\nexport default function Page() {\n  return <main><h1>Hola</h1><Tarjetas /></main>;\n}\n',
    // Las tarjetas las hace el servidor y el botón, el cliente: los dos caminos.
    'app/estilos.css': CSS, 'app/Tarjetas.tsx': TARJETAS, 'app/Boton.tsx': `"use client";\n\n${BOTON}`,
  },
  comando: puerto => ['node_modules/next/dist/bin/next', 'dev', '-p', puerto],
  boton: 'app/Boton.tsx', tarjetas: 'app/Tarjetas.tsx',
});
const SERVIR = 'import { createServer } from "node:http";\nimport { readFileSync } from "node:fs";\ncreateServer((_, r) => r.setHeader("content-type", "text/html").end(readFileSync("index.html"))).listen(Number(process.argv[2]));\n';
const ENTORNOS = {
  html: {
    archivos: {
      ...reglas,
      'package.json': paquete('prueba-html', {}),
      'index.html': `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Prueba</title><link rel="icon" href="data:,"><style>${CSS}</style></head><body><main><h1>Hola</h1><section><article class="card">Uno</article><article class="card">Dos</article><article class="card">Tres</article><button class="boton">Reservar</button></section></main><script>const pedir = requestAnimationFrame; let n = 0; (function paso() { document.body.dataset.n = ++n; pedir(paso); })();</script></body></html>\n`,
      'servir.mjs': SERVIR,
    },
    comando: puerto => ['servir.mjs', puerto],
  },
  // Como lo publica Webflow con Client-First: marcas en <html>, clases propias, combos y una lista del CMS.
  webflow: {
    webflow: true,
    archivos: {
      ...reglas,
      'package.json': paquete('prueba-webflow', {}),
      'index.html': `<!doctype html><html lang="es" data-wf-domain="www.ejemplo.com" data-wf-page="p1" data-wf-site="s1"><head><meta charset="utf-8"><title>Prueba</title><link rel="icon" href="data:,"><style>${CSS}</style></head><body><div class="page-wrapper"><main class="main-wrapper"><section class="section_hero"><div class="padding-global"><h1>Hola</h1><a href="#" class="button w-button">Ver</a></div></section><section class="section_blog"><div class="padding-global"><div role="list" class="blog_list w-dyn-items"><div role="listitem" class="card w-dyn-item">Uno</div><div role="listitem" class="card w-dyn-item">Dos</div><div role="listitem" class="card w-dyn-item">Tres</div></div><button class="boton w-button">Reservar</button></div></section></main></div></body></html>\n`,
      'servir.mjs': SERVIR,
    },
    comando: puerto => ['servir.mjs', puerto],
  },
  vite18: vite(18), vite19: vite(19), next15: next(15), next16: next(16),
};

const git = (raiz, ...a) => execFileSync('git', ['-c', 'user.name=prueba', '-c', 'user.email=prueba@localhost', '-c', 'commit.gpgsign=false', ...a], { cwd: raiz, encoding: 'utf8' });

function preparar(nombre) {
  const raiz = join(BASE, nombre);
  const e = ENTORNOS[nombre];
  for (const [ruta, texto] of Object.entries(e.archivos)) {
    const f = join(raiz, ruta);
    mkdirSync(dirname(f), { recursive: true });
    if (!existsSync(f) || readFileSync(f, 'utf8') !== texto) writeFileSync(f, texto);
  }
  if (nombre !== 'html' && !existsSync(join(raiz, 'node_modules')))
    execFileSync('npm', ['install', '--silent', '--no-audit', '--no-fund'], { cwd: raiz, stdio: 'inherit', shell: process.platform === 'win32' });
  if (!existsSync(join(raiz, '.git'))) git(raiz, 'init', '-q');
  return raiz;
}

function guardarBase(raiz) {
  git(raiz, 'add', '-A');
  if (git(raiz, 'status', '--porcelain')) git(raiz, 'commit', '-qm', 'base');
}

// Anota cada conexión que abre el proceso del editor a algo que no sea esta computadora.
const ESPIA = `const net=require('node:net');const c=net.Socket.prototype.connect;net.Socket.prototype.connect=function(...a){const o=Array.isArray(a[0])?a[0][0]:a[0];const h=o&&typeof o==='object'?o.host:a[1];if(h&&!/^(localhost|127\\.0\\.0\\.1|::1)$/.test(h))console.error('SALIDA '+h);return c.apply(this,a)};`;

const lineaDe = (raiz, archivo, texto) => readFileSync(join(raiz, archivo), 'utf8').split('\n').findIndex(l => l.includes(texto)) + 1;

// En un teléfono: deslizar scrollea y no cambia nada, mantener apretado mueve, y descartar se toca sin hover.
async function tactil(navegador, url, consola) {
  const contexto = await navegador.newContext({ ...devices['iPhone 13'], locale: 'es-AR' });
  const p = await contexto.newPage();
  p.on('console', m => ['error', 'warning'].includes(m.type()) && consola.push(m.text()));
  p.on('pageerror', x => consola.push(String(x)));
  const cdp = await contexto.newCDPSession(p);
  const dedo = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const deslizar = async (x, y, dx, dy, quieto = 0) => {
    await dedo('touchStart', x, y);
    await esperar(quieto);
    for (let i = 1; i <= 10; i++) {
      await dedo('touchMove', x + (dx * i) / 10, y + (dy * i) / 10);
      await esperar(16);
    }
    await dedo('touchEnd');
    await esperar(400);
  };
  const cambios = () => p.evaluate(() => Number(document.querySelector('[data-retoque]').shadowRoot.querySelector('.enviar span').textContent));
  const arriba = () => p.evaluate(() => scrollTo(0, 0));
  const caja = sel => p.locator(sel).first().boundingBox();
  const scrolleo = async que => {
    assert.ok((await p.evaluate(() => scrollY)) > 40, `${que}: scrollea`);
    assert.equal(await cambios(), 0, `${que}: sin cambios`);
    await arriba();
  };

  await p.goto(url, { waitUntil: 'load' });
  await p.addStyleTag({ content: 'main{padding-bottom:2000px}.card{padding:24px}' });
  await p.waitForSelector('[data-retoque] .abrir');
  await p.tap('[data-retoque] .abrir');
  await p.waitForSelector('[data-retoque] .activo');
  let r = await caja('h1');
  await deslizar(r.x + 20, r.y + 15, 0, -120);
  await scrolleo('título');
  assert.equal(await p.locator('[data-retoque] .panel.va').count(), 0);

  // Lo elegido, su borde y su padding tampoco frenan el scroll.
  r = await caja('.card');
  await p.touchscreen.tap(r.x + 40, r.y + r.height / 2);
  await p.waitForSelector('[data-retoque] .panel.va');
  await deslizar(r.x + 40, r.y + r.height / 2, 0, -100);
  await scrolleo('elegido');
  await deslizar(r.x + 40, r.y + r.height, 0, -100);
  await scrolleo('borde');
  await deslizar(r.x + r.width / 2, r.y + 12, 0, -100);
  await scrolleo('padding');

  // En el panel, ni los campos ni las barras cambian al pasar el dedo.
  for (const sel of ['.campo:has(input[aria-label="padding a los costados"])', '.riel']) {
    const c = p.locator(`[data-retoque] .panel ${sel}`).first();
    await c.scrollIntoViewIfNeeded();
    r = await c.boundingBox();
    await deslizar(r.x + r.width / 2, r.y + r.height / 2, 4, -80);
    assert.equal(await cambios(), 0, `${sel}: sin cambios`);
  }
  const riel = p.locator('[data-retoque] .panel .riel').first();
  await riel.scrollIntoViewIfNeeded();
  r = await riel.boundingBox();
  await deslizar(r.x + 10, r.y + r.height / 2, 40, 2);
  assert.equal(await cambios(), 1, 'la barra se arrastra de costado');
  await p.locator('[data-retoque] .enviar').tap();
  const descartar = p.locator('[data-retoque] .caja .icono').first();
  await descartar.waitFor();
  await esperar(400);
  assert.equal(await descartar.evaluate(b => getComputedStyle(b).opacity), '1');
  r = await descartar.boundingBox();
  assert.ok(Math.round(r.width) >= 44 && Math.round(r.height) >= 44, JSON.stringify(r));
  await descartar.tap();
  assert.equal(await cambios(), 0, 'descartado');

  // Mantener apretado y arrastrar: se mueve y la página no scrollea.
  await arriba();
  r = await caja('h1');
  await deslizar(r.x + 20, r.y + 15, 0, 60, 500);
  assert.equal(await cambios(), 1, 'mover a propósito');
  assert.equal(await p.evaluate(() => scrollY), 0);
  assert.notEqual(await p.evaluate(() => getComputedStyle(document.querySelector('h1')).translate), 'none');
  await contexto.close();
}

async function probar(nombre, i) {
  const raiz = preparar(nombre);
  const e = ENTORNOS[nombre];
  const puerto = String(6400 + i);
  const pasos = [];
  const bien = x => pasos.push(x);
  const consola = [];
  const afuera = new Set();
  const espia = join(BASE, 'espia.cjs');
  writeFileSync(espia, ESPIA);
  const dev = spawn(process.execPath, e.comando(puerto), { cwd: raiz, stdio: 'ignore', detached: process.platform !== 'win32' });
  let editor;
  let salida = '';
  let navegador;
  let guardado = '';
  try {
    for (let n = 0; n < 150; n++) {
      if (await fetch(`http://localhost:${puerto}`).then(r => r.ok, () => false)) break;
      await esperar(200);
    }
    // Next escribe solo su AGENTS.md y su tsconfig al arrancar: eso no cuenta.
    guardarBase(raiz);
    const carpeta = readdirSync(raiz).sort();
    editor = spawn(process.execPath, ['--require', espia, join(AQUI, '../bin/editor.js'), puerto, '--no-open'], { cwd: raiz });
    for (const s of [editor.stdout, editor.stderr]) s.on('data', d => (salida += d));
    let url;
    for (let n = 0; n < 100 && !url; n++) (url = salida.match(/http:\/\/localhost:47\d\d/)?.[0]) || (await esperar(100));
    assert.ok(url, salida);

    // Un navegador por proyecto: las páginas de uno mismo comparten el portapapeles.
    navegador = await chromium.launch();
    const contexto = await navegador.newContext({ viewport: { width: 1280, height: 860 }, locale: 'es-AR', colorScheme: 'light', permissions: ['clipboard-read', 'clipboard-write'] });
    const p = await contexto.newPage();
    p.on('console', m => ['error', 'warning'].includes(m.type()) && consola.push(m.text()));
    p.on('pageerror', x => consola.push(String(x)));
    p.on('request', r => /^(https?|wss?):/.test(r.url()) && !/^(localhost|127\.0\.0\.1)$/.test(new URL(r.url()).hostname) && afuera.add(r.url()));
    const abrir = async () => {
      await p.waitForSelector('[data-retoque] .abrir', { timeout: 15000 });
      await p.keyboard.press('Alt+e');
      await p.waitForSelector('[data-retoque] .activo');
    };
    const elegir = async sel => {
      await p.keyboard.press('Escape');
      if (!(await p.locator('[data-retoque] .activo').count())) await p.keyboard.press('Alt+e');
      const r = await p.locator(sel).first().boundingBox();
      await p.mouse.click(r.x + r.width / 2, r.y + r.height / 2);
      await p.waitForSelector('[data-retoque] .panel.va');
    };
    const escribir = async (etiqueta, valor) => {
      const c = p.locator(`[data-retoque] .panel input[aria-label="${etiqueta}"]`).last();
      await c.focus();
      await c.fill(valor);
      await c.press('Enter');
    };
    const copiar = async () => {
      await p.evaluate(() => navigator.clipboard.writeText(''));
      await p.keyboard.press('Control+Enter');
      for (let n = 0; n < 60; n++) {
        const x = await p.evaluate(() => navigator.clipboard.readText());
        if (x) return x;
        await esperar(100);
      }
      throw new Error('no se copió nada');
    };
    const vaciar = async () => {
      if (!(await p.locator('[data-retoque] .envio.va').count())) await p.keyboard.press('e');
      await p.locator('[data-retoque] .envio button[aria-label="Borrar todo"]').click();
    };

    await p.goto(url, { waitUntil: 'load' });
    await abrir();
    bien('abre');

    // La pausa frena también a quien se guardó requestAnimationFrame al cargar, como GSAP y Lenis.
    if (nombre === 'html') {
      const n = () => p.evaluate(() => Number(document.body.dataset.n));
      await p.keyboard.press('p');
      await esperar(100);
      const quieto = await n();
      await esperar(200);
      assert.equal(await n(), quieto);
      await p.keyboard.press('p');
      await esperar(200);
      assert.ok((await n()) > quieto);
      bien('pausa');
    }

    // Color en tema claro, con un token exacto, y archivo con su línea.
    await elegir('.boton');
    await escribir('Color del relleno, en hexadecimal', 'D9480F');
    const claro = await copiar();
    assert.match(claro, e.webflow ? /Selector: `\.boton`/ : /Selector: `[^`]*button[^`]*`/);
    assert.match(claro, /tema activo: claro/);
    assert.match(claro, /--accent/);
    assert.match(claro, /CLAUDE\.md/);
    if (e.webflow) {
      assert.match(claro, /- Sitio: Webflow \(Client-First\), `www\.ejemplo\.com`, id `s1`/);
      assert.doesNotMatch(claro, /Tailwind|JSX|Archivo:/);
    } else assert.match(claro, /tokens/i);
    assert.doesNotMatch(claro, /archivo temporal|borrá este archivo/i);
    if (e.boton) {
      assert.ok(claro.includes(`${e.boton}:${lineaDe(raiz, e.boton, '<button')}`), claro);
      assert.ok(claro.includes(`${e.tarjetas}:${lineaDe(raiz, e.tarjetas, '<Boton>')}`), claro);
      assert.match(claro, /Component[^\n]*`Boton`/);
    } else if (!e.webflow) assert.match(claro, /no disponible/);
    bien('color claro, token, archivo');
    await vaciar();

    // Tema oscuro.
    await p.evaluate(() => document.documentElement.classList.add('dark'));
    await elegir('.boton');
    await escribir('Color del relleno, en hexadecimal', 'FF922B');
    const oscuro = await copiar();
    assert.match(oscuro, /tema activo: oscuro/);
    assert.match(oscuro, /--accent/);
    // El mismo color también en claro: quedan los dos, cada uno con su tema y su token.
    await p.evaluate(() => document.documentElement.classList.remove('dark'));
    const fondo = () => p.evaluate(() => getComputedStyle(document.querySelector('.boton')).backgroundColor);
    await p.waitForFunction(() => getComputedStyle(document.querySelector('.boton')).backgroundColor === 'rgb(238, 238, 238)');
    await elegir('.boton');
    await escribir('Color del relleno, en hexadecimal', 'D9480F');
    const ambos = await copiar();
    assert.match(ambos, /D9480F[^\n]*tema activo: claro[^\n]*--accent/);
    assert.match(ambos, /FF922B[^\n]*tema activo: oscuro[^\n]*--accent/);
    assert.equal(await fondo(), 'rgb(217, 72, 15)');
    await p.evaluate(() => document.documentElement.classList.add('dark'));
    await p.waitForFunction(() => getComputedStyle(document.querySelector('.boton')).backgroundColor === 'rgb(255, 146, 43)');
    await p.evaluate(() => document.documentElement.classList.remove('dark'));
    await vaciar();
    bien('color oscuro, los dos temas');

    // Padding: con el alcance de la línea que escribe las tres tarjetas y el corte de ancho.
    await elegir('.card');
    await escribir('padding a los costados', '24');
    await escribir('Padding arriba y abajo', '24').catch(() => escribir('padding arriba y abajo', '24'));
    const aire = await copiar();
    assert.match(aire, /`padding[^\n]*24px/);
    assert.match(aire, /--space-6/);
    // En Webflow los breakpoints son los suyos, no los de las media queries.
    assert.match(aire, e.webflow ? /desde 992 px: cambiá el valor base \(Desktop\)/ : /1024/);
    if (e.webflow) assert.match(aire, /Selector: `\.card:nth-of-type\(1\)`/);
    if (e.tarjetas) {
      assert.ok(aire.includes(`${e.tarjetas}:${lineaDe(raiz, e.tarjetas, '<article')}`), aire);
      assert.match(aire, /los 3 iguales/);
      assert.equal(await p.evaluate(() => [...document.querySelectorAll('.card')].filter(x => getComputedStyle(x).paddingLeft === '24px').length), 3);
    }
    // La misma medida en un teléfono: otro valor de partida y el de escritorio sigue.
    await p.setViewportSize({ width: 390, height: 780 });
    await p.keyboard.press('Escape');
    await p.waitForFunction(() => [...document.querySelector('[data-retoque]').shadowRoot.querySelectorAll('.herramientas button')].filter(b => b.offsetWidth).every(b => b.getBoundingClientRect().left >= 20));
    await elegir('.card');
    await escribir('padding a los costados', '16');
    const dos = await copiar();
    assert.match(dos, /`padding-inline`: `10px` → \*\*`16px`\*\*[^\n]*\n {2}- Ancho: 390 px, por debajo de (480 px: en Webflow|640)/);
    assert.match(dos, /`14px` → \*\*`24px`\*\*[^\n]*\n {2}- Ancho: 1280 px, desde (992|1024)/);
    await p.setViewportSize({ width: 1280, height: 860 });
    await p.waitForFunction(() => getComputedStyle(document.querySelector('.card')).paddingLeft === '24px');
    await vaciar();
    bien('padding, alcance, corte, 390 px');

    // Solo una nota, sin tocar nada de CSS.
    await p.keyboard.press('c');
    const b = await p.locator('h1').boundingBox();
    await p.mouse.click(b.x + 20, b.y + 10);
    await p.keyboard.type('Que entre desde abajo');
    // Cerrar el editor con la nota a medio escribir no la pierde.
    await p.keyboard.press('Alt+e');
    assert.equal(await p.locator('[data-retoque] .nota.va textarea').inputValue(), 'Que entre desde abajo');
    await esperar(50);
    await p.keyboard.press('Enter');
    const nota = await copiar();
    assert.match(nota, /Que entre desde abajo/);
    assert.match(nota, /Selector: `[^`]*h1`/);
    assert.doesNotMatch(nota, /tema activo/);
    // La copia breve, y sin CSS queda afuera lo que solo era CSS. La elección sobrevive a la recarga.
    const formato = f => p.locator(`[data-retoque] .envio [data-formato="${f}"]`);
    await formato('breve').click();
    const corta = await copiar();
    if (e.webflow) assert.match(corta, /sitio Webflow.*No publiques/);
    assert.match(corta, /- Dónde: [^\n]*h1`\n- Nota: Que entre desde abajo/);
    assert.ok(corta.length * 2 < nota.length, `${corta.length} de ${nota.length}`);
    await p.keyboard.press('v');
    await elegir('.boton');
    await escribir('Color del relleno, en hexadecimal', 'D9480F');
    assert.match(await copiar(), /background-color[^\n]*D9480F/i);
    await formato('sincss').click();
    const sinCss = await copiar();
    assert.match(sinCss, /Que entre desde abajo/);
    assert.doesNotMatch(sinCss, /background-color/);
    assert.match(await p.locator('[data-retoque] .pista').textContent(), /Quedó afuera 1 cambio/);
    await p.keyboard.press('Control+z');
    await p.reload({ waitUntil: 'load' });
    await abrir();
    await p.waitForSelector('[data-retoque] .pin', { state: 'attached' });
    await p.keyboard.press('e');
    assert.equal(await formato('sincss').getAttribute('aria-pressed'), 'true');
    await formato('completo').click();
    assert.match(await copiar(), /## Reglas/);
    bien('solo nota, breve, sin CSS');

    // Guardar: afuera del proyecto, sobrevive a la recarga y se va cuando el agente borra el archivo.
    await p.waitForSelector('[data-retoque] .envio.va');
    await p.locator('[data-retoque] .envio button[aria-label="Guardar en un archivo temporal"]').click();
    await p.waitForFunction(() => /Guardado en /.test(document.querySelector('[data-retoque]').shadowRoot.querySelector('.pista').textContent));
    guardado = (await p.evaluate(() => fetch('/__retoque/proyecto').then(r => r.json()))).pedido;
    assert.match(guardado, process.platform === 'win32' ? /retoque/ : /^\/tmp\/retoque/);
    assert.match(readFileSync(guardado, 'utf8'), /Que entre desde abajo[\s\S]*borrá este archivo/);
    if (process.platform !== 'win32') assert.equal(statSync(guardado).mode & 0o077, 0);
    assert.ok((await p.evaluate(() => navigator.clipboard.readText())).includes(guardado));
    assert.equal(git(raiz, 'status', '--porcelain'), '');
    assert.deepEqual(readdirSync(raiz).sort(), carpeta);
    await p.reload({ waitUntil: 'load' });
    await p.waitForSelector('[data-retoque] .pin', { state: 'attached', timeout: 15000 });
    rmSync(guardado);
    await p.waitForFunction(() => !document.querySelector('[data-retoque]').shadowRoot.querySelector('.pin'), null, { timeout: 8000 });
    bien('guardar, recargar, aplicado, git limpio');

    if (nombre === 'html') {
      await tactil(navegador, url, consola);
      bien('táctil');
    }

    // Otro proyecto en el mismo puerto: ni ve estos cambios ni los da por aplicados.
    if (nombre === 'html') {
      await elegir('.boton');
      await escribir('Color del relleno, en hexadecimal', 'FF0000');
      await esperar(600);
      const otra = join(BASE, 'otro', 'html');
      mkdirSync(otra, { recursive: true });
      const vieja = editor;
      const cerro = new Promise(r => vieja.once('exit', r));
      vieja.kill();
      await cerro;
      const mismo = new URL(url).port;
      editor = spawn(process.execPath, [join(AQUI, '../bin/editor.js'), puerto, '--no-open'], { cwd: otra });
      let dice = '';
      editor.stdout.on('data', d => (dice += d));
      for (let n = 0; n < 100 && !/localhost:47\d\d/.test(dice); n++) await esperar(100);
      assert.ok(dice.includes(`localhost:${mismo}`), dice);
      // El 409 que sigue es a propósito y el navegador lo anota: lo de antes tiene que estar limpio.
      assert.deepEqual(consola, [], 'consola');
      const viejo = await p.evaluate(() => fetch('/__retoque', { headers: { 'x-retoque': window.__retoqueClave } }).then(r => r.status));
      assert.equal(viejo, 409);
      consola.length = 0;
      await p.reload({ waitUntil: 'load' });
      await abrir();
      await esperar(700);
      assert.equal(await fondo(), 'rgb(238, 238, 238)');
      bien('otro proyecto en el mismo puerto');
    }

    // El HMR pasa por el proxy.
    if (e.tarjetas) {
      const f = join(raiz, e.tarjetas);
      const antes = readFileSync(f, 'utf8');
      try {
        writeFileSync(f, antes.replace('"Tres"', '"Cambiado"'));
        await p.waitForFunction(() => document.body.textContent.includes('Cambiado'), null, { timeout: 10000 });
      } finally {
        writeFileSync(f, antes);
      }
      await p.waitForFunction(() => !document.body.textContent.includes('Cambiado'), null, { timeout: 10000 });
      bien('HMR');
    }
    assert.deepEqual(consola, [], 'consola');
    assert.deepEqual([...afuera], [], 'pedidos afuera');
    assert.doesNotMatch(salida, /SALIDA/);
    assert.equal(git(raiz, 'status', '--porcelain'), '');
    bien('consola limpia, sin pedidos afuera');
    return { nombre, ok: true, pasos, muestra: claro };
  } catch (error) {
    return { nombre, ok: false, pasos, error: `${error.stack}\nconsola: ${JSON.stringify(consola)}\n${salida.slice(-600)}` };
  } finally {
    await navegador?.close().catch(() => {});
    editor?.kill();
    try {
      process.platform === 'win32' ? dev.kill() : process.kill(-dev.pid);
    } catch {}
    if (guardado) rmSync(dirname(guardado), { recursive: true, force: true });
  }
}

const pedidos = process.argv.slice(2).filter(a => !a.startsWith('--'));
const cuales = pedidos.length ? pedidos : Object.keys(ENTORNOS);
const claves = Object.keys(ENTORNOS);
// De a tres: los seis servidores juntos compiten y dan falsos cortes por tiempo.
const cola = [...cuales];
const hechos = [];
const tanda = async cola => {
  for (let n; (n = cola.shift()); ) {
    const r = await probar(n, claves.indexOf(n));
    hechos.push(r);
    console.log(`${r.ok ? 'bien' : 'MAL '} ${n}: ${r.pasos.join(' · ')}${r.ok ? '' : `\n${r.error}`}`);
    if (r.ok && process.argv.includes('--muestra')) console.log(r.muestra);
  }
};
// El de HTML va solo: suelta su puerto y lo vuelve a tomar.
await tanda(cola.splice(0, cola[0] === 'html' ? 1 : 0));
await Promise.all([0, 1, 2].map(() => tanda(cola)));
process.exitCode = hechos.every(r => r.ok) ? 0 : 1;
