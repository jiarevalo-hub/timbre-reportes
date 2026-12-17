import type { VistaDashboard } from '../types/reportes'

interface HeaderProps {
  vista: VistaDashboard
  onChangeVista: (vista: VistaDashboard) => void
}

export default function Header({ vista, onChangeVista }: HeaderProps) {
  return (
    <header className="top">
      <a
        href="#inicio"
        className="brand"
        onClick={(e) => {
          e.preventDefault()
          onChangeVista('general')
        }}
      >
        <span className="brand-mark" aria-hidden="true">
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="#13a0a6"
            strokeWidth="2.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
            <path d="M13.73 21a2 2 0 0 1-3.46 0" />
          </svg>
        </span>
        <span>Timbre Reportes</span>
      </a>

      <div className="clock">Centro de Especialidades Médicas</div>

      <nav aria-label="Vistas de reportes">
        <button
          type="button"
          className={`nav-tab ${vista === 'general' ? 'active' : ''}`}
          onClick={() => onChangeVista('general')}
        >
          Resumen
        </button>
        <button
          type="button"
          className={`nav-tab ${vista === 'consultas-dia' ? 'active' : ''}`}
          onClick={() => onChangeVista('consultas-dia')}
        >
          Médico y día
        </button>
        <button
          type="button"
          className={`nav-tab ${vista === 'atenciones-consultorio' ? 'active' : ''}`}
          onClick={() => onChangeVista('atenciones-consultorio')}
        >
          Consultorios
        </button>
        <span
          className="nav-tab soon"
          title="Espacio reservado para un tercer reporte en la siguiente iteración"
        >
          Reporte 3 · Pronto
        </span>
      </nav>
    </header>
  )
}
