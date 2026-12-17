import { useEffect, useState } from 'react'
import { API_BASE_URL } from '../services/api'
import { obtenerDashboardReportes, urlExportarExcel } from '../services/reportes.service'
import type { DashboardReportesData, VistaDashboard } from '../types/reportes'
import { desplazarDias, fechaHoyLocal, rangoSemana } from '../utils/dates'
import AtencionesConsultorioReport from './AtencionesConsultorioReport'
import ConsultasPorDiaReport from './ConsultasPorDiaReport'
import KpiCards from './KpiCards'

interface DashboardProps {
  vista: VistaDashboard
}

function crearEstadoVacio(desde: string, hasta: string): DashboardReportesData {
  return {
    filtros: { desde, hasta, area_id: null, cedula_medico: null },
    kpis: {
      total_llamados: 0,
      total_consultas: 0,
      total_finalizados: 0,
      medicos_con_actividad: 0,
      consultorios_con_actividad: 0,
      dias_con_actividad: 0,
      promedio_consultas_dia: 0,
      promedio_espera_min: 0,
      duracion_promedio_min: 0,
      medico_top: null,
      consultorio_top: null,
    },
    consultas_por_dia: [],
    atenciones_por_consultorio: [],
  }
}

export default function Dashboard({ vista }: DashboardProps) {
  const hoy = fechaHoyLocal()
  const semanaHoy = rangoSemana(hoy)

  const [fecha, setFecha] = useState(hoy)
  const [recarga, setRecarga] = useState(0)

  const [estadoCarga, setEstadoCarga] = useState<{
    clave: string
    datos: DashboardReportesData | null
    error: string | null
  }>({ clave: '', datos: null, error: null })

  const { desde, hasta } = rangoSemana(fecha)
  const esSemanaActual = desde === semanaHoy.desde

  const claveActual = `${desde}|${hasta}|${recarga}`
  const cargando = estadoCarga.clave !== claveActual
  const datos = estadoCarga.datos ?? crearEstadoVacio(desde, hasta)
  const { error } = estadoCarga
  const hayDatos =
    datos.consultas_por_dia.length > 0 || datos.atenciones_por_consultorio.length > 0

  useEffect(() => {
    let cancelado = false

    obtenerDashboardReportes({
      desde,
      hasta,
    })
      .then((res) => {
        if (cancelado) return
        setEstadoCarga({ clave: claveActual, datos: res, error: null })
      })
      .catch(() => {
        if (cancelado) return
        setEstadoCarga({
          clave: claveActual,
          datos: null,
          error: `Sin conexión con el backend (${API_BASE_URL}). Los datos aparecerán automáticamente cuando la API esté disponible.`,
        })
      })

    return () => {
      cancelado = true
    }
  }, [desde, hasta, claveActual])

  const irSemanaAnterior = () => {
    setFecha((actual) => desplazarDias(actual, -7))
  }

  const irSemanaSiguiente = () => {
    if (esSemanaActual) return
    const siguiente = desplazarDias(fecha, 7)
    setFecha(siguiente > hoy ? hoy : siguiente)
  }

  return (
    <div className="dashboard">
      {/* Barra superior por semana (Lun – Dom) */}
      <div className="dashboard-top">
        <span className="dashboard-note">
          Semana del <b>{desde}</b> al <b>{hasta}</b> (Lun – Dom).
        </span>

        <div className="dashboard-controls">
          <button
            type="button"
            className="secondary"
            aria-label="Semana anterior"
            onClick={irSemanaAnterior}
          >
            ← Anterior
          </button>

          <input
            type="date"
            aria-label="Seleccionar fecha de la semana"
            value={fecha}
            max={hoy}
            onChange={(e) => {
              if (e.target.value) setFecha(e.target.value)
            }}
          />

          <button
            type="button"
            className="secondary"
            aria-label="Semana siguiente"
            disabled={esSemanaActual}
            onClick={irSemanaSiguiente}
          >
            Siguiente →
          </button>

          <button
            type="button"
            className={`secondary ${esSemanaActual ? 'active-chip' : ''}`}
            onClick={() => setFecha(hoy)}
          >
            Esta semana
          </button>

          <button
            type="button"
            className="secondary"
            disabled={cargando}
            onClick={() => setRecarga((n) => n + 1)}
          >
            {cargando ? 'Actualizando…' : '↻ Actualizar'}
          </button>

          <button
            type="button"
            className="secondary"
            disabled={!hayDatos || Boolean(error)}
            onClick={() => {
              window.location.href = urlExportarExcel({ desde, hasta })
            }}
          >
            Exportar Excel
          </button>
        </div>
      </div>

      {error && <div className="notice error">{error}</div>}

      <KpiCards kpis={datos.kpis} desde={datos.filtros.desde} hasta={datos.filtros.hasta} />

      {(vista === 'general' || vista === 'consultas-dia') && (
        <ConsultasPorDiaReport
          datos={datos.consultas_por_dia}
          desde={datos.filtros.desde}
          hasta={datos.filtros.hasta}
        />
      )}

      {(vista === 'general' || vista === 'atenciones-consultorio') && (
        <AtencionesConsultorioReport
          datos={datos.atenciones_por_consultorio}
          desde={datos.filtros.desde}
          hasta={datos.filtros.hasta}
        />
      )}

      {vista === 'general' && (
        <section className="card future-card" aria-label="Espacio para tercer reporte">
          <div>
            <div className="eyebrow">Próxima iteración</div>
            <h3>Espacio reservado para Reporte 3</h3>
            <p>
              La arquitectura del dashboard está preparada para añadir el reporte consolidado
              (tiempos de espera, duración promedio y comparativa por área) cuando lo definan.
            </p>
          </div>
          <span className="hora-badge">En espera</span>
        </section>
      )}
    </div>
  )
}
