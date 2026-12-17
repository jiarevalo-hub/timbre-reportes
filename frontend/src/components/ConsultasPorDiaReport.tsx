import { useMemo, useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { colorSerie, DESIGN_TOKENS } from '../tokens'
import type { ConsultaMedicoDia } from '../types/reportes'
import {
  formatearDiaCompleto,
  nombreDiaCorto,
  rangoFechas,
} from '../utils/dates'
import { descargarCsv } from '../utils/exportCsv'

interface Props {
  datos: ConsultaMedicoDia[]
  desde: string
  hasta: string
  fechaActiva: string
}

type ModoGrafica = 'lineas' | 'barras' | 'total_diario'
type OrdenColumna = 'fecha' | 'medico' | 'area' | 'consultas'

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

function TooltipConsultas({ active, label, payload }: CustomTooltipProps) {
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

export default function ConsultasPorDiaReport({
  datos,
  desde,
  hasta,
  fechaActiva,
}: Props) {
  const [modoGrafica, setModoGrafica] = useState<ModoGrafica>('lineas')
  const [ocultos, setOcultos] = useState<Record<string, boolean>>({})
  const [busqueda, setBusqueda] = useState('')
  const [ordenPor, setOrdenPor] = useState<OrdenColumna>('fecha')
  const [ordenAsc, setOrdenAsc] = useState(false)

  // Ranking de médicos por total de consultas en el periodo (para colores y Top 5)
  const medicosRank = useMemo(() => {
    const mapa = new Map<
      string,
      { cedula: string; nombre: string; area: string; total: number }
    >()
    for (const fila of datos) {
      const actual = mapa.get(fila.cedula_medico)
      if (actual) {
        actual.total += fila.consultas
      } else {
        mapa.set(fila.cedula_medico, {
          cedula: fila.cedula_medico,
          nombre: fila.nombre_doctor,
          area: fila.area,
          total: fila.consultas,
        })
      }
    }
    return Array.from(mapa.values())
      .sort((a, b) => b.total - a.total)
      .map((item, idx) => ({
        ...item,
        color: colorSerie(idx),
        visiblePorDefecto: idx < TOP_VISIBLE,
      }))
  }, [datos])

  // Datos pivotados por fecha para la gráfica de líneas / barras
  const serieGrafica = useMemo(() => {
    const fechas = rangoFechas(desde, hasta)
    const fechasConDatos = Array.from(new Set(datos.map((d) => d.fecha))).sort()
    const ejeFechas = fechas.length > 0 && fechas.length <= 31 ? fechas : fechasConDatos

    const porFecha = new Map<string, Record<string, number | string>>()
    for (const f of ejeFechas) {
      const punto: Record<string, number | string> = {
        fecha: f,
        etiqueta: nombreDiaCorto(f),
        total_dia: 0,
      }
      for (const m of medicosRank) {
        punto[m.cedula] = 0
      }
      porFecha.set(f, punto)
    }

    for (const fila of datos) {
      const punto = porFecha.get(fila.fecha)
      if (!punto) continue
      punto[fila.cedula_medico] = Number(punto[fila.cedula_medico] ?? 0) + fila.consultas
      punto.total_dia = Number(punto.total_dia ?? 0) + fila.consultas
    }

    return Array.from(porFecha.values())
  }, [datos, desde, hasta, medicosRank])

  const esVisible = (cedula: string, defaultVisible: boolean): boolean => {
    if (cedula in ocultos) return !ocultos[cedula]
    return defaultVisible
  }

  const alternarMedico = (cedula: string, defaultVisible: boolean) => {
    setOcultos((prev) => ({
      ...prev,
      [cedula]: esVisible(cedula, defaultVisible),
    }))
  }

  // Filtrado y ordenamiento de la tabla
  const filasTabla = useMemo(() => {
    const q = busqueda.trim().toLowerCase()
    const filtradas = q
      ? datos.filter(
          (f) =>
            f.nombre_doctor.toLowerCase().includes(q) ||
            f.cedula_medico.toLowerCase().includes(q) ||
            f.area.toLowerCase().includes(q) ||
            f.fecha.includes(q),
        )
      : datos

    const dir = ordenAsc ? 1 : -1
    return [...filtradas].sort((a, b) => {
      switch (ordenPor) {
        case 'medico':
          return a.nombre_doctor.localeCompare(b.nombre_doctor) * dir
        case 'area':
          return a.area.localeCompare(b.area) * dir
        case 'consultas':
          return (a.consultas - b.consultas) * dir
        case 'fecha':
        default: {
          const cmp = a.fecha.localeCompare(b.fecha)
          if (cmp !== 0) return cmp * dir
          return (b.consultas - a.consultas)
        }
      }
    })
  }, [datos, busqueda, ordenPor, ordenAsc])

  const maxConsultasFila = useMemo(
    () => filasTabla.reduce((max, f) => Math.max(max, f.consultas), 0),
    [filasTabla],
  )
  const totalConsultasTabla = useMemo(
    () => filasTabla.reduce((acc, f) => acc + f.consultas, 0),
    [filasTabla],
  )
  const totalLlamadosTabla = useMemo(
    () => filasTabla.reduce((acc, f) => acc + f.llamados, 0),
    [filasTabla],
  )
  const totalFinalizadosTabla = useMemo(
    () => filasTabla.reduce((acc, f) => acc + f.finalizados, 0),
    [filasTabla],
  )

  const cambiarOrden = (col: OrdenColumna) => {
    if (ordenPor === col) {
      setOrdenAsc((prev) => !prev)
    } else {
      setOrdenPor(col)
      setOrdenAsc(col === 'medico' || col === 'area')
    }
  }

  const indicadorOrden = (col: OrdenColumna) => {
    if (ordenPor !== col) return '↕'
    return ordenAsc ? '↑' : '↓'
  }

  const exportarCsv = () => {
    descargarCsv(
      `reporte_consultas_medico_dia_${desde}_a_${hasta}.csv`,
      ['Médico', 'Cédula', 'Área', 'Día', 'Llamados', 'Atenciones', 'Finalizados'],
      filasTabla.map((f) => [
        f.nombre_doctor,
        f.cedula_medico,
        f.area,
        f.fecha,
        f.llamados,
        f.consultas,
        f.finalizados,
      ]),
    )
  }

  const fechasEje = useMemo(
    () => serieGrafica.map((p) => String(p.fecha)),
    [serieGrafica],
  )
  const muchosMedicos = medicosRank.length > 6

  return (
    <section className="report-section" aria-label="Reporte de consultas por médico y día">
      {/* Tarjeta de gráfica */}
      <article className="card">
        <div className="list-heading">
          <div>
            <h2>Reporte 1 · Consultas por médico y día</h2>
            <small className="chart-subtitle">
              Semana del {desde} al {hasta}
              {modoGrafica !== 'total_diario' && medicosRank.length > TOP_VISIBLE
                ? ` · Mostrando Top ${TOP_VISIBLE} médicos (clic en la leyenda para mostrar otros)`
                : ''}
            </small>
          </div>

          <select
            className="chart-select"
            aria-label="Tipo de gráfica de consultas por día"
            value={modoGrafica}
            onChange={(e) => setModoGrafica(e.target.value as ModoGrafica)}
          >
            <option value="lineas">Líneas por médico y día</option>
            <option value="barras">Barras por médico y día</option>
            <option value="total_diario">Total acumulado por día</option>
          </select>
        </div>

        {serieGrafica.length > 0 && medicosRank.length > 0 ? (
          <div
            className={`chart-with-legend ${
              modoGrafica === 'total_diario' || muchosMedicos ? 'legend-bottom' : ''
            }`}
          >
            {modoGrafica !== 'total_diario' && (
              <div
                className="chart-side-legend"
                role="group"
                aria-label="Filtrar médicos en gráfica"
              >
                {medicosRank.map((m) => {
                  const activo = esVisible(m.cedula, m.visiblePorDefecto)
                  return (
                    <button
                      key={m.cedula}
                      type="button"
                      className={`side-legend-item ${activo ? '' : 'inactive'}`}
                      onClick={() => alternarMedico(m.cedula, m.visiblePorDefecto)}
                    >
                      <span className="side-legend-dot" style={{ background: m.color }} />
                      <span className="side-legend-label">
                        {m.nombre} ({m.total})
                      </span>
                    </button>
                  )
                })}
              </div>
            )}

            <div className="chart-canvas-wrap">
              <div className="chart-box">
                <ResponsiveContainer width="100%" height="100%">
                  {modoGrafica === 'lineas' ? (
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
                        content={<TooltipConsultas />}
                        cursor={{ stroke: DESIGN_TOKENS.colors.linea, strokeWidth: 1.5 }}
                      />
                      {medicosRank.map((m) =>
                        esVisible(m.cedula, m.visiblePorDefecto) ? (
                          <Line
                            key={m.cedula}
                            type="monotone"
                            dataKey={m.cedula}
                            name={`${m.nombre} (${m.total})`}
                            stroke={m.color}
                            strokeWidth={3}
                            dot={{ r: 5, fill: m.color, stroke: '#ffffff', strokeWidth: 2 }}
                            activeDot={{
                              r: 7,
                              fill: m.color,
                              stroke: '#ffffff',
                              strokeWidth: 2,
                            }}
                          />
                        ) : null,
                      )}
                    </LineChart>
                  ) : modoGrafica === 'barras' ? (
                    <BarChart
                      data={serieGrafica}
                      margin={{ top: 26, right: 22, left: 4, bottom: 12 }}
                    >
                      <CartesianGrid stroke={DESIGN_TOKENS.colors.linea} />
                      <XAxis
                        dataKey="etiqueta"
                        orientation="top"
                        axisLine={{ stroke: DESIGN_TOKENS.colors.linea }}
                        tickLine={false}
                        tick={<TickDiaTop fechaActiva={fechaActiva} fechas={fechasEje} />}
                      />
                      <YAxis
                        allowDecimals={false}
                        width={36}
                        axisLine={{ stroke: DESIGN_TOKENS.colors.linea }}
                        tickLine={false}
                        tick={{ fill: DESIGN_TOKENS.colors.textoSuave, fontSize: 13 }}
                      />
                      <Tooltip content={<TooltipConsultas />} />
                      {medicosRank.map((m) =>
                        esVisible(m.cedula, m.visiblePorDefecto) ? (
                          <Bar
                            key={m.cedula}
                            dataKey={m.cedula}
                            name={`${m.nombre} (${m.total})`}
                            fill={m.color}
                            radius={[6, 6, 0, 0]}
                          />
                        ) : null,
                      )}
                    </BarChart>
                  ) : (
                    <BarChart
                      data={serieGrafica}
                      margin={{ top: 26, right: 22, left: 4, bottom: 12 }}
                    >
                      <CartesianGrid stroke={DESIGN_TOKENS.colors.linea} />
                      <XAxis
                        dataKey="etiqueta"
                        orientation="top"
                        axisLine={{ stroke: DESIGN_TOKENS.colors.linea }}
                        tickLine={false}
                        tick={<TickDiaTop fechaActiva={fechaActiva} fechas={fechasEje} />}
                      />
                      <YAxis
                        allowDecimals={false}
                        width={36}
                        axisLine={{ stroke: DESIGN_TOKENS.colors.linea }}
                        tickLine={false}
                        tick={{ fill: DESIGN_TOKENS.colors.textoSuave, fontSize: 13 }}
                      />
                      <Tooltip content={<TooltipConsultas />} />
                      <Bar
                        dataKey="total_dia"
                        name="Total de atenciones"
                        fill={DESIGN_TOKENS.colors.teal}
                        radius={[8, 8, 0, 0]}
                      />
                    </BarChart>
                  )}
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        ) : (
          <div className="list-empty">
            No hay consultas registradas para el rango y filtros seleccionados.
          </div>
        )}
      </article>

      {/* Tarjeta de tabla */}
      <article className="card">
        <div className="list-heading">
          <div>
            <h2>Detalle diario por médico</h2>
            <small className="chart-subtitle">
              Médico, día y cantidad de consultas realizadas ({filasTabla.length}{' '}
              {filasTabla.length === 1 ? 'registro' : 'registros'})
            </small>
          </div>

          <div className="list-heading-actions">
            <input
              type="search"
              className="table-search"
              placeholder="Buscar médico, cédula o fecha…"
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
                      onClick={() => cambiarOrden('area')}
                    >
                      Área {indicadorOrden('area')}
                    </button>
                  </th>
                  <th>
                    <button
                      type="button"
                      className="th-sort"
                      onClick={() => cambiarOrden('fecha')}
                    >
                      Día {indicadorOrden('fecha')}
                    </button>
                  </th>
                  <th>
                    <button
                      type="button"
                      className="th-sort"
                      onClick={() => cambiarOrden('consultas')}
                    >
                      Atenciones {indicadorOrden('consultas')}
                    </button>
                  </th>
                  <th>Llamados</th>
                  <th>Finalizados</th>
                  <th>Volumen relativo</th>
                </tr>
              </thead>

              <tbody>
                {filasTabla.map((fila) => {
                  const pct =
                    maxConsultasFila > 0
                      ? Math.round((fila.consultas / maxConsultasFila) * 100)
                      : 0
                  return (
                    <tr key={`${fila.cedula_medico}-${fila.fecha}`}>
                      <td>
                        <div className="cell-doctor">
                          <b>{fila.nombre_doctor}</b>
                          <small>Céd. {fila.cedula_medico}</small>
                        </div>
                      </td>
                      <td>
                        <span className="hora-badge">{fila.area}</span>
                      </td>
                      <td>{formatearDiaCompleto(fila.fecha)}</td>
                      <td>
                        <span className="count-pill">{fila.consultas}</span>
                      </td>
                      <td>{fila.llamados}</td>
                      <td>{fila.finalizados}</td>
                      <td>
                        <div className="inline-bar-cell">
                          <div className="bar-track">
                            <div className="bar-fill" style={{ width: `${pct}%` }} />
                          </div>
                          <span className="inline-bar-pct">{pct}%</span>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>

              <tfoot>
                <tr>
                  <td colSpan={3}>Total de la semana</td>
                  <td>{totalConsultasTabla}</td>
                  <td>{totalLlamadosTabla}</td>
                  <td>{totalFinalizadosTabla}</td>
                  <td>—</td>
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
              <b>Médico:</b> identificado mediante <code>medicos.numero_cedula</code> y su nombre
              registrado en <code>medicos.nombre_doctor</code>.
            </li>
            <li>
              <b>Día:</b> fecha calendario del llamado tomada de{' '}
              <code>llamados_consultorio.fecha_hora_llamado</code> (zona horaria local).
            </li>
            <li>
              <b>Consultas realizadas:</b> total de consultas registradas para ese médico en el
              día indicado.
            </li>
          </ul>
        </details>
      </article>
    </section>
  )
}
