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
import type { AtencionConsultorioDia } from '../types/reportes'
import {
  formatearDiaCompleto,
  formatearFechaCorta,
  nombreDiaCorto,
  nombreDiaLargo,
  rangoFechas,
} from '../utils/dates'
import { descargarCsv } from '../utils/exportCsv'

interface Props {
  datosDiarios: AtencionConsultorioDia[]
  desde: string
  hasta: string
  fechaActiva: string
  diaSeleccionado: string | null
}

type ModoGrafica = 'barras_dia' | 'lineas_dia'
type OrdenColumna = 'consultorio' | 'total'

interface FilaConsultorioSemana {
  consultorio: string
  porDia: Record<string, number>
  total: number
}

interface BarraConsultorioDia {
  consultorio: string
  etiqueta: string
  atenciones: number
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

interface TooltipBarraConsProps {
  active?: boolean
  payload?: Array<{ payload?: BarraConsultorioDia }>
  diaLabel: string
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

function TooltipDiaConsultorio({ active, payload, diaLabel }: TooltipBarraConsProps) {
  const item = payload?.[0]?.payload
  if (!active || !item) return null

  return (
    <div className="cem-tooltip">
      <div className="cem-tooltip-title">{item.etiqueta}</div>
      <div className="cem-tooltip-row">
        <span>Día</span>
        <b>{diaLabel}</b>
      </div>
      <div className="cem-tooltip-row">
        <span>Atenciones</span>
        <b>{item.atenciones}</b>
      </div>
    </div>
  )
}

export default function AtencionesConsultorioReport({
  datosDiarios,
  desde,
  hasta,
  fechaActiva,
  diaSeleccionado,
}: Props) {
  const [modoGrafica, setModoGrafica] = useState<ModoGrafica>('barras_dia')
  const [ocultos, setOcultos] = useState<Record<string, boolean>>({})
  const [busqueda, setBusqueda] = useState('')
  const [ordenPor, setOrdenPor] = useState<OrdenColumna>('total')
  const [ordenAsc, setOrdenAsc] = useState(false)

  const diasSemana = useMemo(() => rangoFechas(desde, hasta), [desde, hasta])

  // Agrupación limpia solo por Consultorio y día (Lunes a Domingo)
  const consultoriosSemana = useMemo<FilaConsultorioSemana[]>(() => {
    const mapa = new Map<string, FilaConsultorioSemana>()

    for (const item of datosDiarios) {
      let actual = mapa.get(item.numero_consultorio)
      if (!actual) {
        actual = {
          consultorio: item.numero_consultorio,
          porDia: {},
          total: 0,
        }
        mapa.set(item.numero_consultorio, actual)
      }
      actual.porDia[item.fecha] = (actual.porDia[item.fecha] ?? 0) + item.atenciones
      actual.total += item.atenciones
    }

    return Array.from(mapa.values()).sort((a, b) => b.total - a.total)
  }, [datosDiarios])

  // Series por consultorio para la gráfica semanal Lunes–Domingo
  const seriesRank = useMemo(
    () =>
      consultoriosSemana.map((c, idx) => ({
        key: `cons_${c.consultorio}`,
        consultorio: c.consultorio,
        etiqueta: `Consultorio ${c.consultorio}`,
        total: c.total,
        color: colorSerie(idx),
        visiblePorDefecto: idx < TOP_VISIBLE,
      })),
    [consultoriosSemana],
  )

  const serieSemanal = useMemo(() => {
    return diasSemana.map((iso) => {
      const punto: Record<string, string | number> = {
        fecha: iso,
        etiqueta: `${nombreDiaCorto(iso)} ${formatearFechaCorta(iso)}`,
      }
      for (const s of seriesRank) {
        const cons = consultoriosSemana.find((c) => c.consultorio === s.consultorio)
        punto[s.key] = cons?.porDia[iso] ?? 0
      }
      return punto
    })
  }, [diasSemana, seriesRank, consultoriosSemana])

  // Barras por consultorio cuando hay un día específico seleccionado
  const barrasDia = useMemo<BarraConsultorioDia[]>(
    () =>
      consultoriosSemana.map((c) => ({
        consultorio: c.consultorio,
        etiqueta: `Consultorio ${c.consultorio}`,
        atenciones: c.total,
      })),
    [consultoriosSemana],
  )

  const esVisible = (key: string, defaultVisible: boolean): boolean => {
    if (key in ocultos) return !ocultos[key]
    return defaultVisible
  }

  const alternarSerie = (key: string, defaultVisible: boolean) => {
    setOcultos((prev) => ({
      ...prev,
      [key]: esVisible(key, defaultVisible),
    }))
  }

  // Filtrado y ordenamiento de la tabla Consultorio × Días
  const filasTabla = useMemo(() => {
    const q = busqueda.trim().toLowerCase()
    const filtradas = q
      ? consultoriosSemana.filter(
          (f) =>
            f.consultorio.toLowerCase().includes(q) ||
            `consultorio ${f.consultorio}`.toLowerCase().includes(q),
        )
      : consultoriosSemana

    const dir = ordenAsc ? 1 : -1
    return [...filtradas].sort((a, b) => {
      if (ordenPor === 'consultorio') {
        return a.consultorio.localeCompare(b.consultorio, undefined, { numeric: true }) * dir
      }
      return (a.total - b.total) * dir
    })
  }, [consultoriosSemana, busqueda, ordenPor, ordenAsc])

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
      setOrdenAsc(col === 'consultorio')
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
      `reporte_consultorio_por_dia_${sufijo}.csv`,
      ['Consultorio', ...cabecerasDias, 'Total'],
      filasTabla.map((f) => [
        `Consultorio ${f.consultorio}`,
        ...diasSemana.map((iso) => f.porDia[iso] ?? 0),
        f.total,
      ]),
    )
  }

  const fechasEje = useMemo(() => serieSemanal.map((p) => String(p.fecha)), [serieSemanal])
  const muchasSeries = seriesRank.length > 6
  const alturaBarrasDia = Math.max(300, Math.min(680, barrasDia.length * 36 + 48))

  return (
    <section
      className="report-section"
      aria-label="Reporte por consultorio y atención por día de lunes a domingo"
    >
      {/* Tarjeta de gráfica */}
      <article className="card">
        <div className="list-heading">
          <div>
            <h2>Reporte 2 · Atenciones por consultorio y día (Lunes a Domingo)</h2>
            <small className="chart-subtitle">
              {diaSeleccionado
                ? `Día seleccionado: ${formatearDiaCompleto(diaSeleccionado)} (${barrasDia.length} ${
                    barrasDia.length === 1 ? 'consultorio' : 'consultorios'
                  })`
                : `Semana del ${desde} al ${hasta} · Consultorios de Lunes a Domingo${
                    seriesRank.length > TOP_VISIBLE
                      ? ` · Top ${TOP_VISIBLE} visibles (clic en la leyenda para alternar)`
                      : ''
                  }`}
            </small>
          </div>

          {!diaSeleccionado && (
            <select
              className="chart-select"
              aria-label="Tipo de gráfica por consultorio y día"
              value={modoGrafica}
              onChange={(e) => setModoGrafica(e.target.value as ModoGrafica)}
            >
              <option value="barras_dia">Barras por consultorio (Lun–Dom)</option>
              <option value="lineas_dia">Líneas por consultorio (Lun–Dom)</option>
            </select>
          )}
        </div>

        {consultoriosSemana.length > 0 ? (
          diaSeleccionado ? (
            <div style={{ width: '100%', height: alturaBarrasDia }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={barrasDia}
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
                    width={150}
                    tick={{ fill: DESIGN_TOKENS.colors.navy, fontSize: 13, fontWeight: 700 }}
                    stroke={DESIGN_TOKENS.colors.linea}
                  />
                  <Tooltip
                    content={
                      <TooltipDiaConsultorio diaLabel={formatearDiaCompleto(diaSeleccionado)} />
                    }
                  />
                  <Bar dataKey="atenciones" name="Atenciones" radius={[0, 8, 8, 0]} barSize={22}>
                    {barrasDia.map((entry, idx) => (
                      <Cell key={entry.consultorio} fill={colorSerie(idx)} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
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
                    {modoGrafica === 'barras_dia' ? (
                      <BarChart
                        data={serieSemanal}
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
                        <Tooltip content={<TooltipSemanaConsultorio />} />
                        {seriesRank.map((s) =>
                          esVisible(s.key, s.visiblePorDefecto) ? (
                            <Bar
                              key={s.key}
                              dataKey={s.key}
                              name={`${s.etiqueta} (${s.total})`}
                              fill={s.color}
                              radius={[6, 6, 0, 0]}
                            />
                          ) : null,
                        )}
                      </BarChart>
                    ) : (
                      <LineChart
                        data={serieSemanal}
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
                    )}
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          )
        ) : (
          <div className="list-empty">
            No hay atenciones por consultorio registradas para{' '}
            {diaSeleccionado ? formatearDiaCompleto(diaSeleccionado) : 'esta semana'}.
          </div>
        )}
      </article>

      {/* Tarjeta de tabla: Solo Consultorio (filas) × Días (columnas), sin Área */}
      <article className="card">
        <div className="list-heading">
          <div>
            <h2>Detalle por consultorio y día (Lunes a Domingo)</h2>
            <small className="chart-subtitle">
              Consultorio y atenciones por día ({filasTabla.length}{' '}
              {filasTabla.length === 1 ? 'consultorio' : 'consultorios'})
            </small>
          </div>

          <div className="list-heading-actions">
            <input
              type="search"
              className="table-search"
              placeholder="Buscar consultorio…"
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
                      onClick={() => cambiarOrden('consultorio')}
                    >
                      Consultorio {indicadorOrden('consultorio')}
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
                  <tr key={fila.consultorio}>
                    <td>
                      <span className="hora-badge">Consultorio {fila.consultorio}</span>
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
          <div className="list-empty">No se encontraron consultorios con los filtros actuales.</div>
        )}
      </article>
    </section>
  )
}
