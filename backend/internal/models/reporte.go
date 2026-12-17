package models

type FiltrosQuery struct {
	FechaInicio  string
	FechaFin     string
	AreaID       *int
	CedulaMedico *string
}

// Gráfica 1: Médico, día y cuántas atenciones tuvo
type MedicoPorDia struct {
	CedulaMedico     string `json:"cedula_medico"`
	Medico           string `json:"medico"`
	Dia              string `json:"dia"`
	TotalLlamados    int    `json:"total_llamados"`
	TotalAtenciones  int    `json:"total_atenciones"`
	TotalFinalizados int    `json:"total_finalizados"`
}

// Gráfica 2: Consultorio, médico y atenciones por día
type ConsultorioMedicoDia struct {
	Consultorio     string `json:"consultorio"`
	CedulaMedico    string `json:"cedula_medico"`
	Medico          string `json:"medico"`
	Dia             string `json:"dia"`
	TotalLlamados   int    `json:"total_llamados"`
	TotalAtenciones int    `json:"total_atenciones"`
}

// Gráfica 3 / Carga Masiva: KPIs + Áreas + Tendencia + Duraciones + Detalle
type KPIsResumen struct {
	TotalLlamados       int     `json:"total_llamados"`
	TotalAtenciones     int     `json:"total_atenciones"`
	TotalFinalizados    int     `json:"total_finalizados"`
	MedicosActivos      int     `json:"medicos_con_llamados"`
	ConsultoriosUsados  int     `json:"consultorios_usados"`
	PromedioEsperaMin   float64 `json:"promedio_espera_min"`
	DuracionPromedioMin float64 `json:"duracion_promedio_min"`
	DuracionTotalMin    float64 `json:"duracion_total_min"`
	DuracionMinimaMin   float64 `json:"duracion_minima_min"`
	DuracionMaximaMin   float64 `json:"duracion_maxima_min"`
}

type ResumenArea struct {
	Area                string  `json:"area"`
	TotalLlamados       int     `json:"total_llamados"`
	TotalAtenciones     int     `json:"total_atenciones"`
	DuracionPromedioMin float64 `json:"duracion_promedio_min"`
}

type TendenciaDia struct {
	Dia                 string  `json:"dia"`
	TotalLlamados       int     `json:"total_llamados"`
	TotalAtenciones     int     `json:"total_atenciones"`
	TotalFinalizados    int     `json:"total_finalizados"`
	DuracionPromedioMin float64 `json:"duracion_promedio_min"`
}

type DetalleConsolidado struct {
	Dia                 string  `json:"dia"`
	Area                string  `json:"area"`
	Consultorio         string  `json:"consultorio"`
	Medico              string  `json:"medico"`
	TotalLlamados       int     `json:"total_llamados"`
	TotalAtenciones     int     `json:"total_atenciones"`
	TotalFinalizados    int     `json:"total_finalizados"`
	DuracionPromedioMin float64 `json:"duracion_promedio_min"`
	DuracionTotalMin    float64 `json:"duracion_total_min"`
	EsperaPromedioMin   float64 `json:"espera_promedio_min"`
}

// Registro individual de cada atención para la hoja masiva del Excel
type RegistroMasivo struct {
	ID                   int     `json:"id"`
	Dia                  string  `json:"dia"`
	Area                 string  `json:"area"`
	Consultorio          string  `json:"consultorio"`
	CedulaMedico         string  `json:"cedula_medico"`
	Medico               string  `json:"medico"`
	Paciente             string  `json:"paciente"`
	CedulaPaciente       string  `json:"cedula_paciente"`
	FechaHoraLlamado     string  `json:"fecha_hora_llamado"`
	FechaHoraLlamado2    string  `json:"fecha_hora_llamado2"`
	FechaHoraAtencion    string  `json:"fecha_hora_atencion"`
	FechaHoraFinAtencion string  `json:"fecha_hora_fin_atencion"`
	EsperaMin            float64 `json:"espera_min"`
	DuracionConsultaMin  float64 `json:"duracion_consulta_min"`
}

type ReporteConsolidado struct {
	KPIs            KPIsResumen          `json:"kpis"`
	PorArea         []ResumenArea        `json:"por_area"`
	TendenciaDiaria []TendenciaDia       `json:"tendencia_diaria"`
	DetalleCompleto []DetalleConsolidado `json:"detalle_completo"`
}

// Catálogos para los filtros del Frontend
type AreaOpcion struct {
	ID     int    `json:"id"`
	Nombre string `json:"nombre"`
}

type MedicoOpcion struct {
	Cedula string `json:"numero_cedula"`
	Nombre string `json:"nombre_doctor"`
}

type FiltrosDisponibles struct {
	Areas        []AreaOpcion   `json:"areas"`
	Medicos      []MedicoOpcion `json:"medicos"`
	Consultorios []string       `json:"consultorios"`
}