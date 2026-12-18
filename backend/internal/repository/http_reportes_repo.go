package repository

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/url"
	"strings"
	"sync"
	"time"

	"timbre-reportes/backend/internal/models"
)

const (
	timbreDateLayout = "2006-01-02 15:04:05"
	cacheTTL         = 30 * time.Second
	maxWorkers       = 20
)

type HttpReportesRepository struct {
	baseURL string
	client  *http.Client

	mu       sync.Mutex
	cachedAt time.Time
	snapshot *MockReportesRepository
}

func NewHttpReportesRepository(baseURL string) *HttpReportesRepository {
	cleanURL := strings.TrimRight(strings.TrimSpace(baseURL), "/")
	if !strings.HasPrefix(cleanURL, "http://") && !strings.HasPrefix(cleanURL, "https://") {
		cleanURL = "http://" + cleanURL
	}

	transport := &http.Transport{
		MaxIdleConns:        50,
		MaxIdleConnsPerHost: 50,
		IdleConnTimeout:     60 * time.Second,
	}

	return &HttpReportesRepository{
		baseURL: cleanURL,
		client: &http.Client{
			Timeout:   15 * time.Second,
			Transport: transport,
		},
	}
}

// --- Estructuras de respuesta de la API externa (FastAPI :8001) ---

type apiRequestBody struct {
	Channel string `json:"channel"`
	Process string `json:"process"`
	Data    []any  `json:"data"`
}

type apiResponseEnvelope[T any] struct {
	Status  int    `json:"status"`
	Process string `json:"process"`
	Message string `json:"message"`
	Data    []T    `json:"data"`
}

type apiPantallaItem struct {
	Paciente     string `json:"paciente"`
	Consultorio  string `json:"consultorio"`
	FechaHora    string `json:"fecha_hora"`
	CedulaMedico string `json:"cedula_medico"`
	Area         any    `json:"area"` // Puede llegar como ID numérico (1) o nombre ("PLANTA BAJA")
}

type apiHistorialMedicoItem struct {
	FechaHora            string  `json:"fecha_hora"`
	Consultorio          string  `json:"consultorio"`
	Paciente             string  `json:"paciente"`
	FechaHoraLlamado2    *string `json:"fecha_hora_llamado2"`
	FechaHoraAtencion    *string `json:"fecha_hora_atencion"`
	FechaHoraFinAtencion *string `json:"fecha_hora_fin_atencion"`
}

func (h *HttpReportesRepository) postJSON(ctx context.Context, path string, process string, out any) error {
	payload, err := json.Marshal(apiRequestBody{
		Channel: "BACKEND",
		Process: process,
		Data:    []any{},
	})
	if err != nil {
		return err
	}

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, h.baseURL+path, bytes.NewReader(payload))
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", "application/json")

	resp, err := h.client.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()

	if resp.StatusCode >= 400 {
		return fmt.Errorf("error HTTP %d en %s", resp.StatusCode, path)
	}
	return json.NewDecoder(resp.Body).Decode(out)
}

func (h *HttpReportesRepository) getJSON(ctx context.Context, path string, out any) error {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, h.baseURL+path, nil)
	if err != nil {
		return err
	}

	resp, err := h.client.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()

	if resp.StatusCode >= 400 {
		return fmt.Errorf("error HTTP %d en %s", resp.StatusCode, path)
	}
	return json.NewDecoder(resp.Body).Decode(out)
}

func resolverArea(raw any, areaPorID map[int]string, areaPorNombre map[string]int) (int, string) {
	switch v := raw.(type) {
	case float64:
		id := int(v)
		if nombre, ok := areaPorID[id]; ok {
			return id, nombre
		}
		return id, fmt.Sprintf("ÁREA %d", id)
	case string:
		nombre := strings.TrimSpace(v)
		if nombre == "" {
			return 0, "SIN ÁREA"
		}
		if id, ok := areaPorNombre[strings.ToUpper(nombre)]; ok {
			return id, nombre
		}
		return 0, nombre
	default:
		return 0, "SIN ÁREA"
	}
}

func calcularMinutos(inicioStr string, finStr string) float64 {
	if inicioStr == "" || finStr == "" {
		return 0
	}
	tIni, err1 := time.Parse(timbreDateLayout, inicioStr)
	tFin, err2 := time.Parse(timbreDateLayout, finStr)
	if err1 != nil || err2 != nil || tFin.Before(tIni) {
		return 0
	}
	return round2(tFin.Sub(tIni).Minutes())
}

func derefStr(s *string) string {
	if s == nil {
		return ""
	}
	return strings.TrimSpace(*s)
}

// obtenerSnapshot trae los datos en vivo de 172.16.27.16:8001 usando goroutines y caché de 30s
func (h *HttpReportesRepository) obtenerSnapshot(ctx context.Context) (*MockReportesRepository, error) {
	h.mu.Lock()
	defer h.mu.Unlock()

	if h.snapshot != nil && time.Since(h.cachedAt) < cacheTTL {
		return h.snapshot, nil
	}

	// 1. Consultar catálogos de médicos, áreas y llamados actuales de pantalla en paralelo
	var (
		medResp apiResponseEnvelope[models.MedicoOpcion]
		arResp  apiResponseEnvelope[models.AreaOpcion]
		panResp apiResponseEnvelope[apiPantallaItem]
		errMed  error
		errAr   error
	)

	var wgInit sync.WaitGroup
	wgInit.Add(3)
	go func() {
		defer wgInit.Done()
		errMed = h.postJSON(ctx, "/api/v1/medicos/consultas", "LISTAR_MEDICOS_ACTIVOS", &medResp)
	}()
	go func() {
		defer wgInit.Done()
		errAr = h.postJSON(ctx, "/api/v1/areas/consultas", "LISTAR_AREAS_ACTIVAS", &arResp)
	}()
	go func() {
		defer wgInit.Done()
		_ = h.getJSON(ctx, "/api/v1/llamados/pantalla", &panResp)
	}()
	wgInit.Wait()

	if errMed != nil {
		return nil, fmt.Errorf("no se pudo consultar médicos en %s: %w", h.baseURL, errMed)
	}
	if errAr != nil {
		return nil, fmt.Errorf("no se pudo consultar áreas en %s: %w", h.baseURL, errAr)
	}

	areaPorID := make(map[int]string, len(arResp.Data))
	areaPorNombre := make(map[string]int, len(arResp.Data))
	for _, a := range arResp.Data {
		areaPorID[a.ID] = a.Nombre
		areaPorNombre[strings.ToUpper(strings.TrimSpace(a.Nombre))] = a.ID
	}

	type areaInfo struct {
		id     int
		nombre string
	}
	areaPorMedico := map[string]areaInfo{}
	areaPorConsultorio := map[string]areaInfo{}
	for _, p := range panResp.Data {
		aid, anombre := resolverArea(p.Area, areaPorID, areaPorNombre)
		if anombre != "SIN ÁREA" {
			areaPorMedico[p.CedulaMedico] = areaInfo{id: aid, nombre: anombre}
			areaPorConsultorio[p.Consultorio] = areaInfo{id: aid, nombre: anombre}
		}
	}

	// 2. Consultar historial de llamados de cada médico en paralelo (pool de goroutines)
	type medicoHistorial struct {
		medico models.MedicoOpcion
		items  []apiHistorialMedicoItem
	}

	jobs := make(chan models.MedicoOpcion, len(medResp.Data))
	results := make(chan medicoHistorial, len(medResp.Data))

	numWorkers := maxWorkers
	if len(medResp.Data) < numWorkers {
		numWorkers = len(medResp.Data)
	}
	if numWorkers == 0 {
		numWorkers = 1
	}

	var wg sync.WaitGroup
	for i := 0; i < numWorkers; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for m := range jobs {
				var hist apiResponseEnvelope[apiHistorialMedicoItem]
				path := "/api/v1/llamados/medico/" + url.PathEscape(m.Cedula)
				if err := h.getJSON(ctx, path, &hist); err == nil && len(hist.Data) > 0 {
					results <- medicoHistorial{medico: m, items: hist.Data}
				}
			}
		}()
	}

	for _, m := range medResp.Data {
		jobs <- m
	}
	close(jobs)

	go func() {
		wg.Wait()
		close(results)
	}()

	// 3. Construir el conjunto unificado de registros con espera y duración calculadas
	var registros []registroInterno
	idSeq := 1
	for res := range results {
		for _, it := range res.items {
			dia := ""
			if len(it.FechaHora) >= 10 {
				dia = it.FechaHora[:10]
			}
			llamado2 := derefStr(it.FechaHoraLlamado2)
			atencion := derefStr(it.FechaHoraAtencion)
			finAtencion := derefStr(it.FechaHoraFinAtencion)

			aInfo, ok := areaPorMedico[res.medico.Cedula]
			if !ok {
				aInfo, ok = areaPorConsultorio[it.Consultorio]
			}
			if !ok {
				aInfo = areaInfo{id: 0, nombre: "SIN ÁREA"}
			}

			registros = append(registros, registroInterno{
				AreaID: aInfo.id,
				RegistroMasivo: models.RegistroMasivo{
					ID:                   idSeq,
					Dia:                  dia,
					Area:                 aInfo.nombre,
					Consultorio:          it.Consultorio,
					CedulaMedico:         res.medico.Cedula,
					Medico:               res.medico.Nombre,
					Paciente:             it.Paciente,
					CedulaPaciente:       "",
					FechaHoraLlamado:     it.FechaHora,
					FechaHoraLlamado2:    llamado2,
					FechaHoraAtencion:    atencion,
					FechaHoraFinAtencion: finAtencion,
					EsperaMin:            calcularMinutos(it.FechaHora, atencion),
					DuracionConsultaMin:  calcularMinutos(atencion, finAtencion),
				},
			})
			idSeq++
		}
	}

	h.snapshot = &MockReportesRepository{
		areas:     arResp.Data,
		medicos:   medResp.Data,
		registros: registros,
	}
	h.cachedAt = time.Now()
	return h.snapshot, nil
}

func (h *HttpReportesRepository) GetMedicoPorDia(ctx context.Context, f models.FiltrosQuery) ([]models.MedicoPorDia, error) {
	snap, err := h.obtenerSnapshot(ctx)
	if err != nil {
		return nil, err
	}
	return snap.GetMedicoPorDia(ctx, f)
}

func (h *HttpReportesRepository) GetConsultorioMedicoPorDia(ctx context.Context, f models.FiltrosQuery) ([]models.ConsultorioMedicoDia, error) {
	snap, err := h.obtenerSnapshot(ctx)
	if err != nil {
		return nil, err
	}
	return snap.GetConsultorioMedicoPorDia(ctx, f)
}

func (h *HttpReportesRepository) GetConsolidado(ctx context.Context, f models.FiltrosQuery) (*models.ReporteConsolidado, error) {
	snap, err := h.obtenerSnapshot(ctx)
	if err != nil {
		return nil, err
	}
	return snap.GetConsolidado(ctx, f)
}

func (h *HttpReportesRepository) GetRegistrosMasivos(ctx context.Context, f models.FiltrosQuery) ([]models.RegistroMasivo, error) {
	snap, err := h.obtenerSnapshot(ctx)
	if err != nil {
		return nil, err
	}
	return snap.GetRegistrosMasivos(ctx, f)
}

func (h *HttpReportesRepository) GetFiltros(ctx context.Context, f models.FiltrosQuery) (*models.FiltrosDisponibles, error) {
	snap, err := h.obtenerSnapshot(ctx)
	if err != nil {
		return nil, err
	}
	return snap.GetFiltros(ctx, f)
}
