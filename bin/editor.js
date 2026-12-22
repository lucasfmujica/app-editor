#!/usr/bin/env node
import { existsSync } from 'node:fs';

if (!existsSync(new URL('../lib/editor/editor.js', import.meta.url))) {
  console.error('Falta compilar: npm run build');
  process.exitCode = 1;
} else {
  const { editor } = await import('../lib/editor.js');
  await editor(process.argv.slice(2));
}
