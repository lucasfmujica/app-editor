# Retoque

Editor visual personal: se abre encima de tu propio sitio en localhost, cambiás cosas como en un lienzo y sale un pedido en Markdown para que tu agente (Claude Code, Cursor, Codex) lo escriba en el código.

Nunca edita tus archivos ni deja nada adentro de tu proyecto.

## Instalar

Necesita Node 20 o más. Desde la carpeta de este repo:

```bash
npm install
```

```bash
npm link
```

`npm install` ya compila. Después de tocar `src/`, corré `npm run build` y recargá la página.

## Usar

En la carpeta de tu proyecto, con el servidor de desarrollo andando:

```bash
retoque
```

```bash
retoque 5173
```

```bash
retoque http://localhost:3000/precios --no-open
```

Sin argumentos busca los puertos comunes. `--no-open` no abre el navegador.

- **Alt E** abre y cierra. **V** editar, **C** nota, **H** usar la página, **P** pausar, **A** ver cómo era, **E** lista de cambios.
- En el celular: un toque elige, deslizar scrollea y mantener apretado agarra para mover. Las esquinas de lo elegido se arrastran directo.
- **Copiar pedido (Cmd Enter)** es lo principal: el texto se entiende solo y se pega en cualquier agente. Anda también si solo dejaste notas.
- Arriba del botón elegís qué se copia, y queda elegido para la próxima:
  - **Completo**: el pedido con todas las reglas y detalles.
  - **Breve**: dónde está cada cosa, tus notas y los cambios CSS.
  - **Sin CSS**: lo mismo sin los cambios CSS. Lo que solo era CSS queda afuera; los textos y los cambios de lugar siguen.
- **Guardar (S)** deja siempre el completo en `/tmp/retoque/<proyecto>-<hash>/pedido.md` y copia el aviso de una línea. El hash sale de la ruta de la carpeta, así que cada worktree tiene el suyo, también para lo que queda guardado en el navegador. Cuando el agente borra el archivo, la prueba sale de la página.

## Qué lleva el pedido

- Archivo y línea en desarrollo con React 18 o 19 (Vite, Next 15 y 16), componente, selector y ancho de la ventana según los cortes reales de la página.
- En qué ancho escribir cada medida: el valor base en proyectos mobile first, el breakpoint que corresponde en Webflow (donde la base es Desktop), y una indicación neutral si no se puede saber.
- Los tokens, variables CSS o clases del proyecto que dan ese mismo valor, y la regla de usarlos en vez de escribir el número.
- El tema activo, claro u oscuro, en cada cambio de color, y el ancho de cada medida. Podés probar los dos temas y varios anchos en una sola pasada.
- Qué reglas leer (`CLAUDE.md`, `AGENTS.md`) y, si hay archivos de traducciones, que los textos van ahí.

### En un sitio Webflow

```bash
retoque https://mi-sitio.webflow.io
```

Se reconoce solo por las marcas que Webflow deja en `<html>`. El selector usa las clases del sitio (`.section_hero .button`) y suma posición solo en lo que se repite (`.blog_item:nth-of-type(2) .blog_title`), sin estados como `w--current`. Las reglas hablan de clases, combos, variables y componentes, según el framework que encuentre: Client-First, Lumos o Mast.

## Si la página pide login

Entrá primero en el puerto de siempre y después abrí el del editor: en localhost las cookies valen para todos los puertos. Entrar desde el puerto del editor puede fallar si la app solo acepta su propio origen.

## Desarrollo

```bash
npm run check && npm run build && npm test
```

- `src/`: el editor, TypeScript sin framework ni dependencias.
- `lib/editor.js`: el proxy. `lib/buzon.mjs`: el archivo temporal. `lib/proyecto.mjs`: lo que lee del proyecto.
- `scripts/navegador.mjs`: prueba el editor en Chromium sobre seis entornos.

## Licencia

MIT. Parte del código del editor de Anti Web Slop; su aviso de copyright sigue en [LICENSE](LICENSE).
