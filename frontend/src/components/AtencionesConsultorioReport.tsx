import { useMemo, useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { colorSerie, DESIGN_TOKENS } from '../tokens'
import type { AtencionMedicoConsultorio } from '../types/reportes'
import { descargarCsv } from '../utils/exportCsv'

interface Props {
  datos: AtencionMedicoConsultorio[]
  desde: string
  hasta: string
}

type ModoGrafica = 'medico_consultorio' | 'por_consultorio'
type OrdenColumna = 'medico' | 'consultorio' | 'area' | 'atenciones'

interface PuntoBarra {
  etiqueta: string
  subtitulo: string
  atenciones: number
  area: string
}

interface TooltipBarraProps {
  active?: boolean
  payload?: Array<{ payload?: PuntoBarra }>
}

function TooltipConsultorio({ active, payload }: TooltipBarraProps) {
  const item = payload?.[0]?.payload
  if (!active || !item) return null

  return (
    <div className="cem-tooltip">
      <div className="cem-tooltip-title">{item.etiqueta}</div>
      <div className="cem-tooltip-row">
        <span>{item.subtitulo}</span>
      </div>
      <div className="cem-tooltip-row">
        <span>Área</span>
        <b>{item.area}</b>
      </div>
      <div className="cem-tooltip-row">
        <span>Atenciones</span>
        <b>{item.atenciones}</b>
      </div>
    </div>
  )
}

export default function AtencionesConsultorioReport({ datos, desde, hasta }: Props) {
  const [modoGrafica, setModoGrafica] = useState<ModoGrafica>('medico_consultorio')
  const [busqueda, setBusqueda] = useState('')
  const [ordenPor, setOrdenPor] = useState<OrdenColumna>('atenciones')
  const [ordenAsc, setOrdenAsc] = useState(false)

  const datosGrafica = useMemo<PuntoBarra[]>(() => {
    if (modoGrafica === 'por_consultorio') {
      const porCons = new Map<string, { area: string; atenciones: number; medicos: number }>()
      for (const fila of datos) {
        const actual = porCons.get(fila.numero_consultorio)
        if (actual) {
          actual.atenciones += fila.atenciones
          actual.medicos += 1
        } else {
          porCons.set(fila.numero_consultorio, {
            area: fila.area,
            atenciones: fila.atenciones,
            medicos: 1,
          })
        }
      }
      return Array.from(porCons.entries())
        .map(([numero, info]) => ({
          etiqueta: `Cons. ${numero}`,
          subtitulo: `${info.medicos} ${info.medicos === 1 ? 'médico' : 'médicos'} asignados`,
          atenciones: info.atenciones,
          area: info.area,
        }))
        .sort((a, b) => b.atenciones - a.atenciones)
    }

    return [...datos]
      .sort((a, b) => b.atenciones - a.atenciones)
      .slice(0, 12)
      .map((fila) => {
        const partes = fila.nombre_doctor.split(' ')
        const nombreCorto =
          partes.length >= 2 ? `${partes[0]} ${partes[partes.length - 1]}` : fila.nombre_doctor
        return {
          etiqueta: `${nombreCorto} · C${fila.numero_consultorio}`,
          subtitulo: `${fila.nombre_doctor} · Consultorio ${fila.numero_consultorio}`,
          atenciones: fila.atenciones,
          area: fila.area,
        }
      })
  }, [datos, modoGrafica])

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
      {/* Tarjeta de gráfica */}
      <article className="card">
        <div className="list-heading">
          <div>
            <h2>Reporte 2 · Atenciones por médico y consultorio</h2>
            <small className="chart-subtitle">
              Semana del {desde} al {hasta} ·{' '}
              {modoGrafica === 'medico_consultorio'
                ? 'Combinaciones médico–consultorio con mayor volumen'
                : 'Total consolidado por número de consultorio'}
            </small>
          </div>

          <select
            className="chart-select"
            aria-label="Agrupación de gráfica de atenciones"
            value={modoGrafica}
            onChange={(e) => setModoGrafica(e.target.value as ModoGrafica)}
          >
            <option value="medico_consultorio">Por médico y consultorio</option>
            <option value="por_consultorio">Agrupado por consultorio</option>
          </select>
        </div>

        {datosGrafica.length > 0 ? (
          <div className="chart-box tall">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={datosGrafica}
                layout="vertical"
                margin={{ top: 8, right: 24, left: 20, bottom: 8 }}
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
                  width={170}
                  tick={{ fill: DESIGN_TOKENS.colors.navy, fontSize: 13, fontWeight: 700 }}
                  stroke={DESIGN_TOKENS.colors.linea}
                />
                <Tooltip content={<TooltipConsultorio />} />
                <Bar dataKey="atenciones" radius={[0, 8, 8, 0]} barSize={22}>
                  {datosGrafica.map((entry, idx) => (
                    <Cell
                      key={entry.etiqueta}
                      fill={
                        modoGrafica === 'por_consultorio'
                          ? idx === 0
                            ? DESIGN_TOKENS.colors.tealOscuro
                            : DESIGN_TOKENS.colors.teal
                          : colorSerie(idx)
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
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
              consultorio durante el rango de fechas elegido.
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
