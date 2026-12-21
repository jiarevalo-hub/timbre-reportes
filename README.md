# EUS Timbre Reportes (`eus_timbre_reportes`)

Dashboard de reportes y estadísticas de atenciones médicas con **Backend en Golang (Gin + pgx/v5 + Excelize)** y **Frontend en React + TypeScript + Recharts**.

## Funcionalidades
- **Selector interactivo de días (Lunes a Domingo)**: filtra las gráficas y tablas por día específico o muestra la semana completa.
- **Reporte 1 (Médico × Día)**: gráfica por nombre del médico y día + tabla matriz (Médico en filas, Lunes–Domingo con fecha en columnas).
- **Reporte 2 (Consultorio × Día)**: gráfica y tabla matriz de atenciones por consultorio de Lunes a Domingo.
- **Consolidado y Exportación a Excel (`.xlsx`)**: genera un archivo Excel descargable de 5 hojas (KPIs y duraciones de consulta/espera, Médico por Día, Consultorio y Médico, Consolidado Masivo y Detalle de Atenciones).
- **Filtro automático de médicos activos**: muestra únicamente médicos que tuvieron al menos 1 consulta sin borrar ni modificar registros en la base de datos.

---

## Despliegue con Docker Compose (recomendado)

### 1. (Opcional) Configurar variables de entorno
```bash
cp .env.example .env
```
Edita `.env` si deseas cambiar la fuente de datos (`DATA_SOURCE=api`, `DATA_SOURCE=postgres` o `DATA_SOURCE=mock`), los puertos o la URL de la base de datos.

### 2. Construir y levantar los contenedores
```bash
docker compose up -d --build
```

### 3. Verificar estado y logs
```bash
docker compose ps
docker compose logs -f
```

### 4. Acceso
- **Frontend (Dashboard React):** `http://localhost:5173`
- **Backend API (Go):** `http://localhost:8080`
- **Health check:** `http://localhost:8080/health`
- **Descargar Excel completo:** `http://localhost:8080/api/v1/reportes/exportar-excel`

### 5. Detener servicios
```bash
docker compose down
```

---

## Ejecución local sin Docker

### Backend (Go)
```bash
cd backend
cp .env.example .env
go run ./cmd/api
```

### Frontend (React)
```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

---

## Fuentes de datos soportadas (`DATA_SOURCE`)
| Valor | Comportamiento |
| :--- | :--- |
| `api` | Consume en vivo la API FastAPI (`TIMBRE_API_URL`) usando goroutines concurrentes y caché de 30 s. |
| `postgres` | Consulta directa de solo lectura (`SELECT`) contra PostgreSQL (`DATABASE_URL`) con todo el histórico completo. |
| `mock` | Datos ficticios en memoria para pruebas rápidas sin dependencias externas. |
