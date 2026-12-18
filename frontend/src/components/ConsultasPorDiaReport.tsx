import { useMemo, useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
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
  formatearDiaCorto,
  formatearFechaCorta,
  nombreDiaCorto,
  nombreDiaLargo,
  rangoFechas,
} from '../utils/dates'
import { descargarCsv } from '../utils/exportCsv'

interface Props {
  datos: ConsultaMedicoDia[]
  desde: string
  hasta: string
  fechaActiva: string
  diaSeleccionado: string | null
}

type ModoGrafica = 'medico_dia' | 'lineas' | 'total_diario'
type OrdenColumna = 'medico' | 'total'

interface BarraMedicoDia {
  key: string
  etiqueta: string
  medico: string
  cedula: string
  dia: string
  area: string
  consultas: number
  llamados: number
  finalizados: number
}

interface FilaMedicoSemana {
  cedula: string
  nombre: string
  porDia: Record<string, number>
  total: number
}

interface TooltipBarraProps {
  active?: boolean
  payload?: Array<{ payload?: BarraMedicoDia }>
}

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

function nombreCortoMedico(nombreCompleto: string): string {
  const limpio = nombreCompleto.trim()
  const partes = limpio.split(/\s+/)
  if (partes.length >= 3 && /^(dr\.?|dra\.?)$/i.test(partes[0])) {
    return `${partes[0]} ${partes[1]} ${partes[partes.length - 1]}`
  }
  if (partes.length >= 2) {
    return `${partes[0]} ${partes[partes.length - 1]}`
  }
  return limpio
}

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

function TooltipMedicoDia({ active, payload }: TooltipBarraProps) {
  const item = payload?.[0]?.payload
  if (!active || !item) return null

  return (
    <div className="cem-tooltip">
      <div className="cem-tooltip-title">{item.medico}</div>
      <div className="cem-tooltip-row">
        <span>Día</span>
        <b>{item.dia}</b>
      </div>
      <div className="cem-tooltip-row">
        <span>Atenciones</span>
        <b>{item.consultas}</b>
      </div>
      <div className="cem-tooltip-row">
        <span>Llamados / Finalizados</span>
        <b>
          {item.llamados} / {item.finalizados}
        </b>
      </div>
    </div>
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
  diaSeleccionado,
}: Props) {
  const [modoGrafica, setModoGrafica] = useState<ModoGrafica>('medico_dia')
  const [ocultos, setOcultos] = useState<Record<string, boolean>>({})
  const [busqueda, setBusqueda] = useState('')
  const [ordenPor, setOrdenPor] = useState<OrdenColumna>('total')
  const [ordenAsc, setOrdenAsc] = useState(false)

  const diasSemana = useMemo(() => rangoFechas(desde, hasta), [desde, hasta])

  // Modo efectivo: si el usuario eligió un solo día, la gráfica siempre es por médico y día
  const modoEfectivo: ModoGrafica = diaSeleccionado ? 'medico_dia' : modoGrafica

  // Barras horizontales por Nombre del Médico y Día
  const barrasMedicoDia = useMemo<BarraMedicoDia[]>(() => {
    const ordenado = [...datos].sort(
      (a, b) => b.consultas - a.consultas || b.fecha.localeCompare(a.fecha),
    )
    const limite = diaSeleccionado ? ordenado.length : 15
    return ordenado.slice(0, limite).map((fila) => ({
      key: `${fila.cedula_medico}-${fila.fecha}`,
      etiqueta: `${nombreCortoMedico(fila.nombre_doctor)} · ${formatearDiaCorto(fila.fecha)}`,
      medico: fila.nombre_doctor,
      cedula: fila.cedula_medico,
      dia: formatearDiaCompleto(fila.fecha),
      area: fila.area,
      consultas: fila.consultas,
      llamados: fila.llamados,
      finalizados: fila.finalizados,
    }))
  }, [datos, diaSeleccionado])

  // Agrupación matriz para la tabla: Filas = Médico, Columnas = Días (Lunes a Domingo)
  const medicosSemana = useMemo<FilaMedicoSemana[]>(() => {
    const mapa = new Map<string, FilaMedicoSemana>()
    for (const fila of datos) {
      let actual = mapa.get(fila.cedula_medico)
      if (!actual) {
        actual = {
          cedula: fila.cedula_medico,
          nombre: fila.nombre_doctor,
          porDia: {},
          total: 0,
        }
        mapa.set(fila.cedula_medico, actual)
      }
      actual.porDia[fila.fecha] = (actual.porDia[fila.fecha] ?? 0) + fila.consultas
      actual.total += fila.consultas
    }
    return Array.from(mapa.values()).sort((a, b) => b.total - a.total)
  }, [datos])

  // Ranking de médicos para modo líneas semanal
  const medicosRank = useMemo(
    () =>
      medicosSemana.map((item, idx) => ({
        cedula: item.cedula,
        nombre: item.nombre,
        total: item.total,
        color: colorSerie(idx),
        visiblePorDefecto: idx < TOP_VISIBLE,
      })),
    [medicosSemana],
  )

  // Serie semanal por día para modo líneas / total diario
  const serieGrafica = useMemo(() => {
    return diasSemana.map((iso) => {
      const punto: Record<string, number | string> = {
        fecha: iso,
        etiqueta: `${nombreDiaCorto(iso)} ${formatearFechaCorta(iso)}`,
        total_dia: 0,
      }
      for (const m of medicosSemana) {
        const val = m.porDia[iso] ?? 0
        punto[m.cedula] = val
        punto.total_dia = Number(punto.total_dia) + val
      }
      return punto
    })
  }, [diasSemana, medicosSemana])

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

  // Filtrado y ordenamiento de la tabla matriz Médico × Días
  const filasTabla = useMemo(() => {
    const q = busqueda.trim().toLowerCase()
    const filtradas = q
      ? medicosSemana.filter(
          (f) => f.nombre.toLowerCase().includes(q) || f.cedula.toLowerCase().includes(q),
        )
      : medicosSemana

    const dir = ordenAsc ? 1 : -1
    return [...filtradas].sort((a, b) => {
      if (ordenPor === 'medico') {
        return a.nombre.localeCompare(b.nombre) * dir
      }
      return (a.total - b.total) * dir
    })
  }, [medicosSemana, busqueda, ordenPor, ordenAsc])

  const totalesPorDiaTabla = useMemo(() => {
    const res: Record<string, number> = {}
    for (const iso of diasSemana) {
      res[iso] = filasTabla.reduce((acc, f) => acc + (f.porDia[iso] ?? 0), 0)
    }
    return res
  }, [diasSemana, filasTabla])

  const granTotalTabla = useMemo(
    () => filasTabla.reduce((acc, f) => acc + f.total, 0),
    [filasTabla],
  )

  const cambiarOrden = (col: OrdenColumna) => {
    if (ordenPor === col) {
      setOrdenAsc((prev) => !prev)
    } else {
      setOrdenPor(col)
      setOrdenAsc(col === 'medico')
    }
  }

  const indicadorOrden = (col: OrdenColumna) => {
    if (ordenPor !== col) return '↕'
    return ordenAsc ? '↑' : '↓'
  }

  const exportarCsv = () => {
    const sufijo = diaSeleccionado ? diaSeleccionado : `${desde}_a_${hasta}`
    const cabecerasDias = diasSemana.map(
      (iso) => `${nombreDiaLargo(iso)} ${formatearFechaCorta(iso)}`,
    )
    descargarCsv(
      `reporte_medico_por_dia_${sufijo}.csv`,
      ['Médico', 'Cédula', ...cabecerasDias, 'Total'],
      filasTabla.map((f) => [
        f.nombre,
        f.cedula,
        ...diasSemana.map((iso) => f.porDia[iso] ?? 0),
        f.total,
      ]),
    )
  }

  const fechasEje = useMemo(() => serieGrafica.map((p) => String(p.fecha)), [serieGrafica])
  const muchosMedicos = medicosRank.length > 6
  const alturaBarras = Math.max(300, Math.min(720, barrasMedicoDia.length * 36 + 48))

  return (
    <section className="report-section" aria-label="Reporte de consultas por médico y día">
      {/* Tarjeta de gráfica */}
      <article className="card">
        <div className="list-heading">
          <div>
            <h2>Reporte 1 · Consultas por nombre de médico y día</h2>
            <small className="chart-subtitle">
              {diaSeleccionado
                ? `Día seleccionado: ${formatearDiaCompleto(diaSeleccionado)} (${barrasMedicoDia.length} ${
                    barrasMedicoDia.length === 1 ? 'médico' : 'médicos'
                  } con consultas)`
                : `Semana del ${desde} al ${hasta} · Nombre del médico y día de atención`}
            </small>
          </div>

          {!diaSeleccionado && (
            <select
              className="chart-select"
              aria-label="Tipo de gráfica de consultas por día"
              value={modoGrafica}
              onChange={(e) => setModoGrafica(e.target.value as ModoGrafica)}
            >
              <option value="medico_dia">Por nombre de médico y día</option>
              <option value="lineas">Líneas semanal por médico</option>
              <option value="total_diario">Total acumulado por día</option>
            </select>
          )}
        </div>

        {barrasMedicoDia.length > 0 ? (
          modoEfectivo === 'medico_dia' ? (
            <div style={{ width: '100%', height: alturaBarras }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={barrasMedicoDia}
                  layout="vertical"
                  margin={{ top: 8, right: 28, left: 16, bottom: 8 }}
                >
                  <CartesianGrid
                    stroke={DESIGN_TOKENS.colors.linea}
                    strokeDasharray="3 3"
                    horizontal={false}
                  />
                  <XAxis
                    type="number"
                    allowDecimals={false}
                    tick={{ fill: DESIGN_TOKENS.colors.textoSuave, fontSize: 13 }}
                    stroke={DESIGN_TOKENS.colors.linea}
                  />
                  <YAxis
                    type="category"
                    dataKey="etiqueta"
                    width={245}
                    tick={{ fill: DESIGN_TOKENS.colors.navy, fontSize: 12, fontWeight: 700 }}
                    stroke={DESIGN_TOKENS.colors.linea}
                  />
                  <Tooltip content={<TooltipMedicoDia />} />
                  <Bar dataKey="consultas" name="Atenciones" radius={[0, 8, 8, 0]} barSize={20}>
                    {barrasMedicoDia.map((entry, idx) => (
                      <Cell key={entry.key} fill={colorSerie(idx)} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div
              className={`chart-with-legend ${
                modoEfectivo === 'total_diario' || muchosMedicos ? 'legend-bottom' : ''
              }`}
            >
              {modoEfectivo !== 'total_diario' && (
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
                    {modoEfectivo === 'lineas' ? (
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
          )
        ) : (
          <div className="list-empty">
            No hay consultas registradas para{' '}
            {diaSeleccionado ? formatearDiaCompleto(diaSeleccionado) : 'esta semana'}.
          </div>
        )}
      </article>

      {/* Tarjeta de tabla: Matriz Médico (filas) × Días con nombre y fecha (columnas) */}
      <article className="card">
        <div className="list-heading">
          <div>
            <h2>Detalle diario por médico</h2>
            <small className="chart-subtitle">
              Nombre del médico y atenciones por día ({filasTabla.length}{' '}
              {filasTabla.length === 1 ? 'médico' : 'médicos'})
            </small>
          </div>

          <div className="list-heading-actions">
            <input
              type="search"
              className="table-search"
              placeholder="Buscar médico o cédula…"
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
                  {diasSemana.map((iso) => (
                    <th
                      key={iso}
                      className={`day-col-cell ${diaSeleccionado === iso ? 'day-col-active' : ''}`}
                    >
                      {nombreDiaLargo(iso)}
                      <br />
                      <small>{formatearFechaCorta(iso)}</small>
                    </th>
                  ))}
                  <th className="day-col-cell">
                    <button
                      type="button"
                      className="th-sort"
                      onClick={() => cambiarOrden('total')}
                    >
                      Total {indicadorOrden('total')}
                    </button>
                  </th>
                </tr>
              </thead>

              <tbody>
                {filasTabla.map((fila) => (
                  <tr key={fila.cedula}>
                    <td>
                      <div className="cell-doctor">
                        <b>{fila.nombre}</b>
                        <small>Céd. {fila.cedula}</small>
                      </div>
                    </td>
                    {diasSemana.map((iso) => {
                      const val = fila.porDia[iso] ?? 0
                      return (
                        <td
                          key={iso}
                          className={`day-col-cell ${diaSeleccionado === iso ? 'day-col-active' : ''}`}
                        >
                          {val > 0 ? <span className="count-pill">{val}</span> : '—'}
                        </td>
                      )
                    })}
                    <td className="day-col-cell">
                      <b>{fila.total}</b>
                    </td>
                  </tr>
                ))}
              </tbody>

              <tfoot>
                <tr>
                  <td>Total por día</td>
                  {diasSemana.map((iso) => (
                    <td
                      key={iso}
                      className={`day-col-cell ${diaSeleccionado === iso ? 'day-col-active' : ''}`}
                    >
                      {totalesPorDiaTabla[iso] ?? 0}
                    </td>
                  ))}
                  <td className="day-col-cell">
                    <b>{granTotalTabla}</b>
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        ) : (
          <div className="list-empty">No se encontraron médicos con los filtros actuales.</div>
        )}
      </article>
    </section>
  )
}
