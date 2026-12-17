package services

import (
	"bytes"

	"github.com/xuri/excelize/v2"
	"timbre-reportes/backend/internal/models"
)

func GenerarExcelReportes(
	medicoDia []models.MedicoPorDia,
	consultorioDia []models.ConsultorioMedicoDia,
	consolidado *models.ReporteConsolidado,
	registros []models.RegistroMasivo,
) (*bytes.Buffer, error) {
	f := excelize.NewFile()
	defer f.Close()

	headerStyle, _ := f.NewStyle(&excelize.Style{
		Font: &excelize.Font{Bold: true, Color: "#FFFFFF"},
		Fill: excelize.Fill{Type: "pattern", Color: []string{"#1F4E78"}, Pattern: 1},
	})

	writeHeaders := func(sheet string, headers []string) {
		for i, h := range headers {
			cell, _ := excelize.CoordinatesToCellName(i+1, 1)
			f.SetCellValue(sheet, cell, h)
		}
		endCell, _ := excelize.CoordinatesToCellName(len(headers), 1)
		f.SetCellStyle(sheet, "A1", endCell, headerStyle)
	}

	// 1. Hoja: Resumen KPIs
	s1 := "Resumen KPIs"
	f.SetSheetName("Sheet1", s1)
	writeHeaders(s1, []string{"Indicador", "Valor"})
	kpis := [][]any{
		{"Total Llamados", consolidado.KPIs.TotalLlamados},
		{"Total Atenciones", consolidado.KPIs.TotalAtenciones},
		{"Total Finalizados", consolidado.KPIs.TotalFinalizados},
		{"Médicos con Llamados", consolidado.KPIs.MedicosActivos},
		{"Consultorios Usados", consolidado.KPIs.ConsultoriosUsados},
		{"Espera Promedio (min)", consolidado.KPIs.PromedioEsperaMin},
		{"Duración Promedio Consulta (min)", consolidado.KPIs.DuracionPromedioMin},
		{"Duración Total Consultas (min)", consolidado.KPIs.DuracionTotalMin},
		{"Duración Mínima Consulta (min)", consolidado.KPIs.DuracionMinimaMin},
		{"Duración Máxima Consulta (min)", consolidado.KPIs.DuracionMaximaMin},
	}
	for i, row := range kpis {
		f.SetCellValue(s1, mustCell(1, i+2), row[0])
		f.SetCellValue(s1, mustCell(2, i+2), row[1])
	}
	f.SetColWidth(s1, "A", "A", 34)
	f.SetColWidth(s1, "B", "B", 18)

	// 2. Hoja: Medico por Dia
	s2 := "Medico por Dia"
	f.NewSheet(s2)
	writeHeaders(s2, []string{"Día", "Cédula Médico", "Médico", "Total Llamados", "Total Atenciones", "Total Finalizados"})
	for i, r := range medicoDia {
		row := i + 2
		f.SetCellValue(s2, mustCell(1, row), r.Dia)
		f.SetCellValue(s2, mustCell(2, row), r.CedulaMedico)
		f.SetCellValue(s2, mustCell(3, row), r.Medico)
		f.SetCellValue(s2, mustCell(4, row), r.TotalLlamados)
		f.SetCellValue(s2, mustCell(5, row), r.TotalAtenciones)
		f.SetCellValue(s2, mustCell(6, row), r.TotalFinalizados)
	}
	f.SetColWidth(s2, "A", "F", 20)

	// 3. Hoja: Consultorio y Medico
	s3 := "Consultorio y Medico"
	f.NewSheet(s3)
	writeHeaders(s3, []string{"Día", "Consultorio", "Cédula Médico", "Médico", "Total Llamados", "Total Atenciones"})
	for i, r := range consultorioDia {
		row := i + 2
		f.SetCellValue(s3, mustCell(1, row), r.Dia)
		f.SetCellValue(s3, mustCell(2, row), r.Consultorio)
		f.SetCellValue(s3, mustCell(3, row), r.CedulaMedico)
		f.SetCellValue(s3, mustCell(4, row), r.Medico)
		f.SetCellValue(s3, mustCell(5, row), r.TotalLlamados)
		f.SetCellValue(s3, mustCell(6, row), r.TotalAtenciones)
	}
	f.SetColWidth(s3, "A", "F", 20)

	// 4. Hoja: Consolidado Masivo
	s4 := "Consolidado Masivo"
	f.NewSheet(s4)
	writeHeaders(s4, []string{
		"Día", "Área", "Consultorio", "Médico",
		"Total Llamados", "Total Atenciones", "Total Finalizados",
		"Duración Promedio (min)", "Duración Total (min)", "Espera Promedio (min)",
	})
	for i, r := range consolidado.DetalleCompleto {
		row := i + 2
		f.SetCellValue(s4, mustCell(1, row), r.Dia)
		f.SetCellValue(s4, mustCell(2, row), r.Area)
		f.SetCellValue(s4, mustCell(3, row), r.Consultorio)
		f.SetCellValue(s4, mustCell(4, row), r.Medico)
		f.SetCellValue(s4, mustCell(5, row), r.TotalLlamados)
		f.SetCellValue(s4, mustCell(6, row), r.TotalAtenciones)
		f.SetCellValue(s4, mustCell(7, row), r.TotalFinalizados)
		f.SetCellValue(s4, mustCell(8, row), r.DuracionPromedioMin)
		f.SetCellValue(s4, mustCell(9, row), r.DuracionTotalMin)
		f.SetCellValue(s4, mustCell(10, row), r.EsperaPromedioMin)
	}
	f.SetColWidth(s4, "A", "J", 22)

	// 5. Hoja: Detalle Atenciones (registro por registro con duraciones)
	s5 := "Detalle Atenciones"
	f.NewSheet(s5)
	writeHeaders(s5, []string{
		"ID", "Día", "Área", "Consultorio", "Cédula Médico", "Médico",
		"Paciente", "Cédula Paciente", "Hora Llamado", "Hora 2do Llamado",
		"Inicio Atención", "Fin Atención", "Espera (min)", "Duración Consulta (min)",
	})
	for i, r := range registros {
		row := i + 2
		f.SetCellValue(s5, mustCell(1, row), r.ID)
		f.SetCellValue(s5, mustCell(2, row), r.Dia)
		f.SetCellValue(s5, mustCell(3, row), r.Area)
		f.SetCellValue(s5, mustCell(4, row), r.Consultorio)
		f.SetCellValue(s5, mustCell(5, row), r.CedulaMedico)
		f.SetCellValue(s5, mustCell(6, row), r.Medico)
		f.SetCellValue(s5, mustCell(7, row), r.Paciente)
		f.SetCellValue(s5, mustCell(8, row), r.CedulaPaciente)
		f.SetCellValue(s5, mustCell(9, row), r.FechaHoraLlamado)
		f.SetCellValue(s5, mustCell(10, row), r.FechaHoraLlamado2)
		f.SetCellValue(s5, mustCell(11, row), r.FechaHoraAtencion)
		f.SetCellValue(s5, mustCell(12, row), r.FechaHoraFinAtencion)
		f.SetCellValue(s5, mustCell(13, row), r.EsperaMin)
		f.SetCellValue(s5, mustCell(14, row), r.DuracionConsultaMin)
	}
	f.SetColWidth(s5, "A", "N", 20)

	return f.WriteToBuffer()
}

func mustCell(col, row int) string {
	cell, _ := excelize.CoordinatesToCellName(col, row)
	return cell
}