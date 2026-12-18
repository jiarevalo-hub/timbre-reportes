package handlers

import (
	"fmt"
	"net/http"
	"strconv"
	"time"

	"github.com/gin-gonic/gin"
	"timbre-reportes/backend/internal/models"
	"timbre-reportes/backend/internal/repository"
	"timbre-reportes/backend/internal/services"
)

type ReportesHandler struct {
	Repo repository.ReportesRepositoryInterface
}

func NewReportesHandler(repo repository.ReportesRepositoryInterface) *ReportesHandler {
	return &ReportesHandler{Repo: repo}
}

func parseFiltros(c *gin.Context) (models.FiltrosQuery, error) {
	fechaUnica := c.Query("fecha")
	fechaInicio := c.DefaultQuery("fecha_inicio", "2000-01-01")
	fechaFin := c.DefaultQuery("fecha_fin", "2100-12-31")
	if fechaUnica != "" {
		fechaInicio = fechaUnica
		fechaFin = fechaUnica
	}
	f := models.FiltrosQuery{
		FechaInicio: fechaInicio,
		FechaFin:    fechaFin,
	}
	if rawArea := c.Query("area_id"); rawArea != "" {
		id, err := strconv.Atoi(rawArea)
		if err != nil {
			return f, err
		}
		f.AreaID = &id
	}
	if cedula := c.Query("cedula_medico"); cedula != "" {
		f.CedulaMedico = &cedula
	}
	return f, nil
}

func (h *ReportesHandler) MedicoPorDia(c *gin.Context) {
	filtros, err := parseFiltros(c)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "area_id debe ser un número entero"})
		return
	}
	data, err := h.Repo.GetMedicoPorDia(c.Request.Context(), filtros)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"data": data})
}

func (h *ReportesHandler) ConsultorioMedicoPorDia(c *gin.Context) {
	filtros, err := parseFiltros(c)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "area_id debe ser un número entero"})
		return
	}
	data, err := h.Repo.GetConsultorioMedicoPorDia(c.Request.Context(), filtros)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"data": data})
}

func (h *ReportesHandler) Consolidado(c *gin.Context) {
	filtros, err := parseFiltros(c)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "area_id debe ser un número entero"})
		return
	}
	data, err := h.Repo.GetConsolidado(c.Request.Context(), filtros)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"data": data})
}

func (h *ReportesHandler) Filtros(c *gin.Context) {
	filtros, err := parseFiltros(c)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "area_id debe ser un número entero"})
		return
	}
	data, err := h.Repo.GetFiltros(c.Request.Context(), filtros)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"data": data})
}

func (h *ReportesHandler) ExportarExcel(c *gin.Context) {
	filtros, err := parseFiltros(c)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "area_id debe ser un número entero"})
		return
	}

	ctx := c.Request.Context()
	medicoDia, err := h.Repo.GetMedicoPorDia(ctx, filtros)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	consultorioDia, err := h.Repo.GetConsultorioMedicoPorDia(ctx, filtros)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	consolidado, err := h.Repo.GetConsolidado(ctx, filtros)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	registros, err := h.Repo.GetRegistrosMasivos(ctx, filtros)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	buf, err := services.GenerarExcelReportes(medicoDia, consultorioDia, consolidado, registros)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	filename := fmt.Sprintf("reporte_atenciones_%s.xlsx", time.Now().Format("2006-01-02"))
	c.Header("Content-Disposition", fmt.Sprintf("attachment; filename=%s", filename))
	c.Data(
		http.StatusOK,
		"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
		buf.Bytes(),
	)
}