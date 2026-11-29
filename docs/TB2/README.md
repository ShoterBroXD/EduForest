# TB2: interfaz web, integración con el clúster y prueba de punta a punta

## Arquitectura final

![Arquitectura TB2](figuras/fig_arquitectura_tb2.png)

El navegador solo habla con el contenedor `ui`. Ese contenedor es un servidor web en Go que entrega la SPA de React y reenvía `/api`, `/ws` y `/swagger` a la API. Así el navegador usa un solo origen y la API no queda expuesta a otros sitios.

Docker Compose separa tres redes:

| Red | Quién la usa | Para qué |
|---|---|---|
| `web` | ui y api | REST con JWT y WebSocket |
| `cluster` | api y nodos | TCP con mensajes JSON |
| `datos` | api, MongoDB y Redis | persistencia y caché |

La interfaz no ve a los nodos ni a las bases de datos. Los nodos no ven a MongoDB ni a Redis.

## Cómo se integra la API con el clúster de ML

La API cumple dos papeles. Hacia afuera atiende REST y WebSocket. Hacia adentro es el coordinador del clúster: conoce la dirección de cada nodo por la variable `NODES` y les habla por TCP con el paquete `internal/cluster`.

### Entrenamiento

![Secuencia del entrenamiento](figuras/fig_secuencia_entrenamiento.png)

1. La SPA envía `POST /api/entrenamientos`. La API revisa el token y el rol, guarda el entrenamiento como `en_curso` en MongoDB y responde 202 con el id. El trabajo sigue en una goroutine.
2. El coordinador abre una goroutine por nodo. A cada uno le manda su fragmento con `LOAD` y luego sus árboles con `TRAIN`.
3. Cada nodo construye sus árboles con su worker pool. Por cada árbol terminado envía `PROGRESS`. La API pasa ese evento al hub de WebSocket y la pantalla de entrenamiento avanza en vivo.
4. Al terminar, cada nodo devuelve `RESULT` con sus árboles. Si un nodo falla, sus árboles se vuelven a pedir a otro nodo.
5. La API une el bosque, lo evalúa con 2024, guarda métricas, colegios y logs en MongoDB, y deja el ranking y el impacto listos en Redis.

El código está en `go/internal/api/training.go` (`handleEntrenar` y `runTraining`) y en `go/internal/cluster/coordinator.go` (`Train`).

### Predicción

![Secuencia de la predicción](figuras/fig_secuencia_prediccion.png)

1. La SPA envía `POST /api/predicciones`. La API arma el vector de 15 variables y busca la respuesta en Redis.
2. Si no está, manda `PREDICT` a todos los nodos en paralelo. Cada nodo vota con sus árboles y la API suma los votos.
3. La respuesta se guarda en Redis. La siguiente consulta igual sale de la caché.

El código está en `go/internal/api/handlers.go` (`handlePredecir`) y en `go/internal/cluster/coordinator.go` (`Predict`).

### Seguir una petición en los logs

Cada petición lleva un `X-Request-ID`. Lo crea el contenedor `ui`, la API lo reutiliza y lo envía a los nodos dentro del mensaje `PREDICT`. Por eso la misma consulta aparece con el mismo id en los tres componentes:

```
[web]   POST /api/predicciones 1.5ms id=55cff14ad248
[api]   POST /api/predicciones 200 1.1ms id=55cff14ad248
[nodo1] PREDICT id=55cff14ad248 modelo riesgo-sharding-20261126-230357: 1 fila(s), 10 árboles votaron
[nodo2] PREDICT id=55cff14ad248 modelo riesgo-sharding-20261126-230357: 1 fila(s), 10 árboles votaron
[nodo3] PREDICT id=55cff14ad248 modelo riesgo-sharding-20261126-230357: 1 fila(s), 10 árboles votaron
[nodo4] PREDICT id=55cff14ad248 modelo riesgo-sharding-20261126-230357: 1 fila(s), 10 árboles votaron
```

En el entrenamiento se sigue el id del modelo, que aparece en el log de la API y en el de cada nodo.

## Políticas de seguridad

| Política | Dónde |
|---|---|
| JWT HS256 con vencimiento y roles admin y analista | `internal/api/auth.go` |
| CORS solo para la UI, también en el WebSocket | `internal/api/security.go`, `ws.go` |
| Máximo 10 intentos de login por minuto por IP, luego 429 | `internal/api/security.go` |
| Claves con PBKDF2 y sal | `internal/api/auth.go` |
| Cuerpo máximo de 1 MB y cabeceras nosniff, DENY y no-referrer | `internal/api/security.go` |
| CSP estricta en la SPA, sin scripts externos | `cmd/web/main.go` |
| Sesión en sessionStorage, se borra al cerrar la pestaña | `frontend/src/api.js` |

## Prueba de punta a punta

El comando `go/cmd/e2e` recorre el ciclo completo con el sistema levantado y marca cada paso como PASA o FALLA. Al final guarda la evidencia de cada componente.

```bash
docker compose up --build -d
cd go
go run ./cmd/e2e                  # ciclo completo
go run ./cmd/e2e -caida nodo3     # además apaga nodo3 a mitad del entrenamiento
```

Pasos que revisa:

| # | Paso | Componentes |
|---|---|---|
| 1 | La UI sirve la SPA con CSP | ui |
| 2 | La UI reenvía /api a la API | ui, api |
| 3 | Sin token la API responde 401 | api |
| 4 | CORS acepta la UI y rechaza otro origen | api |
| 5 | Login con JWT | api, MongoDB |
| 6 | Los 4 nodos responden PING | api, nodos |
| 7 | WebSocket conectado a través de la UI | ui, api |
| 8 | Entrenamiento iniciado | api, MongoDB |
| 9 | Progreso en vivo por WebSocket hasta el fin | nodos, api, ui |
| 10 | Entrenamiento guardado con métricas y reporte por nodo | api, MongoDB |
| 11 | Impacto social del nuevo modelo | api, Redis |
| 12 | Predicción votada por los nodos | ui, api, nodos |
| 13 | La misma predicción sale de Redis | ui, api, Redis |
| 14 | Ranking leído de MongoDB | api, MongoDB |
| 15 | El mismo ranking sale de Redis | api, Redis |
| 16 | Ficha de un colegio | api |
| 17 | Los eventos quedan en los logs del sistema | api, MongoDB |

La evidencia queda en `evidencias/e2e/<id del entrenamiento>/`:

| Archivo | Contenido |
|---|---|
| `informe.md` | Tabla de pasos con tiempo, X-Request-ID y detalle, más las líneas de log de cada componente relacionadas con la prueba |
| `ui.log`, `api.log`, `nodo1.log` ... `nodo4.log` | Logs completos de cada contenedor durante la prueba |
| `mongo_entrenamiento.txt` | Documento del entrenamiento en MongoDB |
| `redis_claves.txt` | Claves en Redis al terminar |
