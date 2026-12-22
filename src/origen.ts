import type { Origen } from "./contratos";

/** Identifica el JSX que escribió el elemento, sin esperar nada. Null si no es React en desarrollo. */
export function firma(_el: Element): string | null {
  return null;
}

/** Archivo y línea del elemento y del uso de su componente. Vacío si no se puede saber. */
export async function origen(_el: Element, _raiz = ""): Promise<Origen> {
  return {};
}
