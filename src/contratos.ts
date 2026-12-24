// Lo que se pasan los módulos entre sí. Solo tipos.

export type Tema = "claro" | "oscuro";

/** Un lugar del código. `archivo` va relativo a la raíz del proyecto si está adentro de ella. */
export type Lugar = { archivo: string; linea: number; columna?: number };

/** `definido`: el JSX que escribe el elemento. `usado`: donde se usa el componente que lo contiene. */
export type Origen = { definido?: Lugar; usado?: Lugar };

/** Una variable CSS (`nombre: "--accent"`) o una clase (`nombre: "p-4"`) que da ese valor. */
export type Token = {
  nombre: string;
  tipo: "variable" | "clase";
  valor: string;
  /** Cómo se escribe, si la variable guarda canales sueltos: `hsl(var(--primary))`. */
  uso?: string;
};

/** Lo que el proxy lee del proyecto donde se corrió, sin escribir nada (lib/proyecto.mjs). */
export type Proyecto = {
  raiz: string;
  nombre: string;
  /** "Next 16", "Vite 8", "React 19", "Tailwind v4", "next-intl", "GSAP", "Lenis"… en ese orden. */
  stack: string[];
  /** Archivos de reglas que existen, relativos a la raíz: "CLAUDE.md", "AGENTS.md". */
  reglas: string[];
  /** Archivos de traducciones, relativos a la raíz: "messages/es.json". */
  textos: string[];
  /** Dónde queda el pedido si se guarda. */
  pedido: string;
};

/** La página es de Webflow: el agente la edita en el Designer o por MCP, no en archivos. */
export type Webflow = {
  framework?: "Client-First" | "Lumos" | "Mast";
  /** Lo que Webflow escribe en el <html>: "www.ejemplo.com" y el id del sitio. */
  dominio?: string;
  sitio?: string;
};

/** Desde dónde se escriben los anchos: "mobile" va de menor a mayor; en "webflow" la base es desktop. null si no se sabe. */
export type Base = "mobile" | "webflow" | null;

export type Contexto = { proyecto: Proyecto | null; cortes: number[]; base?: Base; webflow?: Webflow | null };

export type Valor = {
  antes: string;
  despues: string;
  /** Los tokens del proyecto que dan exactamente `despues`. */
  tokens?: Token[];
  /** El tema activo al cambiarlo. Siempre está en las propiedades de color. */
  tema?: Tema;
  /** El ancho de la ventana al cambiarlo. */
  ancho?: number;
  /** Lo que se probó en la misma propiedad en el otro tema, o en otro tramo de ancho. */
  otros?: Valor[];
};
