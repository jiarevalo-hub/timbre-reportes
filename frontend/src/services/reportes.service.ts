import type {
  ApiConsultorioMedicoDia,
  ApiEnvelope,
  ApiMedicoPorDia,
  ApiReporteConsolidado,
  AtencionConsultorioDia,
  AtencionMedicoConsultorio,
  ConsultaMedicoDia,
  DashboardReportesData,
  FiltrosReporte,
} from '../types/reportes'
import { API_BASE_URL, apiClient } from './api'

function construirParams(filtros: FiltrosReporte): Record<string, string | number> {
  const params: Record<string, string | number> = {
    fecha_inicio: filtros.desde,
    fecha_fin: filtros.hasta,
  }
  if (filtros.area_id) params.area_id = filtros.area_id
  if (filtros.cedula_medico) params.cedula_medico = filtros.cedula_medico
  return params
}

/**
 * URL directa al endpoint de exportación Excel (.xlsx) del backend Go.
 * Si no se envían filtros, descarga TODA la data disponible sin recorte de fechas.
 */
export function urlExportarExcel(filtros?: Partial<FiltrosReporte>): string {
  const search = new URLSearchParams()
  if (filtros?.desde) search.set('fecha_inicio', filtros.desde)
  if (filtros?.hasta) search.set('fecha_fin', filtros.hasta)
  if (filtros?.area_id) search.set('area_id', String(filtros.area_id))
  if (filtros?.cedula_medico) search.set('cedula_medico', filtros.cedula_medico)
  const qs = search.toString()
  return qs
    ? `${API_BASE_URL}/reportes/exportar-excel?${qs}`
    : `${API_BASE_URL}/reportes/exportar-excel`
}

/**
 * Consulta los endpoints reales del backend Go en paralelo y construye
 * la vista consolidada para los KPIs, Reporte 1 y Reporte 2.
 */
export async function obtenerDashboardReportes(
  filtros: FiltrosReporte,
): Promise<DashboardReportesData> {
  const params = construirParams(filtros)

  const [resMedicoDia, resConsultorioDia, resConsolidado] = await Promise.all([
    apiClient.get<ApiEnvelope<ApiMedicoPorDia[]>>('/reportes/medico-por-dia', { params }),
    apiClient.get<ApiEnvelope<ApiConsultorioMedicoDia[]>>(
      '/reportes/consultorio-medico-por-dia',
      { params },
    ),
    apiClient.get<ApiEnvelope<ApiReporteConsolidado>>('/reportes/consolidado', { params }),
  ])

  const listaMedicoDia = resMedicoDia.data?.data ?? []
  const listaConsultorioDia = resConsultorioDia.data?.data ?? []
  const consolidado = resConsolidado.data?.data

  // Mapas auxiliares de área tomados desde `consolidado.detalle_completo`
  const areaPorMedicoDia = new Map<string, string>()
  const areaPorMedicoConsultorio = new Map<string, string>()
  const areaPorConsultorio = new Map<string, string>()

  for (const det of consolidado?.detalle_completo ?? []) {
    if (!det.area) continue
    areaPorMedicoDia.set(`${det.medico}|${det.dia}`, det.area)
    areaPorMedicoConsultorio.set(`${det.medico}|${det.consultorio}`, det.area)
    areaPorConsultorio.set(det.consultorio, det.area)
  }

  // Reporte 1: Médico, día y consultas/atenciones
  const consultas_por_dia: ConsultaMedicoDia[] = listaMedicoDia
    .map((item) => ({
      cedula_medico: item.cedula_medico,
      nombre_doctor: item.medico,
      area: areaPorMedicoDia.get(`${item.medico}|${item.dia}`) ?? 'SIN ÁREA',
      fecha: item.dia,
      llamados: item.total_llamados,
      consultas: item.total_atenciones,
      finalizados: item.total_finalizados,
    }))
    .sort((a, b) => b.fecha.localeCompare(a.fecha) || b.consultas - a.consultas)

  // Reporte 2: Médico, consultorio y atenciones (por día + consolidado semanal)
  const atenciones_consultorio_por_dia: AtencionConsultorioDia[] = []
  const mapaMedicoConsultorio = new Map<string, AtencionMedicoConsultorio>()
  const totalesConsultorio = new Map<
    string,
    { numero_consultorio: string; area: string; total: number }
  >()

  for (const item of listaConsultorioDia) {
    const key = `${item.cedula_medico}|${item.consultorio}`
    const area =
      areaPorMedicoConsultorio.get(`${item.medico}|${item.consultorio}`) ??
      areaPorConsultorio.get(item.consultorio) ??
      'SIN ÁREA'

    atenciones_consultorio_por_dia.push({
      cedula_medico: item.cedula_medico,
      nombre_doctor: item.medico,
      numero_consultorio: item.consultorio,
      area,
      fecha: item.dia,
      llamados: item.total_llamados,
      atenciones: item.total_atenciones,
    })

    const existente = mapaMedicoConsultorio.get(key)
    if (existente) {
      existente.llamados += item.total_llamados
      existente.atenciones += item.total_atenciones
    } else {
      mapaMedicoConsultorio.set(key, {
        cedula_medico: item.cedula_medico,
        nombre_doctor: item.medico,
        numero_consultorio: item.consultorio,
        area,
        llamados: item.total_llamados,
        atenciones: item.total_atenciones,
      })
    }

    const totCons = totalesConsultorio.get(item.consultorio)
    if (totCons) {
      totCons.total += item.total_atenciones
    } else {
      totalesConsultorio.set(item.consultorio, {
        numero_consultorio: item.consultorio,
        area,
        total: item.total_atenciones,
      })
    }
  }

  const atenciones_por_consultorio = Array.from(mapaMedicoConsultorio.values()).sort(
    (a, b) => b.atenciones - a.atenciones || a.nombre_doctor.localeCompare(b.nombre_doctor),
  )

  // Totales por médico para KPI de médico más activo
  const totalesMedico = new Map<
    string,
    { cedula_medico: string; nombre_doctor: string; total: number }
  >()
  const diasUnicos = new Set<string>()

  for (const fila of consultas_por_dia) {
    diasUnicos.add(fila.fecha)
    const tot = totalesMedico.get(fila.cedula_medico)
    if (tot) {
      tot.total += fila.consultas
    } else {
      totalesMedico.set(fila.cedula_medico, {
        cedula_medico: fila.cedula_medico,
        nombre_doctor: fila.nombre_doctor,
        total: fila.consultas,
      })
    }
  }

  const medicoTop =
    Array.from(totalesMedico.values()).sort((a, b) => b.total - a.total)[0] ?? null
  const consultorioTop =
    Array.from(totalesConsultorio.values()).sort((a, b) => b.total - a.total)[0] ?? null

  const kpisApi = consolidado?.kpis
  const totalConsultas =
    kpisApi?.total_atenciones ??
    consultas_por_dia.reduce((acc, f) => acc + f.consultas, 0)
  const totalLlamados =
    kpisApi?.total_llamados ??
    consultas_por_dia.reduce((acc, f) => acc + f.llamados, 0)
  const totalFinalizados =
    kpisApi?.total_finalizados ??
    consultas_por_dia.reduce((acc, f) => acc + f.finalizados, 0)
  const diasConActividad = diasUnicos.size

  return {
    filtros,
    kpis: {
      total_llamados: totalLlamados,
      total_consultas: totalConsultas,
      total_finalizados: totalFinalizados,
      medicos_con_actividad: kpisApi?.medicos_con_llamados ?? totalesMedico.size,
      consultorios_con_actividad:
        kpisApi?.consultorios_usados ?? totalesConsultorio.size,
      dias_con_actividad: diasConActividad,
      promedio_consultas_dia:
        diasConActividad > 0 ? Math.round((totalConsultas / diasConActividad) * 10) / 10 : 0,
      promedio_espera_min: kpisApi?.promedio_espera_min ?? 0,
      duracion_promedio_min: kpisApi?.duracion_promedio_min ?? 0,
      medico_top: medicoTop,
      consultorio_top: consultorioTop,
    },
    consultas_por_dia,
    atenciones_por_consultorio,
    atenciones_consultorio_por_dia,
  }
}
