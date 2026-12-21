# Etapa 1: Compilación del binario estático de Go
FROM golang:alpine AS builder

WORKDIR /app

# Permitir descarga automática de toolchain si go.mod requiere versión más reciente
ENV GOTOOLCHAIN=auto

COPY go.mod go.sum ./
RUN go mod download

COPY . .

RUN CGO_ENABLED=0 GOOS=linux go build -ldflags="-s -w" -o /app/server ./cmd/api

# Etapa 2: Imagen final ligera de producción
FROM alpine:3.21

ENV TZ=America/Guayaquil \
    PORT=8080 \
    GIN_MODE=release

RUN apk add --no-cache ca-certificates tzdata wget \
    && addgroup -S appgroup \
    && adduser -S appuser -G appgroup

WORKDIR /app

COPY --from=builder /app/server /app/server

RUN chown -R appuser:appgroup /app

USER appuser

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD wget -qO- http://127.0.0.1:8080/health || exit 1

CMD ["/app/server"]
