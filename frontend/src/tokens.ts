/**
 * Tokens del design system compartidos entre CSS y componentes.
 * Misma paleta que eus_back_front_turnos y eus_frontend_consultorios para coherencia visual.
 */
export const DESIGN_TOKENS = {
  colors: {
    navy: '#1b2a4a',
    teal: '#13a0a6',
    tealOscuro: '#0b7f85',
    tealSuave: '#e6f5f6',
    textoSuave: '#5f6b7e',
    textoApagado: '#b3bdc9',
    fondo: '#f3f6f8',
    superficie: '#ffffff',
    linea: '#e3e8ee',
  },
  chartSeries: [
    '#dc2626', // rojo
    '#2563eb', // azul
    '#16a34a', // verde
    '#eab308', // amarillo
    '#9333ea', // morado
    '#ea580c', // naranja
    '#0b7f85', // teal
    '#db2777', // rosa
  ],
} as const

export function colorSerie(idx: number): string {
  if (idx < DESIGN_TOKENS.chartSeries.length) {
    return DESIGN_TOKENS.chartSeries[idx]
  }
  return `hsl(${Math.round((idx * 137.5) % 360)}, 70%, 45%)`
}
