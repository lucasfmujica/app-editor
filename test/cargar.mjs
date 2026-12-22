// Compila un módulo de src/ y lo importa, para probarlo en Node sin navegador.
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

export async function cargar(ruta) {
  const { outputFiles } = await build({ entryPoints: [fileURLToPath(new URL(`../${ruta}`, import.meta.url))], bundle: true, format: 'esm', write: false, logLevel: 'silent' });
  return import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString('base64')}`);
}
