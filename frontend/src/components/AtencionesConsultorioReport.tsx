import { useMemo, useState } from 'react'
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { colorSerie, DESIGN_TOKENS } from '../tokens'
import type {
  AtencionConsultorioDia,
  AtencionMedicoConsultorio,
} from '../types/reportes'
import { nombreDiaCorto, rangoFechas } from '../utils/dates'
import { descargarCsv } from '../utils/exportCsv'

interface Props {
  datos: AtencionMedicoConsultorio[]
  datosDiarios: AtencionConsultorioDia[]
  desde: string
  hasta: string
  fechaActiva: string
}

type ModoGrafica = 'medico_consultorio' | 'por_consultorio'
type OrdenColumna = 'medico' | 'consultorio' | 'area' | 'atenciones'

interface TooltipEntry {
  name?: string
  value?: number
  color?: string
}

interface CustomTooltipProps {
  active?: boolean
  label?: string
  payload?: TooltipEntry[]
}

interface TopTickProps {
  x?: number
  y?: number
  payload?: { value?: string; index?: number }
  fechaActiva: string
  fechas: string[]
}

const TOP_VISIBLE = 5

function TickDiaTop({ x = 0, y = 0, payload, fechaActiva, fechas }: TopTickProps) {
  const idx = payload?.index ?? -1
  const esActivo = idx >= 0 && fechas[idx] === fechaActiva

  return (
    <text
      x={x}
      y={y - 10}
      textAnchor="middle"
      fill={esActivo ? DESIGN_TOKENS.colors.tealOscuro : DESIGN_TOKENS.colors.textoSuave}
      fontSize={13}
      fontWeight={800}
    >
      {payload?.value ?? ''}
    </text>
  )
}

function TooltipSemanaConsultorio({ active, label, payload }: CustomTooltipProps) {
  if (!active || !payload?.length) return null

  return (
    <div className="cem-tooltip">
      <div className="cem-tooltip-title">{label}</div>
      {payload.map((item) => {
        const valor = Number(item.value ?? 0)
        return (
          <div key={item.name} className="cem-tooltip-row">
            <span className="cem-tooltip-name">
              <span
                className="tooltip-swatch"
                style={{ background: item.color ?? DESIGN_TOKENS.colors.teal }}
              />
              <span>
                {item.name}: {valor} {valor === 1 ? 'atención' : 'atenciones'}
              </span>
            </span>
          </div>
        )
      })}
    </div>
  )
}

function nombreCortoMedico(nombreCompleto: string): string {
  const partes = nombreCompleto.trim().split(/\s+/)
  if (partes.length >= 2) return `${partes[0]} ${partes[partes.length - 1]}`
  return nombreCompleto
}

export default function AtencionesConsultorioReport({
  datos,
  datosDiarios,
  desde,
  hasta,
  fechaActiva,
}: Props) {
  const [modoGrafica, setModoGrafica] = useState<ModoGrafica>('por_consultorio')
  const [ocultosPorModo, setOcultosPorModo] = useState<
    Record<ModoGrafica, Record<string, boolean>>
  >({
    medico_consultorio: {},
    por_consultorio: {},
  })
  const [busqueda, setBusqueda] = useState('')
  const [ordenPor, setOrdenPor] = useState<OrdenColumna>('atenciones')
  const [ordenAsc, setOrdenAsc] = useState(false)

  // Ranking de series (consultorios o combinaciones médico–consultorio) para colores y Top 5
  const seriesRank = useMemo(() => {
    const mapa = new Map<string, { key: string; etiqueta: string; total: number }>()

    for (const fila of datosDiarios) {
      const key =
        modoGrafica === 'por_consultorio'
          ? `cons:${fila.numero_consultorio}`
          : `med:${fila.cedula_medico}|cons:${fila.numero_consultorio}`

      const etiqueta =
        modoGrafica === 'por_consultorio'
          ? `Cons. ${fila.numero_consultorio}`
          : `${nombreCortoMedico(fila.nombre_doctor)} · C${fila.numero_consultorio}`

      const actual = mapa.get(key)
      if (actual) {
        actual.total += fila.atenciones
      } else {
        mapa.set(key, { key, etiqueta, total: fila.atenciones })
      }
    }

    return Array.from(mapa.values())
      .sort((a, b) => b.total - a.total || a.etiqueta.localeCompare(b.etiqueta))
      .map((item, idx) => ({
        ...item,
        color: colorSerie(idx),
        visiblePorDefecto: idx < TOP_VISIBLE,
      }))
  }, [datosDiarios, modoGrafica])

  // Pivot diario (Lun – Dom) para la gráfica semanal
  const serieGrafica = useMemo(() => {
    const fechas = rangoFechas(desde, hasta)
    const fechasConDatos = Array.from(new Set(datosDiarios.map((d) => d.fecha))).sort()
    const ejeFechas = fechas.length > 0 && fechas.length <= 31 ? fechas : fechasConDatos

    const porFecha = new Map<string, Record<string, number | string>>()
    for (const f of ejeFechas) {
      const punto: Record<string, number | string> = {
        fecha: f,
        etiqueta: nombreDiaCorto(f),
      }
      for (const s of seriesRank) {
        punto[s.key] = 0
      }
      porFecha.set(f, punto)
    }

    for (const fila of datosDiarios) {
      const punto = porFecha.get(fila.fecha)
      if (!punto) continue
      const key =
        modoGrafica === 'por_consultorio'
          ? `cons:${fila.numero_consultorio}`
          : `med:${fila.cedula_medico}|cons:${fila.numero_consultorio}`
      punto[key] = Number(punto[key] ?? 0) + fila.atenciones
    }

    return Array.from(porFecha.values())
  }, [datosDiarios, desde, hasta, modoGrafica, seriesRank])

  const ocultosActuales = ocultosPorModo[modoGrafica]

  const esVisible = (key: string, defaultVisible: boolean): boolean => {
    if (key in ocultosActuales) return !ocultosActuales[key]
    return defaultVisible
  }

  const alternarSerie = (key: string, defaultVisible: boolean) => {
    setOcultosPorModo((prev) => ({
      ...prev,
      [modoGrafica]: {
        ...prev[modoGrafica],
        [key]: esVisible(key, defaultVisible),
      },
    }))
  }

  const fechasEje = useMemo(
    () => serieGrafica.map((p) => String(p.fecha)),
    [serieGrafica],
  )
  const muchasSeries = seriesRank.length > 6

  // Filtrado y ordenamiento de la tabla
  const filasTabla = useMemo(() => {
    const q = busqueda.trim().toLowerCase()
    const filtradas = q
      ? datos.filter(
          (f) =>
            f.nombre_doctor.toLowerCase().includes(q) ||
            f.cedula_medico.toLowerCase().includes(q) ||
            f.numero_consultorio.toLowerCase().includes(q) ||
            f.area.toLowerCase().includes(q),
        )
      : datos

    const dir = ordenAsc ? 1 : -1
    return [...filtradas].sort((a, b) => {
      switch (ordenPor) {
        case 'medico':
          return a.nombre_doctor.localeCompare(b.nombre_doctor) * dir
        case 'consultorio':
          return (
            a.numero_consultorio.localeCompare(b.numero_consultorio, undefined, {
              numeric: true,
            }) * dir
          )
        case 'area':
          return a.area.localeCompare(b.area) * dir
        case 'atenciones':
        default:
          return (a.atenciones - b.atenciones) * dir
      }
    })
  }, [datos, busqueda, ordenPor, ordenAsc])

  const totalAtenciones = useMemo(
    () => filasTabla.reduce((acc, f) => acc + f.atenciones, 0),
    [filasTabla],
  )
  const totalLlamados = useMemo(
    () => filasTabla.reduce((acc, f) => acc + f.llamados, 0),
    [filasTabla],
  )

  const cambiarOrden = (col: OrdenColumna) => {
    if (ordenPor === col) {
      setOrdenAsc((prev) => !prev)
    } else {
      setOrdenPor(col)
      setOrdenAsc(col !== 'atenciones')
    }
  }

  const indicadorOrden = (col: OrdenColumna) => {
    if (ordenPor !== col) return '↕'
    return ordenAsc ? '↑' : '↓'
  }

  const exportarCsv = () => {
    descargarCsv(
      `reporte_atenciones_medico_consultorio_${desde}_a_${hasta}.csv`,
      ['Médico', 'Cédula', 'Consultorio', 'Área', 'Llamados', 'Atenciones', 'Participación (%)'],
      filasTabla.map((f) => [
        f.nombre_doctor,
        f.cedula_medico,
        `Consultorio ${f.numero_consultorio}`,
        f.area,
        f.llamados,
        f.atenciones,
        totalAtenciones > 0 ? `${((f.atenciones / totalAtenciones) * 100).toFixed(1)}%` : '0%',
      ]),
    )
  }

  return (
    <section
      className="report-section"
      aria-label="Reporte de atenciones por médico y consultorio"
    >
      {/* Tarjeta de gráfica semanal */}
      <article className="card">
        <div className="list-heading">
          <div>
            <h2>Reporte 2 · Atenciones por médico y consultorio</h2>
            <small className="chart-subtitle">
              Semana del {desde} al {hasta}
              {seriesRank.length > TOP_VISIBLE
                ? ` · Mostrando Top ${TOP_VISIBLE} (clic en la leyenda para mostrar otros)`
                : ''}
            </small>
          </div>

          <select
            className="chart-select"
            aria-label="Agrupación de gráfica de atenciones"
            value={modoGrafica}
            onChange={(e) => setModoGrafica(e.target.value as ModoGrafica)}
          >
            <option value="por_consultorio">Agrupado por consultorio</option>
            <option value="medico_consultorio">Por médico y consultorio</option>
          </select>
        </div>

        {serieGrafica.length > 0 && seriesRank.length > 0 ? (
          <div className={`chart-with-legend ${muchasSeries ? 'legend-bottom' : ''}`}>
            <div
              className="chart-side-legend"
              role="group"
              aria-label="Filtrar consultorios en gráfica"
            >
              {seriesRank.map((s) => {
                const activo = esVisible(s.key, s.visiblePorDefecto)
                return (
                  <button
                    key={s.key}
                    type="button"
                    className={`side-legend-item ${activo ? '' : 'inactive'}`}
                    onClick={() => alternarSerie(s.key, s.visiblePorDefecto)}
                  >
                    <span className="side-legend-dot" style={{ background: s.color }} />
                    <span className="side-legend-label">
                      {s.etiqueta} ({s.total})
                    </span>
                  </button>
                )
              })}
            </div>

            <div className="chart-canvas-wrap">
              <div className="chart-box">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={serieGrafica}
                    margin={{ top: 26, right: 22, left: 4, bottom: 12 }}
                  >
                    <CartesianGrid stroke={DESIGN_TOKENS.colors.linea} />
                    <XAxis
                      dataKey="etiqueta"
                      orientation="top"
                      axisLine={{ stroke: DESIGN_TOKENS.colors.linea }}
                      tickLine={false}
                      padding={{ left: 10, right: 10 }}
                      tick={<TickDiaTop fechaActiva={fechaActiva} fechas={fechasEje} />}
                    />
                    <YAxis
                      allowDecimals={false}
                      width={36}
                      axisLine={{ stroke: DESIGN_TOKENS.colors.linea }}
                      tickLine={false}
                      tick={{ fill: DESIGN_TOKENS.colors.textoSuave, fontSize: 13 }}
                    />
                    <Tooltip
                      content={<TooltipSemanaConsultorio />}
                      cursor={{ stroke: DESIGN_TOKENS.colors.linea, strokeWidth: 1.5 }}
                    />
                    {seriesRank.map((s) =>
                      esVisible(s.key, s.visiblePorDefecto) ? (
                        <Line
                          key={s.key}
                          type="monotone"
                          dataKey={s.key}
                          name={`${s.etiqueta} (${s.total})`}
                          stroke={s.color}
                          strokeWidth={3}
                          dot={{ r: 5, fill: s.color, stroke: '#ffffff', strokeWidth: 2 }}
                          activeDot={{
                            r: 7,
                            fill: s.color,
                            stroke: '#ffffff',
                            strokeWidth: 2,
                          }}
                        />
                      ) : null,
                    )}
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        ) : (
          <div className="list-empty">
            No hay atenciones registradas para el rango y filtros seleccionados.
          </div>
        )}
      </article>

      {/* Tarjeta de tabla */}
      <article className="card">
        <div className="list-heading">
          <div>
            <h2>Detalle por médico y consultorio</h2>
            <small className="chart-subtitle">
              Médico, número de consultorio y atenciones registradas ({filasTabla.length}{' '}
              {filasTabla.length === 1 ? 'combinación' : 'combinaciones'})
            </small>
          </div>

          <div className="list-heading-actions">
            <input
              type="search"
              className="table-search"
              placeholder="Buscar médico, consultorio o área…"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
            />
            <button
              type="button"
              className="secondary"
              disabled={!filasTabla.length}
              onClick={exportarCsv}
            >
              Exportar CSV
            </button>
          </div>
        </div>

        {filasTabla.length > 0 ? (
          <div className="table-wrap">
            <table className="stats-table">
              <thead>
                <tr>
                  <th>
                    <button
                      type="button"
                      className="th-sort"
                      onClick={() => cambiarOrden('medico')}
                    >
                      Médico {indicadorOrden('medico')}
                    </button>
                  </th>
                  <th>
                    <button
                      type="button"
                      className="th-sort"
                      onClick={() => cambiarOrden('consultorio')}
                    >
                      Consultorio {indicadorOrden('consultorio')}
                    </button>
                  </th>
                  <th>
                    <button
                      type="button"
                      className="th-sort"
                      onClick={() => cambiarOrden('area')}
                    >
                      Área {indicadorOrden('area')}
                    </button>
                  </th>
                  <th>Llamados</th>
                  <th>
                    <button
                      type="button"
                      className="th-sort"
                      onClick={() => cambiarOrden('atenciones')}
                    >
                      Atenciones {indicadorOrden('atenciones')}
                    </button>
                  </th>
                  <th>Participación</th>
                </tr>
              </thead>

              <tbody>
                {filasTabla.map((fila) => {
                  const pct =
                    totalAtenciones > 0
                      ? Math.round((fila.atenciones / totalAtenciones) * 1000) / 10
                      : 0
                  return (
                    <tr key={`${fila.cedula_medico}-${fila.numero_consultorio}`}>
                      <td>
                        <div className="cell-doctor">
                          <b>{fila.nombre_doctor}</b>
                          <small>Céd. {fila.cedula_medico}</small>
                        </div>
                      </td>
                      <td>
                        <span className="hora-badge">Consultorio {fila.numero_consultorio}</span>
                      </td>
                      <td>{fila.area}</td>
                      <td>{fila.llamados}</td>
                      <td>
                        <span className="count-pill">{fila.atenciones}</span>
                      </td>
                      <td>
                        <div className="inline-bar-cell">
                          <div className="bar-track">
                            <div
                              className="bar-fill"
                              style={{ width: `${Math.min(100, pct)}%` }}
                            />
                          </div>
                          <span className="inline-bar-pct">{pct.toFixed(1)}%</span>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>

              <tfoot>
                <tr>
                  <td colSpan={3}>Total de la semana</td>
                  <td>{totalLlamados}</td>
                  <td>{totalAtenciones}</td>
                  <td>100%</td>
                </tr>
              </tfoot>
            </table>
          </div>
        ) : (
          <div className="list-empty">No se encontraron registros con los filtros actuales.</div>
        )}

        <details className="table-help">
          <summary>¿Cómo se calcula este reporte?</summary>
          <ul>
            <li>
              <b>Médico y Consultorio:</b> agrupación de <code>llamados_consultorio</code> por{' '}
              <code>cedula_medico</code> y <code>numero_consultorio</code>.
            </li>
            <li>
              <b>Atenciones:</b> cantidad de atenciones registradas por ese médico en dicho
              consultorio durante la semana seleccionada.
            </li>
            <li>
              <b>Participación:</b> porcentaje que representa cada combinación sobre el total de
              atenciones visibles en la tabla.
            </li>
          </ul>
        </details>
      </article>
    </section>
  )
}
