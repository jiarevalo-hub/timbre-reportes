const DIAS_CORTO = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb']
const DIAS_LARGO = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']

/** Devuelve una fecha local en formato YYYY-MM-DD */
export function formatearISOLocal(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/** Devuelve la fecha local de hoy en formato YYYY-MM-DD */
export function fechaHoyLocal(): string {
  return formatearISOLocal(new Date())
}

/** Resta o suma días a una fecha base y devuelve YYYY-MM-DD */
export function desplazarDias(isoFecha: string, deltaDias: number): string {
  const [y, m, d] = isoFecha.split('-').map(Number)
  const fecha = new Date(y, m - 1, d + deltaDias)
  return formatearISOLocal(fecha)
}

/** Devuelve el rango Lunes–Domingo (YYYY-MM-DD) de la semana que contiene `isoFecha` */
export function rangoSemana(isoFecha: string): { desde: string; hasta: string } {
  const [y, m, d] = isoFecha.split('-').map(Number)
  const date = new Date(y, m - 1, d)
  const offsetDesdeLunes = (date.getDay() + 6) % 7
  const desde = desplazarDias(isoFecha, -offsetDesdeLunes)
  const hasta = desplazarDias(desde, 6)
  return { desde, hasta }
}

/** Genera la lista inclusiva de fechas YYYY-MM-DD entre desde y hasta */
export function rangoFechas(desde: string, hasta: string): string[] {
  if (!desde || !hasta || desde > hasta) return []
  const resultado: string[] = []
  let actual = desde
  let limite = 0
  while (actual <= hasta && limite < 366) {
    resultado.push(actual)
    actual = desplazarDias(actual, 1)
    limite += 1
  }
  return resultado
}

/** Nombre corto del día de la semana, ej: "Lun", "Mar", "Mié" */
export function nombreDiaCorto(isoFecha: string): string {
  const [y, m, d] = isoFecha.split('-').map(Number)
  const date = new Date(y, m - 1, d)
  return DIAS_CORTO[date.getDay()]
}

/** Nombre completo del día de la semana, ej: "Lunes", "Martes" */
export function nombreDiaLargo(isoFecha: string): string {
  const [y, m, d] = isoFecha.split('-').map(Number)
  const date = new Date(y, m - 1, d)
  return DIAS_LARGO[date.getDay()]
}

/** Fecha corta dd/mm, ej: "18/12" */
export function formatearFechaCorta(isoFecha: string): string {
  const [, m, d] = isoFecha.split('-').map(Number)
  return `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}`
}

/** Formato legible corto para gráficas y tablas, ej: "Jue 17/12" */
export function formatearDiaCorto(isoFecha: string): string {
  const [y, m, d] = isoFecha.split('-').map(Number)
  const date = new Date(y, m - 1, d)
  return `${DIAS_CORTO[date.getDay()]} ${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}`
}

/** Formato legible completo para tabla, ej: "Jue 17/12/2026" */
export function formatearDiaCompleto(isoFecha: string): string {
  const [y, m, d] = isoFecha.split('-').map(Number)
  const date = new Date(y, m - 1, d)
  return `${DIAS_CORTO[date.getDay()]} ${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y}`
}
