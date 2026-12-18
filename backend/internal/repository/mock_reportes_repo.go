package repository

import (
	"context"
	"math"
	"sort"

	"timbre-reportes/backend/internal/models"
)

// Interfaz común para que el backend funcione igual con Mock en memoria o con PostgreSQL real
type ReportesRepositoryInterface interface {
	GetMedicoPorDia(ctx context.Context, f models.FiltrosQuery) ([]models.MedicoPorDia, error)
	GetConsultorioMedicoPorDia(ctx context.Context, f models.FiltrosQuery) ([]models.ConsultorioMedicoDia, error)
	GetConsolidado(ctx context.Context, f models.FiltrosQuery) (*models.ReporteConsolidado, error)
	GetRegistrosMasivos(ctx context.Context, f models.FiltrosQuery) ([]models.RegistroMasivo, error)
	GetFiltros(ctx context.Context, f models.FiltrosQuery) (*models.FiltrosDisponibles, error)
}

type registroInterno struct {
	models.RegistroMasivo
	AreaID int
}

type MockReportesRepository struct {
	areas     []models.AreaOpcion
	medicos   []models.MedicoOpcion
	registros []registroInterno
}

func NewMockReportesRepository() *MockReportesRepository {
	areas := []models.AreaOpcion{
		{ID: 1, Nombre: "CONSULTA EXTERNA"},
		{ID: 2, Nombre: "PEDIATRIA"},
		{ID: 3, Nombre: "CARDIOLOGIA"},
	}
	medicos := []models.MedicoOpcion{
		{Cedula: "0102030405", Nombre: "DR. CARLOS ALVAREZ"},
		{Cedula: "0911223344", Nombre: "DRA. ANA LOPEZ"},
		{Cedula: "1100223344", Nombre: "DR. LUIS MORA"},
		{Cedula: "1712345678", Nombre: "DRA. MARIA CASTILLO"},
	}

	registros := []registroInterno{
		// Día 2026-12-14
		{AreaID: 1, RegistroMasivo: models.RegistroMasivo{ID: 1, Dia: "2026-12-14", Area: "CONSULTA EXTERNA", Consultorio: "10", CedulaMedico: "0102030405", Medico: "DR. CARLOS ALVAREZ", Paciente: "JUAN PEREZ", CedulaPaciente: "0101010101", FechaHoraLlamado: "2026-12-14 08:30:00", FechaHoraAtencion: "2026-12-14 08:33:00", FechaHoraFinAtencion: "2026-12-14 08:50:00", EsperaMin: 3.0, DuracionConsultaMin: 17.0}},
		{AreaID: 1, RegistroMasivo: models.RegistroMasivo{ID: 2, Dia: "2026-12-14", Area: "CONSULTA EXTERNA", Consultorio: "10", CedulaMedico: "0102030405", Medico: "DR. CARLOS ALVAREZ", Paciente: "MARIA GOMEZ", CedulaPaciente: "0202020202", FechaHoraLlamado: "2026-12-14 09:00:00", FechaHoraAtencion: "2026-12-14 09:02:30", FechaHoraFinAtencion: "2026-12-14 09:18:30", EsperaMin: 2.5, DuracionConsultaMin: 16.0}},
		{AreaID: 2, RegistroMasivo: models.RegistroMasivo{ID: 3, Dia: "2026-12-14", Area: "PEDIATRIA", Consultorio: "12", CedulaMedico: "0911223344", Medico: "DRA. ANA LOPEZ", Paciente: "MATEO RUIZ", CedulaPaciente: "0303030303", FechaHoraLlamado: "2026-12-14 09:15:00", FechaHoraLlamado2: "2026-12-14 09:18:00", FechaHoraAtencion: "2026-12-14 09:20:00", FechaHoraFinAtencion: "2026-12-14 09:42:00", EsperaMin: 5.0, DuracionConsultaMin: 22.0}},
		{AreaID: 3, RegistroMasivo: models.RegistroMasivo{ID: 4, Dia: "2026-12-14", Area: "CARDIOLOGIA", Consultorio: "15", CedulaMedico: "1100223344", Medico: "DR. LUIS MORA", Paciente: "ROSA VERA", CedulaPaciente: "0404040404", FechaHoraLlamado: "2026-12-14 10:00:00", FechaHoraAtencion: "2026-12-14 10:04:00", FechaHoraFinAtencion: "2026-12-14 10:29:00", EsperaMin: 4.0, DuracionConsultaMin: 25.0}},

		// Día 2026-12-15
		{AreaID: 1, RegistroMasivo: models.RegistroMasivo{ID: 5, Dia: "2026-12-15", Area: "CONSULTA EXTERNA", Consultorio: "10", CedulaMedico: "0102030405", Medico: "DR. CARLOS ALVAREZ", Paciente: "PEDRO SALAZAR", CedulaPaciente: "0505050505", FechaHoraLlamado: "2026-12-15 08:45:00", FechaHoraAtencion: "2026-12-15 08:48:00", FechaHoraFinAtencion: "2026-12-15 09:03:00", EsperaMin: 3.0, DuracionConsultaMin: 15.0}},
		{AreaID: 1, RegistroMasivo: models.RegistroMasivo{ID: 6, Dia: "2026-12-15", Area: "CONSULTA EXTERNA", Consultorio: "10", CedulaMedico: "0102030405", Medico: "DR. CARLOS ALVAREZ", Paciente: "CARLOS DIAZ", CedulaPaciente: "0606060606", FechaHoraLlamado: "2026-12-15 09:15:00", FechaHoraLlamado2: "2026-12-15 09:19:00", EsperaMin: 0, DuracionConsultaMin: 0}},
		{AreaID: 1, RegistroMasivo: models.RegistroMasivo{ID: 7, Dia: "2026-12-15", Area: "CONSULTA EXTERNA", Consultorio: "11", CedulaMedico: "1712345678", Medico: "DRA. MARIA CASTILLO", Paciente: "ELENA PAREDES", CedulaPaciente: "0707070707", FechaHoraLlamado: "2026-12-15 09:30:00", FechaHoraAtencion: "2026-12-15 09:32:00", FechaHoraFinAtencion: "2026-12-15 09:50:00", EsperaMin: 2.0, DuracionConsultaMin: 18.0}},
		{AreaID: 2, RegistroMasivo: models.RegistroMasivo{ID: 8, Dia: "2026-12-15", Area: "PEDIATRIA", Consultorio: "12", CedulaMedico: "0911223344", Medico: "DRA. ANA LOPEZ", Paciente: "LUCAS MENDOZA", CedulaPaciente: "0808080808", FechaHoraLlamado: "2026-12-15 10:00:00", FechaHoraAtencion: "2026-12-15 10:03:00", FechaHoraFinAtencion: "2026-12-15 10:23:00", EsperaMin: 3.0, DuracionConsultaMin: 20.0}},
		{AreaID: 2, RegistroMasivo: models.RegistroMasivo{ID: 9, Dia: "2026-12-15", Area: "PEDIATRIA", Consultorio: "12", CedulaMedico: "0911223344", Medico: "DRA. ANA LOPEZ", Paciente: "SOFIA SILVA", CedulaPaciente: "0909090909", FechaHoraLlamado: "2026-12-15 10:30:00", FechaHoraAtencion: "2026-12-15 10:34:00", FechaHoraFinAtencion: "2026-12-15 10:52:00", EsperaMin: 4.0, DuracionConsultaMin: 18.0}},

		// Día 2026-12-16
		{AreaID: 1, RegistroMasivo: models.RegistroMasivo{ID: 10, Dia: "2026-12-16", Area: "CONSULTA EXTERNA", Consultorio: "10", CedulaMedico: "0102030405", Medico: "DR. CARLOS ALVAREZ", Paciente: "LUCIA TORRES", CedulaPaciente: "1010101010", FechaHoraLlamado: "2026-12-16 08:30:00", FechaHoraAtencion: "2026-12-16 08:34:00", FechaHoraFinAtencion: "2026-12-16 08:50:00", EsperaMin: 4.0, DuracionConsultaMin: 16.0}},
		{AreaID: 1, RegistroMasivo: models.RegistroMasivo{ID: 11, Dia: "2026-12-16", Area: "CONSULTA EXTERNA", Consultorio: "11", CedulaMedico: "1712345678", Medico: "DRA. MARIA CASTILLO", Paciente: "JORGE RAMIREZ", CedulaPaciente: "1111111111", FechaHoraLlamado: "2026-12-16 09:00:00", FechaHoraAtencion: "2026-12-16 09:02:00", FechaHoraFinAtencion: "2026-12-16 09:16:00", EsperaMin: 2.0, DuracionConsultaMin: 14.0}},
		{AreaID: 1, RegistroMasivo: models.RegistroMasivo{ID: 12, Dia: "2026-12-16", Area: "CONSULTA EXTERNA", Consultorio: "11", CedulaMedico: "1712345678", Medico: "DRA. MARIA CASTILLO", Paciente: "ANDREA ORTIZ", CedulaPaciente: "1212121212", FechaHoraLlamado: "2026-12-16 09:25:00", FechaHoraAtencion: "2026-12-16 09:28:00", FechaHoraFinAtencion: "2026-12-16 09:45:00", EsperaMin: 3.0, DuracionConsultaMin: 17.0}},
		{AreaID: 3, RegistroMasivo: models.RegistroMasivo{ID: 13, Dia: "2026-12-16", Area: "CARDIOLOGIA", Consultorio: "15", CedulaMedico: "1100223344", Medico: "DR. LUIS MORA", Paciente: "DIEGO CASTRO", CedulaPaciente: "1313131313", FechaHoraLlamado: "2026-12-16 11:00:00", FechaHoraAtencion: "2026-12-16 11:02:00", FechaHoraFinAtencion: "2026-12-16 11:30:00", EsperaMin: 2.0, DuracionConsultaMin: 28.0}},

		// Día 2026-12-17
		{AreaID: 2, RegistroMasivo: models.RegistroMasivo{ID: 14, Dia: "2026-12-17", Area: "PEDIATRIA", Consultorio: "12", CedulaMedico: "0911223344", Medico: "DRA. ANA LOPEZ", Paciente: "VALERIA PONCE", CedulaPaciente: "1414141414", FechaHoraLlamado: "2026-12-17 09:15:00", FechaHoraAtencion: "2026-12-17 09:18:00", FechaHoraFinAtencion: "2026-12-17 09:38:00", EsperaMin: 3.0, DuracionConsultaMin: 20.0}},
		{AreaID: 3, RegistroMasivo: models.RegistroMasivo{ID: 15, Dia: "2026-12-17", Area: "CARDIOLOGIA", Consultorio: "15", CedulaMedico: "1100223344", Medico: "DR. LUIS MORA", Paciente: "FERNANDO VEGA", CedulaPaciente: "1515151515", FechaHoraLlamado: "2026-12-17 10:00:00", FechaHoraAtencion: "2026-12-17 10:05:00", FechaHoraFinAtencion: "2026-12-17 10:27:00", EsperaMin: 5.0, DuracionConsultaMin: 22.0}},
		{AreaID: 1, RegistroMasivo: models.RegistroMasivo{ID: 16, Dia: "2026-12-17", Area: "CONSULTA EXTERNA", Consultorio: "10", CedulaMedico: "0102030405", Medico: "DR. CARLOS ALVAREZ", Paciente: "CAMILA REYES", CedulaPaciente: "1616161616", FechaHoraLlamado: "2026-12-17 10:30:00", FechaHoraAtencion: "2026-12-17 10:32:00", FechaHoraFinAtencion: "2026-12-17 10:44:00", EsperaMin: 2.0, DuracionConsultaMin: 12.0}},
	}

	return &MockReportesRepository{
		areas:     areas,
		medicos:   medicos,
		registros: registros,
	}
}

func round2(v float64) float64 {
	return math.Round(v*100) / 100
}

func (m *MockReportesRepository) filtrar(f models.FiltrosQuery) []registroInterno {
	var out []registroInterno
	for _, r := range m.registros {
		if r.Dia < f.FechaInicio || r.Dia > f.FechaFin {
			continue
		}
		if f.AreaID != nil && r.AreaID != *f.AreaID {
			continue
		}
		if f.CedulaMedico != nil && r.CedulaMedico != *f.CedulaMedico {
			continue
		}
		out = append(out, r)
	}
	return out
}

func (m *MockReportesRepository) GetMedicoPorDia(_ context.Context, f models.FiltrosQuery) ([]models.MedicoPorDia, error) {
	filtrados := m.filtrar(f)
	mapa := map[string]*models.MedicoPorDia{}
	for _, r := range filtrados {
		key := r.Dia + "|" + r.CedulaMedico
		item, ok := mapa[key]
		if !ok {
			item = &models.MedicoPorDia{
				CedulaMedico: r.CedulaMedico,
				Medico:       r.Medico,
				Dia:          r.Dia,
			}
			mapa[key] = item
		}
		item.TotalLlamados++
		if r.FechaHoraAtencion != "" {
			item.TotalAtenciones++
		}
		if r.FechaHoraFinAtencion != "" {
			item.TotalFinalizados++
		}
	}

	res := make([]models.MedicoPorDia, 0, len(mapa))
	for _, v := range mapa {
		// Solo mostrar médicos que efectivamente tuvieron al menos 1 consulta ese día
		if v.TotalAtenciones == 0 {
			continue
		}
		res = append(res, *v)
	}
	sort.Slice(res, func(i, j int) bool {
		if res[i].Dia != res[j].Dia {
			return res[i].Dia < res[j].Dia
		}
		return res[i].TotalAtenciones > res[j].TotalAtenciones
	})
	return res, nil
}

func (m *MockReportesRepository) GetConsultorioMedicoPorDia(_ context.Context, f models.FiltrosQuery) ([]models.ConsultorioMedicoDia, error) {
	filtrados := m.filtrar(f)
	mapa := map[string]*models.ConsultorioMedicoDia{}
	for _, r := range filtrados {
		key := r.Dia + "|" + r.Consultorio + "|" + r.CedulaMedico
		item, ok := mapa[key]
		if !ok {
			item = &models.ConsultorioMedicoDia{
				Consultorio:  r.Consultorio,
				CedulaMedico: r.CedulaMedico,
				Medico:       r.Medico,
				Dia:          r.Dia,
			}
			mapa[key] = item
		}
		item.TotalLlamados++
		if r.FechaHoraAtencion != "" {
			item.TotalAtenciones++
		}
	}

	res := make([]models.ConsultorioMedicoDia, 0, len(mapa))
	for _, v := range mapa {
		// Solo mostrar médicos que efectivamente tuvieron al menos 1 consulta ese día
		if v.TotalAtenciones == 0 {
			continue
		}
		res = append(res, *v)
	}
	sort.Slice(res, func(i, j int) bool {
		if res[i].Dia != res[j].Dia {
			return res[i].Dia < res[j].Dia
		}
		if res[i].Consultorio != res[j].Consultorio {
			return res[i].Consultorio < res[j].Consultorio
		}
		return res[i].TotalAtenciones > res[j].TotalAtenciones
	})
	return res, nil
}

func (m *MockReportesRepository) GetConsolidado(_ context.Context, f models.FiltrosQuery) (*models.ReporteConsolidado, error) {
	filtrados := m.filtrar(f)
	out := &models.ReporteConsolidado{
		PorArea:         []models.ResumenArea{},
		TendenciaDiaria: []models.TendenciaDia{},
		DetalleCompleto: []models.DetalleConsolidado{},
	}

	medicosSet := map[string]bool{}
	consSet := map[string]bool{}
	var sumEspera, sumDuracion, minDur, maxDur float64
	var cntEspera, cntDur int

	type areaAcc struct {
		area     string
		llamados int
		atend    int
		sumDur   float64
		cntDur   int
	}
	type diaAcc struct {
		dia      string
		llamados int
		atend    int
		fin      int
		sumDur   float64
		cntDur   int
	}
	type detAcc struct {
		dia, area, cons, medico string
		llamados, atend, fin    int
		sumDur, sumEsp          float64
		cntDur, cntEsp          int
	}

	areaMap := map[string]*areaAcc{}
	diaMap := map[string]*diaAcc{}
	detMap := map[string]*detAcc{}

	for _, r := range filtrados {
		out.KPIs.TotalLlamados++

		a, ok := areaMap[r.Area]
		if !ok {
			a = &areaAcc{area: r.Area}
			areaMap[r.Area] = a
		}
		a.llamados++

		d, ok := diaMap[r.Dia]
		if !ok {
			d = &diaAcc{dia: r.Dia}
			diaMap[r.Dia] = d
		}
		d.llamados++

		dk := r.Dia + "|" + r.Area + "|" + r.Consultorio + "|" + r.Medico
		det, ok := detMap[dk]
		if !ok {
			det = &detAcc{dia: r.Dia, area: r.Area, cons: r.Consultorio, medico: r.Medico}
			detMap[dk] = det
		}
		det.llamados++

		if r.FechaHoraAtencion != "" {
			out.KPIs.TotalAtenciones++
			medicosSet[r.CedulaMedico] = true
			consSet[r.Consultorio] = true
			a.atend++
			d.atend++
			det.atend++

			sumEspera += r.EsperaMin
			cntEspera++
			det.sumEsp += r.EsperaMin
			det.cntEsp++
		}

		if r.FechaHoraFinAtencion != "" {
			out.KPIs.TotalFinalizados++
			d.fin++
			det.fin++

			sumDuracion += r.DuracionConsultaMin
			if cntDur == 0 || r.DuracionConsultaMin < minDur {
				minDur = r.DuracionConsultaMin
			}
			if r.DuracionConsultaMin > maxDur {
				maxDur = r.DuracionConsultaMin
			}
			cntDur++

			a.sumDur += r.DuracionConsultaMin
			a.cntDur++
			d.sumDur += r.DuracionConsultaMin
			d.cntDur++
			det.sumDur += r.DuracionConsultaMin
			det.cntDur++
		}
	}

	out.KPIs.MedicosActivos = len(medicosSet)
	out.KPIs.ConsultoriosUsados = len(consSet)
	if cntEspera > 0 {
		out.KPIs.PromedioEsperaMin = round2(sumEspera / float64(cntEspera))
	}
	if cntDur > 0 {
		out.KPIs.DuracionPromedioMin = round2(sumDuracion / float64(cntDur))
		out.KPIs.DuracionTotalMin = round2(sumDuracion)
		out.KPIs.DuracionMinimaMin = round2(minDur)
		out.KPIs.DuracionMaximaMin = round2(maxDur)
	}

	for _, a := range areaMap {
		prom := 0.0
		if a.cntDur > 0 {
			prom = round2(a.sumDur / float64(a.cntDur))
		}
		out.PorArea = append(out.PorArea, models.ResumenArea{
			Area:                a.area,
			TotalLlamados:       a.llamados,
			TotalAtenciones:     a.atend,
			DuracionPromedioMin: prom,
		})
	}
	sort.Slice(out.PorArea, func(i, j int) bool { return out.PorArea[i].TotalLlamados > out.PorArea[j].TotalLlamados })

	for _, d := range diaMap {
		prom := 0.0
		if d.cntDur > 0 {
			prom = round2(d.sumDur / float64(d.cntDur))
		}
		out.TendenciaDiaria = append(out.TendenciaDiaria, models.TendenciaDia{
			Dia:                 d.dia,
			TotalLlamados:       d.llamados,
			TotalAtenciones:     d.atend,
			TotalFinalizados:    d.fin,
			DuracionPromedioMin: prom,
		})
	}
	sort.Slice(out.TendenciaDiaria, func(i, j int) bool { return out.TendenciaDiaria[i].Dia < out.TendenciaDiaria[j].Dia })

	for _, det := range detMap {
		// Solo incluir médicos/filas con al menos 1 consulta ese día
		if det.atend == 0 {
			continue
		}
		promDur, promEsp := 0.0, 0.0
		if det.cntDur > 0 {
			promDur = round2(det.sumDur / float64(det.cntDur))
		}
		if det.cntEsp > 0 {
			promEsp = round2(det.sumEsp / float64(det.cntEsp))
		}
		out.DetalleCompleto = append(out.DetalleCompleto, models.DetalleConsolidado{
			Dia:                 det.dia,
			Area:                det.area,
			Consultorio:         det.cons,
			Medico:              det.medico,
			TotalLlamados:       det.llamados,
			TotalAtenciones:     det.atend,
			TotalFinalizados:    det.fin,
			DuracionPromedioMin: promDur,
			DuracionTotalMin:    round2(det.sumDur),
			EsperaPromedioMin:   promEsp,
		})
	}
	sort.Slice(out.DetalleCompleto, func(i, j int) bool {
		if out.DetalleCompleto[i].Dia != out.DetalleCompleto[j].Dia {
			return out.DetalleCompleto[i].Dia > out.DetalleCompleto[j].Dia
		}
		return out.DetalleCompleto[i].Consultorio < out.DetalleCompleto[j].Consultorio
	})

	return out, nil
}

func (m *MockReportesRepository) GetRegistrosMasivos(_ context.Context, f models.FiltrosQuery) ([]models.RegistroMasivo, error) {
	filtrados := m.filtrar(f)
	res := make([]models.RegistroMasivo, 0, len(filtrados))
	for _, r := range filtrados {
		res = append(res, r.RegistroMasivo)
	}
	sort.Slice(res, func(i, j int) bool { return res[i].FechaHoraLlamado > res[j].FechaHoraLlamado })
	return res, nil
}

func (m *MockReportesRepository) GetFiltros(_ context.Context, f models.FiltrosQuery) (*models.FiltrosDisponibles, error) {
	filtrados := m.filtrar(f)
	medicosMap := map[string]string{}
	consMap := map[string]bool{}
	for _, r := range filtrados {
		// Solo médicos y consultorios que tuvieron al menos 1 consulta en el rango/día
		if r.FechaHoraAtencion == "" {
			continue
		}
		medicosMap[r.CedulaMedico] = r.Medico
		consMap[r.Consultorio] = true
	}

	medicosConConsulta := make([]models.MedicoOpcion, 0, len(medicosMap))
	for ced, nom := range medicosMap {
		medicosConConsulta = append(medicosConConsulta, models.MedicoOpcion{
			Cedula: ced,
			Nombre: nom,
		})
	}
	sort.Slice(medicosConConsulta, func(i, j int) bool {
		return medicosConConsulta[i].Nombre < medicosConConsulta[j].Nombre
	})

	cons := make([]string, 0, len(consMap))
	for k := range consMap {
		cons = append(cons, k)
	}
	sort.Strings(cons)

	return &models.FiltrosDisponibles{
		Areas:        m.areas,
		Medicos:      medicosConConsulta,
		Consultorios: cons,
	}, nil
}

