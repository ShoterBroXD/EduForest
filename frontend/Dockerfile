# Imagen de la interfaz web (servicio "ui" en Compose).
# Se construye desde la raíz del repo porque usa frontend/ y go/cmd/web.

# Etapa 1: compila la SPA de React con Vite.
FROM node:22-alpine AS spa
WORKDIR /spa
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

# Etapa 2: compila el servidor web en Go (solo usa la librería estándar).
FROM golang:1.26-alpine AS web
WORKDIR /src
COPY go/go.mod go/go.sum ./
COPY go/cmd/web ./cmd/web
RUN CGO_ENABLED=0 GOOS=linux go build -ldflags="-s -w" -o /out/web ./cmd/web

# Etapa 3: imagen final con el binario y los archivos estáticos.
FROM alpine:3.21
RUN adduser -D -u 10001 eduforest
WORKDIR /app
COPY --from=web /out/web /app/web
COPY --from=spa /spa/dist /app/static
USER eduforest
ENV WEB_ADDR=:3000 STATIC_DIR=/app/static API_URL=http://api:8080
EXPOSE 3000
CMD ["/app/web"]
