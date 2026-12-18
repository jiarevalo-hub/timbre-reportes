export interface FiltrosReporte {
  desde: string // YYYY-MM-DD (enviado como fecha_inicio al backend Go)
  hasta: string // YYYY-MM-DD (enviado como fecha_fin al backend Go)
  area_id?: number | null
  cedula_medico?: string | null
}

/* ==========================================================================
   Tipos crudos del backend Go (`origin/feat/backend`)
   ========================================================================== */

export interface ApiEnvelope<T> {
  data: T
}

export interface ApiMedicoPorDia {
  cedula_medico: string
  medico: string
  dia: string // YYYY-MM-DD
  total_llamados: number
  total_atenciones: number
  total_finalizados: number
}

export interface ApiConsultorioMedicoDia {
  consultorio: string
  cedula_medico: string
  medico: string
  dia: string // YYYY-MM-DD
  total_llamados: number
  total_atenciones: number
}

export interface ApiKPIsResumen {
  total_llamados: number
  total_atenciones: number
  total_finalizados: number
  medicos_con_llamados: number
  consultorios_usados: number
  promedio_espera_min: number
  duracion_promedio_min: number
  duracion_total_min: number
  duracion_minima_min: number
  duracion_maxima_min: number
}

export interface ApiResumenArea {
  area: string
  total_llamados: number
  total_atenciones: number
  duracion_promedio_min: number
}

export interface ApiTendenciaDia {
  dia: string
  total_llamados: number
  total_atenciones: number
  total_finalizados: number
  duracion_promedio_min: number
}

export interface ApiDetalleConsolidado {
  dia: string
  area: string
  consultorio: string
  medico: string
  total_llamados: number
  total_atenciones: number
  total_finalizados: number
  duracion_promedio_min: number
  duracion_total_min: number
  espera_promedio_min: number
}

export interface ApiReporteConsolidado {
  kpis: ApiKPIsResumen
  por_area: ApiResumenArea[]
  tendencia_diaria: ApiTendenciaDia[]
  detalle_completo: ApiDetalleConsolidado[]
}

/* ==========================================================================
   Modelos normalizados para los componentes del Dashboard
   ========================================================================== */

/** Reporte 1: El médico, el día y cuántas consultas/atenciones tuvo */
export interface ConsultaMedicoDia {
  cedula_medico: string
  nombre_doctor: string
  area: string
  fecha: string // YYYY-MM-DD
  llamados: number
  consultas: number // total_atenciones
  finalizados: number
}

/** Reporte 2: El médico, el consultorio y cuántas atenciones hubo (resumen semanal) */
export interface AtencionMedicoConsultorio {
  cedula_medico: string
  nombre_doctor: string
  numero_consultorio: string
  area: string
  llamados: number
  atenciones: number
}

/** Reporte 2 desglosado por día para la gráfica semanal (Lun – Dom) */
export interface AtencionConsultorioDia {
  cedula_medico: string
  nombre_doctor: string
  numero_consultorio: string
  area: string
  fecha: string // YYYY-MM-DD
  llamados: number
  atenciones: number
}

export interface DashboardKpis {
  total_llamados: number
  total_consultas: number
  total_finalizados: number
  medicos_con_actividad: number
  consultorios_con_actividad: number
  dias_con_actividad: number
  promedio_consultas_dia: number
  promedio_espera_min: number
  duracion_promedio_min: number
  medico_top: {
    cedula_medico: string
    nombre_doctor: string
    total: number
  } | null
  consultorio_top: {
    numero_consultorio: string
    area: string
    total: number
  } | null
}

export interface DashboardReportesData {
  filtros: FiltrosReporte
  kpis: DashboardKpis
  consultas_por_dia: ConsultaMedicoDia[]
  atenciones_por_consultorio: AtencionMedicoConsultorio[]
  atenciones_consultorio_por_dia: AtencionConsultorioDia[]
}

export type VistaDashboard = 'general' | 'consultas-dia' | 'atenciones-consultorio'
