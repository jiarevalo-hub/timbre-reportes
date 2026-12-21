package main

import (
	"log"
	"net/http"
	"os"
	"strings"

	"github.com/gin-contrib/cors"
	"github.com/gin-gonic/gin"
	"github.com/joho/godotenv"
	"timbre-reportes/backend/internal/database"
	"timbre-reportes/backend/internal/handlers"
	"timbre-reportes/backend/internal/repository"
)

func main() {
	_ = godotenv.Load()

	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}
	corsOriginRaw := os.Getenv("CORS_ORIGIN")
	if corsOriginRaw == "" {
		corsOriginRaw = "http://localhost:5173"
	}
	var allowedOrigins []string
	for _, o := range strings.Split(corsOriginRaw, ",") {
		trimmed := strings.TrimSpace(o)
		if trimmed != "" {
			allowedOrigins = append(allowedOrigins, trimmed)
		}
	}

	dataSource := strings.ToLower(strings.TrimSpace(os.Getenv("DATA_SOURCE")))
	if dataSource == "" && os.Getenv("USE_MOCK_DB") == "true" {
		dataSource = "mock"
	}

	var repo repository.ReportesRepositoryInterface
	switch dataSource {
	case "api":
		apiURL := os.Getenv("TIMBRE_API_URL")
		if apiURL == "" {
			apiURL = "http://172.16.27.16:8001"
		}
		log.Printf("Modo API remota activado (consumiendo datos reales desde %s)", apiURL)
		repo = repository.NewHttpReportesRepository(apiURL)
	case "mock":
		log.Println("Modo MOCK activado (datos de prueba en memoria, sin PostgreSQL)")
		repo = repository.NewMockReportesRepository()
	default:
		pool := database.Connect(os.Getenv("DATABASE_URL"))
		defer pool.Close()
		repo = repository.NewReportesRepository(pool)
	}

	handler := handlers.NewReportesHandler(repo)

	r := gin.Default()
	r.Use(cors.New(cors.Config{
		AllowOrigins:  allowedOrigins,
		AllowMethods:  []string{"GET", "OPTIONS"},
		AllowHeaders:  []string{"Origin", "Content-Type"},
		ExposeHeaders: []string{"Content-Disposition"},
	}))

	r.GET("/health", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{"status": "ok"})
	})

	api := r.Group("/api/v1/reportes")
	{
		api.GET("/filtros", handler.Filtros)
		api.GET("/medico-por-dia", handler.MedicoPorDia)
		api.GET("/consultorio-medico-por-dia", handler.ConsultorioMedicoPorDia)
		api.GET("/consolidado", handler.Consolidado)
		api.GET("/exportar-excel", handler.ExportarExcel)
	}

	log.Printf("Backend Go corriendo en http://localhost:%s", port)
	if err := r.Run(":" + port); err != nil {
		log.Fatal(err)
	}
}