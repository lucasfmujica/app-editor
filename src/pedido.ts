import { vacio, type Cambio } from "./cambios";
import type { Contexto, Valor } from "./contratos";
import { t } from "./idioma";

const LADOS = ["top", "right", "bottom", "left"];

// "padding-top, -right, -bottom, -left de 24 a 32" se cuenta como "padding".
export function resumen(c: Cambio): { prop: string; antes: string; despues: string }[] {
  const css = { ...c.css };
  const filas: { prop: string; antes: string; despues: string }[] = [];
  for (const base of ["padding", "margin"])
    for (const [prop, lados] of [[base, LADOS], [`${base}-block`, ["top", "bottom"]], [`${base}-inline`, ["left", "right"]]] as const) {
      const v = lados.map((l) => css[`${base}-${l}`]);
      if (v.every((x) => x && x.antes === v[0]?.antes && x.despues === v[0]?.despues)) {
        filas.push({ prop, ...v[0] });
        lados.forEach((l) => delete css[`${base}-${l}`]);
      }
    }
  for (const [prop, v] of Object.entries(css)) filas.push({ prop, ...v });
  return filas;
}

// Lo que recibe el agente.
export function pedido(lista: Cambio[], _contexto: Contexto): string {
  const l: string[] = [
    t("# Cambios probados en la página", "# Changes tried on the page"),
    "",
    t("Los probé en el navegador con Retoque. Ningún archivo cambió todavía: escríbelos tú en el código.", "I tried these in the browser with Retoque. No file has changed yet: write them into the code yourself."),
    "",
    t("- Busca cada elemento por su componente y su clase (en CSS Modules, `archivo-module__hash__clase`).", "- Find each element by its component and its class (in CSS Modules, `file-module__hash__class`)."),
    t("- Si hay una variable o un valor de la escala a 1 o 2 px, usa ese y dímelo.", "- If a variable or a scale value is within 1 or 2 px, use that and tell me."),
    t("- Si la clase la usan otros elementos y el cambio dice \"solo este\", no los cambies: pregúntame si no hay una forma limpia.", "- If other elements share the class and the change says \"just this one\", leave them alone: ask me if there is no clean way."),
    t("- Respeta los `clamp()` y los cortes por ancho: lo que probé vale para el ancho que se indica.", "- Keep the `clamp()` values and the breakpoints: what I tried holds for the width shown."),
    t("- Lo que moví a mano es una prueba de dónde lo quiero, no de cómo hacerlo: llévalo a margen, gap, alineación o grilla, que se sostenga en todos los anchos. Nunca dejes `translate` ni `position: absolute`.", "- What I moved by hand shows where I want it, not how to do it: turn it into margin, gap, alignment or grid that holds at every width. Never leave `translate` or `position: absolute`."),
    t("- Las notas van con tu criterio. Lo que no se entienda, pregúntalo.", "- Use your judgment on the notes. Ask about anything that is unclear."),
  ];
  for (const ruta of new Set(lista.map((c) => c.ruta))) {
    l.push("", `## ${ruta}`);
    lista.filter((c) => c.ruta === ruta && !vacio(c)).forEach((c, i) => {
      l.push("", `### ${i + 1}. ${c.nombre}${c.detalle ? `: "${c.detalle}"` : ""}`, "");
      l.push(t(`- Elemento: \`${c.etiqueta}\``, `- Element: \`${c.etiqueta}\``));
      if (c.componentes.length) l.push(t(`- Componente: ${c.componentes.map((x) => `\`${x}\``).join(", dentro de ")}`, `- Component: ${c.componentes.map((x) => `\`${x}\``).join(", inside ")}`));
      l.push(`- Selector: \`${c.selector}\``, t(`- Ancho de la ventana: ${c.ancho} px`, `- Window width: ${c.ancho} px`));
      if (c.iguales > 1) l.push(t(`- Alcance: ${c.todos ? `los ${c.iguales} iguales` : `solo este (hay ${c.iguales} iguales)`}`, `- Scope: ${c.todos ? `all ${c.iguales} alike` : `just this one (${c.iguales} alike)`}`));
      for (const f of resumen(c)) l.push(`- \`${f.prop}\`: ${f.antes || t("nada", "none")} → **${f.despues}**`);
      if (c.css.translate) l.push(t("  - Lo moví a mano: llévalo a margen, alineación o grilla, no dejes el `translate`.", "  - I moved it by hand: turn it into margin, alignment or grid, do not leave the `translate`."));
      if (c.css.translate && c.movido?.a === c.css.translate.despues) for (const m of c.movido.lineas) l.push(`  - ${m}`);
      if (c.mudado) l.push(t(`- Lugar: lo saqué de donde estaba y lo puse ${c.mudado.dice} (\`${c.mudado.a}\`). Mueve su JSX ahí, no lo dupliques, y revisa que los estilos que heredaba sigan valiendo.`, `- Place: I took it out of where it was and put it ${c.mudado.dice} (\`${c.mudado.a}\`). Move its JSX there, do not duplicate it, and check that the styles it inherited still apply.`));
      if (c.texto) l.push(t(`- Texto: "${c.texto.antes}" → **"${c.texto.despues}"**`, `- Text: "${c.texto.antes}" → **"${c.texto.despues}"**`));
      if (c.orden) l.push(t(`- Orden de sus hijos: ${c.orden.nuevo.map((n) => c.orden!.quienes[n]).join(", ")}. Cámbialo en el código, no con \`order\`.`, `- Order of its children: ${c.orden.nuevo.map((n) => c.orden!.quienes[n]).join(", ")}. Change it in the code, not with \`order\`.`));
      for (const n of c.notas) l.push(t(`- Nota${n.junto?.length ? ` (vale también para ${n.junto.map((x) => `\`${x}\``).join(", ")})` : ""}: ${n.texto}`, `- Note${n.junto?.length ? ` (also for ${n.junto.map((x) => `\`${x}\``).join(", ")})` : ""}: ${n.texto}`));
    });
  }
  return l.join("\n") + "\n";
}

export const cierreGuardado = (archivo: string) => archivo;
export const avisoGuardado = (archivo: string) => archivo;
