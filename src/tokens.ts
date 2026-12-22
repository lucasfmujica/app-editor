import type { Tema, Token } from "./contratos";

/** Los anchos en px donde cambian las media queries de la página, de menor a mayor. */
export const cortes = (): number[] => [];

/** El tema que se está viendo. */
export const tema = (): Tema => "claro";

/** Los tokens del proyecto que dan exactamente `valor` en `prop` para `el`. */
export const candidatos = (_el: Element, _prop: string, _valor: string): Token[] => [];

/** Para el panel: los tokens que sirven en `prop`, con su valor ya resuelto (px o color). */
export const sugeridos = (_el: Element, _prop: string, _max = 12): Token[] => [];
