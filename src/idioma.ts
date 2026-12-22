// El idioma del editor: inglés salvo que el navegador esté en castellano.
let ingles = false;
export function ponerIdioma() {
  ingles = !(navigator.language || "es").toLowerCase().startsWith("es");
}
export const t = (es: string, en: string) => (ingles ? en : es);
