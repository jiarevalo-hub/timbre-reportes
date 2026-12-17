import { useState } from 'react'
import Dashboard from './components/Dashboard'
import Header from './components/Header'
import type { VistaDashboard } from './types/reportes'

const ENCABEZADO_VISTA: Record<VistaDashboard, { titulo: string; descripcion: string }> = {
  general: {
    titulo: 'Dashboard de reportes de consultorios',
    descripcion:
      'Consultas diarias por médico y volumen de atenciones por médico y consultorio.',
  },
  'consultas-dia': {
    titulo: 'Consultas por médico y día',
    descripcion:
      'Seguimiento diario de la cantidad de consultas realizadas por cada profesional.',
  },
  'atenciones-consultorio': {
    titulo: 'Atenciones por médico y consultorio',
    descripcion:
      'Distribución de atenciones registradas según médico y número de consultorio.',
  },
}

export default function App() {
  const [vista, setVista] = useState<VistaDashboard>('general')
  const info = ENCABEZADO_VISTA[vista]

  return (
    <div className="page">
      <Header vista={vista} onChangeVista={setVista} />

      <main className="admin">
        <div className="admin-header">
          <div>
            <div className="eyebrow">Timbre de consultorios · Analítica</div>
            <h1>{info.titulo}</h1>
            <p>{info.descripcion}</p>
          </div>
        </div>

        <Dashboard vista={vista} />
      </main>
    </div>
  )
}
