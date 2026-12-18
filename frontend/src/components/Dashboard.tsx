import { useEffect, useMemo, useState } from 'react'
import { API_BASE_URL } from '../services/api'
import { obtenerDashboardReportes, urlExportarExcel } from '../services/reportes.service'
import type { DashboardReportesData, VistaDashboard } from '../types/reportes'
import {
  desplazarDias,
  fechaHoyLocal,
  formatearDiaCompleto,
  formatearFechaCorta,
  nombreDiaLargo,
  rangoFechas,
  rangoSemana,
} from '../utils/dates'
import AtencionesConsultorioReport from './AtencionesConsultorioReport'
import ConsultasPorDiaReport from './ConsultasPorDiaReport'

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
    atenciones_consultorio_por_dia: [],
  }
}

export default function Dashboard({ vista }: DashboardProps) {
  const hoy = fechaHoyLocal()
  const semanaHoy = rangoSemana(hoy)

  const [fecha, setFecha] = useState(hoy)
  const [diaSeleccionado, setDiaSeleccionado] = useState<string | null>(null)
  const [recarga, setRecarga] = useState(0)

  const [estadoCarga, setEstadoCarga] = useState<{
    clave: string
    datos: DashboardReportesData | null
    error: string | null
  }>({ clave: '', datos: null, error: null })

  const { desde, hasta } = rangoSemana(fecha)
  const esSemanaActual = desde === semanaHoy.desde
  const diasSemana = useMemo(() => rangoFechas(desde, hasta), [desde, hasta])

  const claveActual = `${desde}|${hasta}|${recarga}`
  const cargando = estadoCarga.clave !== claveActual
  const datos = estadoCarga.datos ?? crearEstadoVacio(desde, hasta)
  const { error } = estadoCarga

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

  // Resumen por cada día de la semana (Lunes a Domingo) para las tarjetas interactivas
  const resumenPorDia = useMemo(() => {
    const mapa = new Map<string, { atenciones: number; medicos: Set<string> }>()
    for (const d of diasSemana) {
      mapa.set(d, { atenciones: 0, medicos: new Set() })
    }
    for (const fila of datos.consultas_por_dia) {
      const acc = mapa.get(fila.fecha)
      if (!acc) continue
      acc.atenciones += fila.consultas
      acc.medicos.add(fila.cedula_medico)
    }
    return diasSemana.map((iso) => {
      const info = mapa.get(iso)
      return {
        fecha: iso,
        nombre: nombreDiaLargo(iso),
        fechaCorta: formatearFechaCorta(iso),
        atenciones: info?.atenciones ?? 0,
        medicos: info?.medicos.size ?? 0,
      }
    })
  }, [diasSemana, datos.consultas_por_dia])

  const totalAtencionesSemana = useMemo(
    () => resumenPorDia.reduce((acc, d) => acc + d.atenciones, 0),
    [resumenPorDia],
  )

  // Filtrado de datos al día elegido (si no hay día elegido, muestra toda la semana)
  const diaActivoValido =
    diaSeleccionado && diasSemana.includes(diaSeleccionado) ? diaSeleccionado : null

  const consultasFiltradas = useMemo(() => {
    if (!diaActivoValido) return datos.consultas_por_dia
    return datos.consultas_por_dia.filter((f) => f.fecha === diaActivoValido)
  }, [datos.consultas_por_dia, diaActivoValido])

  const consultoriosDiariosFiltrados = useMemo(() => {
    if (!diaActivoValido) return datos.atenciones_consultorio_por_dia
    return datos.atenciones_consultorio_por_dia.filter((f) => f.fecha === diaActivoValido)
  }, [datos.atenciones_consultorio_por_dia, diaActivoValido])

  const irSemanaAnterior = () => {
    setDiaSeleccionado(null)
    setFecha((actual) => desplazarDias(actual, -7))
  }

  const irSemanaSiguiente = () => {
    if (esSemanaActual) return
    setDiaSeleccionado(null)
    const siguiente = desplazarDias(fecha, 7)
    setFecha(siguiente > hoy ? hoy : siguiente)
  }

  const toggleDia = (iso: string) => {
    setDiaSeleccionado((actual) => (actual === iso ? null : iso))
  }

  return (
    <div className="dashboard">
      {/* Barra superior por semana (Lun – Dom) */}
      <div className="dashboard-top">
        <span className="dashboard-note">
          {diaActivoValido ? (
            <>
              Mostrando día: <b>{formatearDiaCompleto(diaActivoValido)}</b> (semana del {desde} al{' '}
              {hasta})
            </>
          ) : (
            <>
              Semana del <b>{desde}</b> al <b>{hasta}</b> (Lunes – Domingo)
            </>
          )}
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
            value={diaActivoValido ?? fecha}
            max={hoy}
            onChange={(e) => {
              if (e.target.value) {
                setFecha(e.target.value)
                setDiaSeleccionado(e.target.value)
              }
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
            className={`secondary ${esSemanaActual && !diaActivoValido ? 'active-chip' : ''}`}
            onClick={() => {
              setFecha(hoy)
              setDiaSeleccionado(null)
            }}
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
            disabled={Boolean(error)}
            onClick={() => {
              window.location.href = urlExportarExcel()
            }}
          >
            Exportar Excel (Todo)
          </button>
        </div>
      </div>

      {error && <div className="notice error">{error}</div>}

      {/* Selector de días de la semana (Lunes a Domingo) */}
      <section className="week-days-section" aria-label="Filtrar por día de la semana">
        <div className="week-days-header">
          <span className="week-days-title">Filtrar por día (Lunes a Domingo)</span>
          <button
            type="button"
            className={`secondary week-all-btn ${!diaActivoValido ? 'active-chip' : ''}`}
            onClick={() => setDiaSeleccionado(null)}
          >
            Toda la semana ({totalAtencionesSemana})
          </button>
        </div>

        <div className="week-days-grid">
          {resumenPorDia.map((d) => {
            const activo = diaActivoValido === d.fecha
            const esHoy = d.fecha === hoy
            return (
              <button
                key={d.fecha}
                type="button"
                className={`card week-day-card ${activo ? 'active' : ''} ${
                  d.atenciones === 0 ? 'empty' : ''
                }`}
                onClick={() => toggleDia(d.fecha)}
                aria-pressed={activo}
              >
                <div className="week-day-top">
                  <small>{d.nombre}</small>
                  <span className="week-day-date">
                    {d.fechaCorta}
                    {esHoy ? ' · Hoy' : ''}
                  </span>
                </div>
                <strong>{d.atenciones}</strong>
                <span className="week-day-sub">
                  {d.atenciones === 0
                    ? 'Sin atenciones'
                    : `${d.medicos} ${d.medicos === 1 ? 'médico' : 'médicos'}`}
                </span>
              </button>
            )
          })}
        </div>
      </section>

      {(vista === 'general' || vista === 'consultas-dia') && (
        <ConsultasPorDiaReport
          datos={consultasFiltradas}
          desde={desde}
          hasta={hasta}
          fechaActiva={diaActivoValido ?? fecha}
          diaSeleccionado={diaActivoValido}
        />
      )}

      {(vista === 'general' || vista === 'atenciones-consultorio') && (
        <AtencionesConsultorioReport
          datosDiarios={consultoriosDiariosFiltrados}
          desde={desde}
          hasta={hasta}
          fechaActiva={diaActivoValido ?? fecha}
          diaSeleccionado={diaActivoValido}
        />
      )}
    </div>
  )
}
