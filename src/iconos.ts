// Los íconos del editor: línea fina sobre una grilla de 16, como los de una
// herramienta de diseño. Dibujados para esto, ninguno de librería. Los píxeles
// quedan para el sitio.
const caja = '<rect x="2.5" y="2.5" width="11" height="11" rx="2.5" opacity=".35"/>';
const dibujos = {
  cursor: '<path d="M3.4 2.9 13 6.5a.4.4 0 0 1 0 .75L9 8.9 7.3 13a.4.4 0 0 1-.75 0L2.9 3.4a.4.4 0 0 1 .5-.5Z"/>',
  nota: '<path d="M8 2.5a5.5 5.5 0 1 1-2.55 10.37L2.6 13.4l.53-2.85A5.5 5.5 0 0 1 8 2.5Z"/>',
  deshacer: '<path d="M5.5 3 2.5 6l3 3M2.5 6h7a3.5 3.5 0 0 1 0 7H6.5"/>',
  rehacer: '<path d="M10.5 3l3 3-3 3M13.5 6h-7a3.5 3.5 0 0 0 0 7h3"/>',
  pausa: '<path d="M5.75 3.5v9M10.25 3.5v9"/>',
  mano: '<path d="M6 8.200V3.300a1.200 1.200 0 0 1 2.400 0V7.300M8.400 6.300a1.200 1.200 0 0 1 2.400 0V7.800M10.800 7.300a1.200 1.200 0 0 1 2.400 0v3.200a4 4 0 0 1-4 4H8.600a4 4 0 0 1-3.100-1.500L3.200 10.400a1.150 1.150 0 0 1 1.700-1.550L6 10"/>',
  subrayado: '<path d="M5 3v4.5a3 3 0 0 0 6 0V3M4 13h8"/>',
  cursiva: '<path d="M7 3h4.5M4.5 13H9M9.5 3l-3 10"/>',
  mayusculas: '<path d="M1.5 12l2.75-8L7 12M2.5 9.2h3.5M9 12l2.75-8 2.75 8M10 9.2h3.5"/>',
  parejo: '<path d="M2 3v10M14 3v10M4.5 6h7M4.5 10h7"/>',
  ojo: '<path d="M1.6 8S3.9 3.6 8 3.6 14.4 8 14.4 8 12.1 12.4 8 12.4 1.6 8 1.6 8Z"/><circle cx="8" cy="8" r="1.9"/>',
  cerrar: '<path d="m4.2 4.2 7.6 7.6M11.8 4.2l-7.6 7.6"/>',
  subir: '<path d="M13 13H8.7a2.2 2.2 0 0 1-2.2-2.2V3M3.2 6.3 6.5 3l3.3 3.3"/>',
  mandar: '<path d="M8 13V3.2M3.9 7.3 8 3.2l4.1 4.1"/>',
  borrar: '<path d="M2.8 4.5h10.4M6 4.3V2.8h4v1.5M4 4.5l.6 8.7h6.8l.6-8.7"/>',
  copiar: '<rect x="5.5" y="5.5" width="8" height="8" rx="2"/><path d="M3.5 10.4a1.5 1.5 0 0 1-1-1.4V4.5a2 2 0 0 1 2-2H9a1.5 1.5 0 0 1 1.4 1"/>',
  guardar: '<path d="M8 2.500v7.500M4.900 7.100 8 10.200l3.100-3.100M3 12.800h10"/>',
  listo: '<path d="m3.2 8.4 3.2 3.2 6.4-7"/>',
  fila: '<path d="M2.5 8h11M9.7 4.2 13.5 8l-3.8 3.8"/>',
  columna: '<path d="M8 2.5v11M4.2 9.7 8 13.5l3.8-3.8"/>',
  izquierda: '<path d="M2.5 4h11M2.5 8h6.5M2.5 12h9"/>',
  centro: '<path d="M2.5 4h11M4.8 8h6.4M3.5 12h9"/>',
  derecha: '<path d="M2.5 4h11M7 8h6.5M4.5 12h9"/>',
  letra: '<path d="M3.5 4.8V3.3h9v1.5M8 3.3v9.4M6.3 12.7h3.4"/>',
  peso: '<path d="M4.8 3.2h3.7a2.35 2.35 0 0 1 0 4.7H4.8ZM4.8 7.9h4.3a2.45 2.45 0 0 1 0 4.9H4.8Z"/>',
  renglon: '<path d="M2.5 2.7h11M2.5 13.3h11M8 5.2v5.6M6.3 6.8 8 5.1l1.7 1.7M6.3 9.2 8 10.9l1.7-1.7"/>',
  tracking: '<path d="M2.7 2.5v11M13.3 2.5v11M5.2 8h5.6M6.8 6.3 5.1 8l1.7 1.7M9.2 6.3 10.9 8 9.2 9.7"/>',
  ancho: '<path d="M2 8h12M4.6 5.4 2 8l2.6 2.6M11.4 5.4 14 8l-2.6 2.6"/>',
  alto: '<path d="M8 2v12M5.4 4.6 8 2l2.6 2.6M5.4 11.4 8 14l2.6-2.6"/>',
  costados: caja + '<path d="M2.5 5v6M13.5 5v6"/>',
  arribabajo: caja + '<path d="M5 2.5h6M5 13.5h6"/>',
  lados: '<path d="M5 2.5h6M5 13.5h6M2.5 5v6M13.5 5v6"/>',
  ladoI: caja + '<path d="M2.5 5v6"/>',
  ladoA: caja + '<path d="M5 2.5h6"/>',
  ladoD: caja + '<path d="M13.5 5v6"/>',
  ladoB: caja + '<path d="M5 13.5h6"/>',
  gotero: '<path d="M7 4.5 11.5 9M8.3 5.8 3 11.1V13h1.9l5.3-5.3M9 6.5l2.2-3.1a1.55 1.55 0 0 1 2.2 2.2L10.3 7.8"/>',
};

export type Icono = keyof typeof dibujos;

export const icono = (nombre: Icono) =>
  `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${dibujos[nombre]}</svg>`;

// La marca de Retoque: una línea que se corrige y el punto que la mueve.
export const marca = (lado: number) =>
  `<svg viewBox="0 0 16 16" width="${lado}" height="${lado}" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M2.5 11.5c3 0 3.2-6 6-6s2.200 3 5 3"/><circle cx="8.500" cy="5.500" r="2" fill="currentColor" stroke="none"/></svg>`;
