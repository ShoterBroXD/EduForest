# Prueba de punta a punta de EduForest

Fecha: 2026-11-29 14:27:07. Entrenamiento: `riesgo-sharding-20261129-192707`.

Resultado: 18 de 18 pasos pasan en 11.2 s.

| # | Paso | Componentes | Resultado | ms | X-Request-ID | Detalle |
|---|---|---|---|---|---|---|
| 1 | La UI sirve la SPA | ui | PASA | 22.1 |  | HTTP 200, index.html con #root, CSP: "default-src 'self'; script-src 'self'; style-src 'self' 'uns..." |
| 2 | La UI reenvía /api a la API | ui → api | PASA | 5.8 | 01e5cf9eba61 | HTTP 200: {"entrenando":false,"estado":"ok","mongo":"ok","muestras":1021419,"nodos_registr... |
| 3 | Rechaza peticiones sin token | api | PASA | 3.7 | ea9a29a56080 | HTTP 401 sin cabecera Authorization |
| 4 | CORS solo acepta la UI | api | PASA | 1.1 | 841392927a0f | origen ajeno: "", origen de la UI: "http://localhost:3000" |
| 5 | Login con JWT | api | PASA | 16.0 | fb05f33bd75e | HTTP 200, rol admin, token de 189 caracteres |
| 6 | Nodos del clúster responden PING | api → nodos | PASA | 1.0 | ad0fd4307557 | 4 de 4 activos: nodo1:9100 1.0 ms, nodo2:9100 1.3 ms, nodo3:9100 1.1 ms, nodo4:9100 1.5 ms |
| 7 | WebSocket conectado | ui → api | PASA | 4.9 |  | conectado a ws://localhost:3000/ws |
| 8 | Entrenamiento iniciado | api | PASA | 1.6 | 45f8eb9a983f | HTTP 202, id riesgo-sharding-20261129-192707, 400 árboles en modo sharding |
| 9 | Progreso en vivo por WebSocket | nodos → api → ui | PASA | 6576.3 |  | 448 eventos de progreso de 4 nodos, eventos carga=4 entrenamiento_fin=1 entrenamiento_inicio=1 nodo_caido=1 nodo_listo=6 progreso=448 reasignacion=1, fin: completado |
| 10 | Entrenamiento guardado con métricas | api → mongo | PASA | 2.0 | 4ff9d10c5eb9 | estado completado, F1 macro 0.498, exactitud balanceada 0.609, 400 árboles de 4 nodos, 100 reasignados, 2.5 s |
| 11 | Tolerancia a la caída de nodo3 | api → nodos | PASA | 0.0 |  | 1 eventos nodo_caido, 100 árboles reasignados |
| 12 | Impacto social del nuevo modelo | api → redis | PASA | 1.1 | 9afef29dca69 | modelo riesgo-sharding-20261129-192707, caché MEM, visitando el 10% de colegios se llega al 67.1% de 72562 alumnos en riesgo alto (por tamaño 32.8%) |
| 13 | Predicción votada por los nodos | ui → api → nodos | PASA | 3.2 | 20083c890dae | Riesgo bajo, fuente cluster, votos [396 4 0], 1.81 ms dentro de la API |
| 14 | Misma predicción desde Redis | ui → api → redis | PASA | 1.7 | 94d68f087e34 | Riesgo bajo, fuente cache, votos [396 4 0], 0.20 ms dentro de la API |
| 15 | Ranking leído de MongoDB | api → mongo | PASA | 1.7 | 84170726298d | X-Cache MISS, 7 colegios, primero 60993 RAMON CASTILLA Y MARQUEZADO |
| 16 | Ranking servido por Redis | api → redis | PASA | 0.5 | 2db650b383eb | X-Cache HIT, 7 colegios, primero 60993 RAMON CASTILLA Y MARQUEZADO |
| 17 | Ficha del primer colegio | api | PASA | 1.8 | 6a4e8a5f9e7d | HTTP 200, código modular 1147537, caché MISS |
| 18 | Eventos en los logs del sistema | api → mongo | PASA | 1.6 | a50f1523432a | 4 eventos mencionan riesgo-sharding-20261129-192707 |

## Evidencia por componente

### ui

3 líneas relacionadas con la prueba. Log completo en `ui.log`.

```
2026/11/29 19:27:07 [web] GET /api/salud 3.8ms id=01e5cf9eba61
2026/11/29 19:27:15 [web] POST /api/predicciones 2.3ms id=20083c890dae
2026/11/29 19:27:15 [web] POST /api/predicciones 0.7ms id=94d68f087e34
```

### api

16 líneas relacionadas con la prueba. Log completo en `api.log`.

```
2026/11/29 19:27:07 [entrenamiento] riesgo-sharding-20261129-192707 iniciado por admin (400 árboles, modo sharding, petición id=45f8eb9a983f)
2026/11/29 19:27:08 [cluster] riesgo-sharding-20261129-192707 | nodo3:9100: leyendo respuesta de nodo3:9100: EOF
2026/11/29 19:27:09 [cluster] riesgo-sharding-20261129-192707 | 100 árboles reasignados a 3 nodos
2026/11/29 19:27:14 [entrenamiento] riesgo-sharding-20261129-192707 completado en 2.5 s: F1 macro 0.498, exactitud balanceada 0.609, 48013 colegios
2026/11/29 19:27:14 [api] GET /api/entrenamientos/riesgo-sharding-20261129-192707 200 0.7ms id=4ff9d10c5eb9
2026/11/29 19:27:15 [api] GET /api/impacto 200 0.1ms id=9afef29dca69
2026/11/29 19:27:15 [api] POST /api/predicciones 200 1.9ms id=20083c890dae
2026/11/29 19:27:15 [api] POST /api/predicciones 200 0.3ms id=94d68f087e34
2026/11/29 19:27:15 [api] GET /api/colegios 200 1.2ms id=84170726298d
2026/11/29 19:27:15 [api] GET /api/colegios 200 0.2ms id=2db650b383eb
2026/11/29 19:27:15 [api] GET /api/colegios/1147537 200 1.0ms id=6a4e8a5f9e7d
2026/11/29 19:27:15 [api] GET /api/logs 200 1.3ms id=a50f1523432a
```

### nodo1

6 líneas relacionadas con la prueba. Log completo en `nodo1.log`.

```
2026/11/29 19:27:08 [nodo1] fragmento riesgo-sharding-20261129-192707-s0 cargado: 193302 filas
2026/11/29 19:27:08 [nodo1] entrenando 100 árboles del modelo riesgo-sharding-20261129-192707 sobre 193302 filas
2026/11/29 19:27:09 [nodo1] 100 árboles del modelo riesgo-sharding-20261129-192707 listos en 1641 ms
2026/11/29 19:27:09 [nodo1] entrenando 34 árboles del modelo riesgo-sharding-20261129-192707 sobre 193302 filas
2026/11/29 19:27:10 [nodo1] 34 árboles del modelo riesgo-sharding-20261129-192707 listos en 426 ms
2026/11/29 19:27:15 [nodo1] PREDICT id=20083c890dae modelo riesgo-sharding-20261129-192707: 1 fila(s), 134 árboles votaron
```

### nodo2

6 líneas relacionadas con la prueba. Log completo en `nodo2.log`.

```
2026/11/29 19:27:08 [nodo2] fragmento riesgo-sharding-20261129-192707-s1 cargado: 193302 filas
2026/11/29 19:27:08 [nodo2] entrenando 100 árboles del modelo riesgo-sharding-20261129-192707 sobre 193302 filas
2026/11/29 19:27:09 [nodo2] 100 árboles del modelo riesgo-sharding-20261129-192707 listos en 1621 ms
2026/11/29 19:27:09 [nodo2] entrenando 33 árboles del modelo riesgo-sharding-20261129-192707 sobre 193302 filas
2026/11/29 19:27:10 [nodo2] 33 árboles del modelo riesgo-sharding-20261129-192707 listos en 420 ms
2026/11/29 19:27:15 [nodo2] PREDICT id=20083c890dae modelo riesgo-sharding-20261129-192707: 1 fila(s), 133 árboles votaron
```

### nodo3

2 líneas relacionadas con la prueba. Log completo en `nodo3.log`.

```
2026/11/29 19:27:08 [nodo3] fragmento riesgo-sharding-20261129-192707-s2 cargado: 193301 filas
2026/11/29 19:27:08 [nodo3] entrenando 100 árboles del modelo riesgo-sharding-20261129-192707 sobre 193301 filas
```

### nodo4

6 líneas relacionadas con la prueba. Log completo en `nodo4.log`.

```
2026/11/29 19:27:08 [nodo4] fragmento riesgo-sharding-20261129-192707-s3 cargado: 193301 filas
2026/11/29 19:27:08 [nodo4] entrenando 100 árboles del modelo riesgo-sharding-20261129-192707 sobre 193301 filas
2026/11/29 19:27:09 [nodo4] 100 árboles del modelo riesgo-sharding-20261129-192707 listos en 1620 ms
2026/11/29 19:27:09 [nodo4] entrenando 33 árboles del modelo riesgo-sharding-20261129-192707 sobre 193301 filas
2026/11/29 19:27:10 [nodo4] 33 árboles del modelo riesgo-sharding-20261129-192707 listos en 439 ms
2026/11/29 19:27:15 [nodo4] PREDICT id=20083c890dae modelo riesgo-sharding-20261129-192707: 1 fila(s), 133 árboles votaron
```

### mongo

Documento del entrenamiento en `mongo_entrenamiento.txt`.

```
{
  _id: 'riesgo-sharding-20261129-192707',
  objetivo: 'riesgo',
  modo: 'sharding',
  estado: 'completado',
  usuario: 'admin',
  arboles: 400,
  profundidad: 14,
  balance: 0.5,
  nodos: [
    'nodo1:9100',
    'nodo2:9100',
    'nodo4:9100'
  ],
  filas_entrenamiento: 773206,
  filas_prueba: 248213,
  carga_ms: 147.258,
  entrenamiento_ms: 2372.46,
  total_ms: 2519.796,
  arboles_reasignados: 100,
  metricas: {
    clases: [
      'Riesgo bajo',
      'Riesgo medio',
      'Riesgo alto'
    ],
    exactitud: 0.8353349743969897,
    exactitud_balanceada: 0.6093326541605946,
    f1_macro: 0.498341002831124,
    precision: [
      0.9593927066686038,
      0.2398986343798395,
      0.18180452257531365
    ],
    recall: [
      0.861711984062428,
      0.5383461022036174,
      0.42793987621573826
    ],
    f1: [
      0.9079326377733525,
      0.33189686655467093,
      0.25519350416534853
    ]
  },
  reportes: [
    {
      nodo: 'nodo1:9100',
      filas: 193302,
      arboles: 134,
      bytesenviados: Long('4127961'),
      bytesrecibidos: Long('8382728'),
      cargams: 36.584,
      entrenamientoms: 2359.758,
      computoms: 2067.735,
      workers: 4,
      fallo: ''
    },
    {
      nodo: 'nodo2:9100',
      filas: 193302,
      arboles: 133,
      bytesenviados: Long('4127958'),
      bytesrecibidos: Long('8265464'),
      cargams: 45.236,
      entrenamientoms: 2318.395,
      computoms: 2040.907,
      workers: 4,
      fallo: ''
    },
    {
      nodo: 'no...
```

### redis

21 claves, por prefijo: map[api:1 cluster:1 colegio:3 impacto:1 pred:3 ranking:12]. Lista en `redis_claves.txt`.
