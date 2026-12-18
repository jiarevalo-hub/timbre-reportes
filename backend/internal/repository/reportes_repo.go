package repository

import (
	"context"

	"github.com/jackc/pgx/v5/pgxpool"
	"timbre-reportes/backend/internal/models"
)

type ReportesRepository struct {
	DB *pgxpool.Pool
}

func NewReportesRepository(db *pgxpool.Pool) *ReportesRepository {
	return &ReportesRepository{DB: db}
}

// Gráfica 1: Médico + día + atenciones
func (r *ReportesRepository) GetMedicoPorDia(ctx context.Context, f models.FiltrosQuery) ([]models.MedicoPorDia, error) {
	query := `
		SELECT
			m.numero_cedula,
			m.nombre_doctor,
			TO_CHAR(DATE(l.fecha_hora_llamado AT TIME ZONE 'America/Guayaquil'), 'YYYY-MM-DD') AS dia,
			COUNT(*)::int AS total_llamados,
			COUNT(l.fecha_hora_atencion)::int AS total_atenciones,
			COUNT(l.fecha_hora_fin_atencion)::int AS total_finalizados
		FROM llamados_consultorio l
		JOIN medicos m ON m.numero_cedula = l.cedula_medico
		WHERE DATE(l.fecha_hora_llamado AT TIME ZONE 'America/Guayaquil') BETWEEN $1::date AND $2::date
		  AND ($3::int IS NULL OR l.area_id = $3)
		  AND ($4::text IS NULL OR l.cedula_medico = $4)
		GROUP BY m.numero_cedula, m.nombre_doctor, dia
		HAVING COUNT(l.fecha_hora_atencion) > 0
		ORDER BY dia ASC, total_atenciones DESC;
	`
	rows, err := r.DB.Query(ctx, query, f.FechaInicio, f.FechaFin, f.AreaID, f.CedulaMedico)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	res := []models.MedicoPorDia{}
	for rows.Next() {
		var item models.MedicoPorDia
		if err := rows.Scan(
			&item.CedulaMedico, &item.Medico, &item.Dia,
			&item.TotalLlamados, &item.TotalAtenciones, &item.TotalFinalizados,
		); err != nil {
			return nil, err
		}
		res = append(res, item)
	}
	return res, rows.Err()
}

// Gráfica 2: Consultorio + médico + atenciones por día
func (r *ReportesRepository) GetConsultorioMedicoPorDia(ctx context.Context, f models.FiltrosQuery) ([]models.ConsultorioMedicoDia, error) {
	query := `
		SELECT
			l.numero_consultorio,
			m.numero_cedula,
			m.nombre_doctor,
			TO_CHAR(DATE(l.fecha_hora_llamado AT TIME ZONE 'America/Guayaquil'), 'YYYY-MM-DD') AS dia,
			COUNT(*)::int AS total_llamados,
			COUNT(l.fecha_hora_atencion)::int AS total_atenciones
		FROM llamados_consultorio l
		JOIN medicos m ON m.numero_cedula = l.cedula_medico
		WHERE DATE(l.fecha_hora_llamado AT TIME ZONE 'America/Guayaquil') BETWEEN $1::date AND $2::date
		  AND ($3::int IS NULL OR l.area_id = $3)
		  AND ($4::text IS NULL OR l.cedula_medico = $4)
		GROUP BY l.numero_consultorio, m.numero_cedula, m.nombre_doctor, dia
		HAVING COUNT(l.fecha_hora_atencion) > 0
		ORDER BY dia ASC, l.numero_consultorio ASC, total_atenciones DESC;
	`
	rows, err := r.DB.Query(ctx, query, f.FechaInicio, f.FechaFin, f.AreaID, f.CedulaMedico)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	res := []models.ConsultorioMedicoDia{}
	for rows.Next() {
		var item models.ConsultorioMedicoDia
		if err := rows.Scan(
			&item.Consultorio, &item.CedulaMedico, &item.Medico,
			&item.Dia, &item.TotalLlamados, &item.TotalAtenciones,
		); err != nil {
			return nil, err
		}
		res = append(res, item)
	}
	return res, rows.Err()
}

// Gráfica 3: Consolidado masivo (con duraciones de consulta y espera)
func (r *ReportesRepository) GetConsolidado(ctx context.Context, f models.FiltrosQuery) (*models.ReporteConsolidado, error) {
	out := &models.ReporteConsolidado{
		PorArea:         []models.ResumenArea{},
		TendenciaDiaria: []models.TendenciaDia{},
		DetalleCompleto: []models.DetalleConsolidado{},
	}

	// 1) KPIs generales + duraciones
	kpiQuery := `
		SELECT
			COUNT(*)::int,
			COUNT(l.fecha_hora_atencion)::int,
			COUNT(l.fecha_hora_fin_atencion)::int,
			COUNT(DISTINCT l.cedula_medico) FILTER (WHERE l.fecha_hora_atencion IS NOT NULL)::int,
			COUNT(DISTINCT l.numero_consultorio) FILTER (WHERE l.fecha_hora_atencion IS NOT NULL)::int,
			COALESCE(ROUND(AVG(EXTRACT(EPOCH FROM (l.fecha_hora_atencion - l.fecha_hora_llamado)) / 60.0)
				FILTER (WHERE l.fecha_hora_atencion IS NOT NULL AND l.fecha_hora_atencion >= l.fecha_hora_llamado)::numeric, 2), 0)::float8,
			COALESCE(ROUND(AVG(EXTRACT(EPOCH FROM (l.fecha_hora_fin_atencion - l.fecha_hora_atencion)) / 60.0)
				FILTER (WHERE l.fecha_hora_fin_atencion IS NOT NULL AND l.fecha_hora_atencion IS NOT NULL AND l.fecha_hora_fin_atencion >= l.fecha_hora_atencion)::numeric, 2), 0)::float8,
			COALESCE(ROUND(SUM(EXTRACT(EPOCH FROM (l.fecha_hora_fin_atencion - l.fecha_hora_atencion)) / 60.0)
				FILTER (WHERE l.fecha_hora_fin_atencion IS NOT NULL AND l.fecha_hora_atencion IS NOT NULL AND l.fecha_hora_fin_atencion >= l.fecha_hora_atencion)::numeric, 2), 0)::float8,
			COALESCE(ROUND(MIN(EXTRACT(EPOCH FROM (l.fecha_hora_fin_atencion - l.fecha_hora_atencion)) / 60.0)
				FILTER (WHERE l.fecha_hora_fin_atencion IS NOT NULL AND l.fecha_hora_atencion IS NOT NULL AND l.fecha_hora_fin_atencion >= l.fecha_hora_atencion)::numeric, 2), 0)::float8,
			COALESCE(ROUND(MAX(EXTRACT(EPOCH FROM (l.fecha_hora_fin_atencion - l.fecha_hora_atencion)) / 60.0)
				FILTER (WHERE l.fecha_hora_fin_atencion IS NOT NULL AND l.fecha_hora_atencion IS NOT NULL AND l.fecha_hora_fin_atencion >= l.fecha_hora_atencion)::numeric, 2), 0)::float8
		FROM llamados_consultorio l
		WHERE DATE(l.fecha_hora_llamado AT TIME ZONE 'America/Guayaquil') BETWEEN $1::date AND $2::date
		  AND ($3::int IS NULL OR l.area_id = $3)
		  AND ($4::text IS NULL OR l.cedula_medico = $4);
	`
	if err := r.DB.QueryRow(ctx, kpiQuery, f.FechaInicio, f.FechaFin, f.AreaID, f.CedulaMedico).Scan(
		&out.KPIs.TotalLlamados,
		&out.KPIs.TotalAtenciones,
		&out.KPIs.TotalFinalizados,
		&out.KPIs.MedicosActivos,
		&out.KPIs.ConsultoriosUsados,
		&out.KPIs.PromedioEsperaMin,
		&out.KPIs.DuracionPromedioMin,
		&out.KPIs.DuracionTotalMin,
		&out.KPIs.DuracionMinimaMin,
		&out.KPIs.DuracionMaximaMin,
	); err != nil {
		return nil, err
	}

	// 2) Totales y duración promedio por área
	areaQuery := `
		SELECT
			COALESCE(a.nombre, 'SIN ÁREA') AS area,
			COUNT(*)::int,
			COUNT(l.fecha_hora_atencion)::int,
			COALESCE(ROUND(AVG(EXTRACT(EPOCH FROM (l.fecha_hora_fin_atencion - l.fecha_hora_atencion)) / 60.0)
				FILTER (WHERE l.fecha_hora_fin_atencion IS NOT NULL AND l.fecha_hora_atencion IS NOT NULL AND l.fecha_hora_fin_atencion >= l.fecha_hora_atencion)::numeric, 2), 0)::float8
		FROM llamados_consultorio l
		LEFT JOIN areas a ON a.id = l.area_id
		WHERE DATE(l.fecha_hora_llamado AT TIME ZONE 'America/Guayaquil') BETWEEN $1::date AND $2::date
		  AND ($3::int IS NULL OR l.area_id = $3)
		  AND ($4::text IS NULL OR l.cedula_medico = $4)
		GROUP BY area
		ORDER BY COUNT(*) DESC;
	`
	areaRows, err := r.DB.Query(ctx, areaQuery, f.FechaInicio, f.FechaFin, f.AreaID, f.CedulaMedico)
	if err != nil {
		return nil, err
	}
	defer areaRows.Close()
	for areaRows.Next() {
		var a models.ResumenArea
		if err := areaRows.Scan(&a.Area, &a.TotalLlamados, &a.TotalAtenciones, &a.DuracionPromedioMin); err != nil {
			return nil, err
		}
		out.PorArea = append(out.PorArea, a)
	}

	// 3) Tendencia diaria con duración promedio
	tendQuery := `
		SELECT
			TO_CHAR(DATE(l.fecha_hora_llamado AT TIME ZONE 'America/Guayaquil'), 'YYYY-MM-DD') AS dia,
			COUNT(*)::int,
			COUNT(l.fecha_hora_atencion)::int,
			COUNT(l.fecha_hora_fin_atencion)::int,
			COALESCE(ROUND(AVG(EXTRACT(EPOCH FROM (l.fecha_hora_fin_atencion - l.fecha_hora_atencion)) / 60.0)
				FILTER (WHERE l.fecha_hora_fin_atencion IS NOT NULL AND l.fecha_hora_atencion IS NOT NULL AND l.fecha_hora_fin_atencion >= l.fecha_hora_atencion)::numeric, 2), 0)::float8
		FROM llamados_consultorio l
		WHERE DATE(l.fecha_hora_llamado AT TIME ZONE 'America/Guayaquil') BETWEEN $1::date AND $2::date
		  AND ($3::int IS NULL OR l.area_id = $3)
		  AND ($4::text IS NULL OR l.cedula_medico = $4)
		GROUP BY dia
		ORDER BY dia ASC;
	`
	tendRows, err := r.DB.Query(ctx, tendQuery, f.FechaInicio, f.FechaFin, f.AreaID, f.CedulaMedico)
	if err != nil {
		return nil, err
	}
	defer tendRows.Close()
	for tendRows.Next() {
		var t models.TendenciaDia
		if err := tendRows.Scan(&t.Dia, &t.TotalLlamados, &t.TotalAtenciones, &t.TotalFinalizados, &t.DuracionPromedioMin); err != nil {
			return nil, err
		}
		out.TendenciaDiaria = append(out.TendenciaDiaria, t)
	}

	// 4) Detalle consolidado (día + área + consultorio + médico + duraciones)
	detQuery := `
		SELECT
			TO_CHAR(DATE(l.fecha_hora_llamado AT TIME ZONE 'America/Guayaquil'), 'YYYY-MM-DD') AS dia,
			COALESCE(a.nombre, 'SIN ÁREA') AS area,
			l.numero_consultorio,
			m.nombre_doctor,
			COUNT(*)::int,
			COUNT(l.fecha_hora_atencion)::int,
			COUNT(l.fecha_hora_fin_atencion)::int,
			COALESCE(ROUND(AVG(EXTRACT(EPOCH FROM (l.fecha_hora_fin_atencion - l.fecha_hora_atencion)) / 60.0)
				FILTER (WHERE l.fecha_hora_fin_atencion IS NOT NULL AND l.fecha_hora_atencion IS NOT NULL AND l.fecha_hora_fin_atencion >= l.fecha_hora_atencion)::numeric, 2), 0)::float8,
			COALESCE(ROUND(SUM(EXTRACT(EPOCH FROM (l.fecha_hora_fin_atencion - l.fecha_hora_atencion)) / 60.0)
				FILTER (WHERE l.fecha_hora_fin_atencion IS NOT NULL AND l.fecha_hora_atencion IS NOT NULL AND l.fecha_hora_fin_atencion >= l.fecha_hora_atencion)::numeric, 2), 0)::float8,
			COALESCE(ROUND(AVG(EXTRACT(EPOCH FROM (l.fecha_hora_atencion - l.fecha_hora_llamado)) / 60.0)
				FILTER (WHERE l.fecha_hora_atencion IS NOT NULL AND l.fecha_hora_atencion >= l.fecha_hora_llamado)::numeric, 2), 0)::float8
		FROM llamados_consultorio l
		JOIN medicos m ON m.numero_cedula = l.cedula_medico
		LEFT JOIN areas a ON a.id = l.area_id
		WHERE DATE(l.fecha_hora_llamado AT TIME ZONE 'America/Guayaquil') BETWEEN $1::date AND $2::date
		  AND ($3::int IS NULL OR l.area_id = $3)
		  AND ($4::text IS NULL OR l.cedula_medico = $4)
		GROUP BY dia, area, l.numero_consultorio, m.nombre_doctor
		HAVING COUNT(l.fecha_hora_atencion) > 0
		ORDER BY dia DESC, area ASC, l.numero_consultorio ASC;
	`
	detRows, err := r.DB.Query(ctx, detQuery, f.FechaInicio, f.FechaFin, f.AreaID, f.CedulaMedico)
	if err != nil {
		return nil, err
	}
	defer detRows.Close()
	for detRows.Next() {
		var d models.DetalleConsolidado
		if err := detRows.Scan(
			&d.Dia, &d.Area, &d.Consultorio, &d.Medico,
			&d.TotalLlamados, &d.TotalAtenciones, &d.TotalFinalizados,
			&d.DuracionPromedioMin, &d.DuracionTotalMin, &d.EsperaPromedioMin,
		); err != nil {
			return nil, err
		}
		out.DetalleCompleto = append(out.DetalleCompleto, d)
	}

	return out, nil
}

// Registros individuales (detalle fila por fila para exportar a Excel)
func (r *ReportesRepository) GetRegistrosMasivos(ctx context.Context, f models.FiltrosQuery) ([]models.RegistroMasivo, error) {
	query := `
		SELECT
			l.id,
			TO_CHAR(DATE(l.fecha_hora_llamado AT TIME ZONE 'America/Guayaquil'), 'YYYY-MM-DD') AS dia,
			COALESCE(a.nombre, 'SIN ÁREA') AS area,
			l.numero_consultorio,
			m.numero_cedula,
			m.nombre_doctor,
			l.nombre_paciente,
			COALESCE(l.cedula_paciente, ''),
			TO_CHAR(l.fecha_hora_llamado AT TIME ZONE 'America/Guayaquil', 'YYYY-MM-DD HH24:MI:SS'),
			COALESCE(TO_CHAR(l.fecha_hora_llamado2 AT TIME ZONE 'America/Guayaquil', 'YYYY-MM-DD HH24:MI:SS'), ''),
			COALESCE(TO_CHAR(l.fecha_hora_atencion AT TIME ZONE 'America/Guayaquil', 'YYYY-MM-DD HH24:MI:SS'), ''),
			COALESCE(TO_CHAR(l.fecha_hora_fin_atencion AT TIME ZONE 'America/Guayaquil', 'YYYY-MM-DD HH24:MI:SS'), ''),
			CASE
				WHEN l.fecha_hora_atencion IS NOT NULL AND l.fecha_hora_atencion >= l.fecha_hora_llamado
				THEN ROUND((EXTRACT(EPOCH FROM (l.fecha_hora_atencion - l.fecha_hora_llamado)) / 60.0)::numeric, 2)::float8
				ELSE 0
			END AS espera_min,
			CASE
				WHEN l.fecha_hora_fin_atencion IS NOT NULL AND l.fecha_hora_atencion IS NOT NULL AND l.fecha_hora_fin_atencion >= l.fecha_hora_atencion
				THEN ROUND((EXTRACT(EPOCH FROM (l.fecha_hora_fin_atencion - l.fecha_hora_atencion)) / 60.0)::numeric, 2)::float8
				ELSE 0
			END AS duracion_consulta_min
		FROM llamados_consultorio l
		JOIN medicos m ON m.numero_cedula = l.cedula_medico
		LEFT JOIN areas a ON a.id = l.area_id
		WHERE DATE(l.fecha_hora_llamado AT TIME ZONE 'America/Guayaquil') BETWEEN $1::date AND $2::date
		  AND ($3::int IS NULL OR l.area_id = $3)
		  AND ($4::text IS NULL OR l.cedula_medico = $4)
		ORDER BY l.fecha_hora_llamado DESC;
	`
	rows, err := r.DB.Query(ctx, query, f.FechaInicio, f.FechaFin, f.AreaID, f.CedulaMedico)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	res := []models.RegistroMasivo{}
	for rows.Next() {
		var item models.RegistroMasivo
		if err := rows.Scan(
			&item.ID, &item.Dia, &item.Area, &item.Consultorio,
			&item.CedulaMedico, &item.Medico, &item.Paciente, &item.CedulaPaciente,
			&item.FechaHoraLlamado, &item.FechaHoraLlamado2,
			&item.FechaHoraAtencion, &item.FechaHoraFinAtencion,
			&item.EsperaMin, &item.DuracionConsultaMin,
		); err != nil {
			return nil, err
		}
		res = append(res, item)
	}
	return res, rows.Err()
}

// Catálogos para los selectores de filtro del frontend (solo médicos y consultorios con consulta en el rango)
func (r *ReportesRepository) GetFiltros(ctx context.Context, f models.FiltrosQuery) (*models.FiltrosDisponibles, error) {
	out := &models.FiltrosDisponibles{
		Areas:        []models.AreaOpcion{},
		Medicos:      []models.MedicoOpcion{},
		Consultorios: []string{},
	}

	aRows, err := r.DB.Query(ctx, `SELECT id, nombre FROM areas WHERE active = TRUE ORDER BY nombre ASC;`)
	if err != nil {
		return nil, err
	}
	defer aRows.Close()
	for aRows.Next() {
		var a models.AreaOpcion
		if err := aRows.Scan(&a.ID, &a.Nombre); err != nil {
			return nil, err
		}
		out.Areas = append(out.Areas, a)
	}

	medQuery := `
		SELECT DISTINCT m.numero_cedula, m.nombre_doctor
		FROM llamados_consultorio l
		JOIN medicos m ON m.numero_cedula = l.cedula_medico
		WHERE l.fecha_hora_atencion IS NOT NULL
		  AND DATE(l.fecha_hora_llamado AT TIME ZONE 'America/Guayaquil') BETWEEN $1::date AND $2::date
		  AND ($3::int IS NULL OR l.area_id = $3)
		ORDER BY m.nombre_doctor ASC;
	`
	mRows, err := r.DB.Query(ctx, medQuery, f.FechaInicio, f.FechaFin, f.AreaID)
	if err != nil {
		return nil, err
	}
	defer mRows.Close()
	for mRows.Next() {
		var m models.MedicoOpcion
		if err := mRows.Scan(&m.Cedula, &m.Nombre); err != nil {
			return nil, err
		}
		out.Medicos = append(out.Medicos, m)
	}

	consQuery := `
		SELECT DISTINCT l.numero_consultorio
		FROM llamados_consultorio l
		WHERE l.fecha_hora_atencion IS NOT NULL
		  AND DATE(l.fecha_hora_llamado AT TIME ZONE 'America/Guayaquil') BETWEEN $1::date AND $2::date
		  AND ($3::int IS NULL OR l.area_id = $3)
		ORDER BY l.numero_consultorio ASC;
	`
	cRows, err := r.DB.Query(ctx, consQuery, f.FechaInicio, f.FechaFin, f.AreaID)
	if err != nil {
		return nil, err
	}
	defer cRows.Close()
	for cRows.Next() {
		var cons string
		if err := cRows.Scan(&cons); err != nil {
			return nil, err
		}
		out.Consultorios = append(out.Consultorios, cons)
	}

	return out, nil
}