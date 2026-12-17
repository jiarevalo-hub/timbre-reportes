import type { DashboardKpis } from '../types/reportes'

interface KpiCardsProps {
  kpis: DashboardKpis
  desde: string
  hasta: string
}

export default function KpiCards({ kpis, desde, hasta }: KpiCardsProps) {
  const etiquetaSemana = `semana del ${desde} al ${hasta}`

  return (
    <div className="kpi-grid">
      <article className="card kpi-card">
        <small>Total de atenciones</small>
        <strong>{kpis.total_consultas}</strong>
        <span>
          {kpis.total_llamados > 0
            ? `${kpis.total_llamados} llamados · ${kpis.total_finalizados} finalizados`
            : `Sin registros en la ${etiquetaSemana}`}
        </span>
      </article>

      <article className="card kpi-card">
        <small>Médico con más atenciones</small>
        <strong className={kpis.medico_top ? 'kpi-text' : ''}>
          {kpis.medico_top ? kpis.medico_top.nombre_doctor : '—'}
        </strong>
        <span>
          {kpis.medico_top
            ? `${kpis.medico_top.total} atenciones · Céd. ${kpis.medico_top.cedula_medico}`
            : 'Sin actividad esta semana'}
        </span>
      </article>

      <article className="card kpi-card">
        <small>Consultorio más activo</small>
        <strong>
          {kpis.consultorio_top ? `Cons. ${kpis.consultorio_top.numero_consultorio}` : '—'}
        </strong>
        <span>
          {kpis.consultorio_top
            ? `${kpis.consultorio_top.total} atenciones · ${kpis.consultorio_top.area}`
            : 'Sin atenciones esta semana'}
        </span>
      </article>

      <article className="card kpi-card">
        <small>Promedio diario</small>
        <strong>{kpis.promedio_consultas_dia}</strong>
        <span>
          {kpis.medicos_con_actividad}{' '}
          {kpis.medicos_con_actividad === 1 ? 'médico' : 'médicos'} ·{' '}
          {kpis.consultorios_con_actividad}{' '}
          {kpis.consultorios_con_actividad === 1 ? 'consultorio' : 'consultorios'}
          {kpis.duracion_promedio_min > 0 ? ` · ${kpis.duracion_promedio_min} min/consulta` : ''}
        </span>
      </article>
    </div>
  )
}
