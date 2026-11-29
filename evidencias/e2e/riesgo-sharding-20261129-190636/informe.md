# Prueba de punta a punta de EduForest

Fecha: 2026-11-29 14:06:36. Entrenamiento: `riesgo-sharding-20261129-190636`.

Resultado: 17 de 17 pasos pasan en 6.6 s.

| # | Paso | Componentes | Resultado | ms | X-Request-ID | Detalle |
|---|---|---|---|---|---|---|
| 1 | La UI sirve la SPA | ui | PASA | 54.9 |  | HTTP 200, index.html con #root, CSP: "default-src 'self'; script-src 'self'; style-src 'self' 'uns..." |
| 2 | La UI reenvía /api a la API | ui → api | PASA | 18.8 | 865c2859df76 | HTTP 200: {"entrenando":false,"estado":"ok","mongo":"ok","muestras":1021419,"nodos_registr... |
| 3 | Rechaza peticiones sin token | api | PASA | 3.6 | 381a803c8a5a | HTTP 401 sin cabecera Authorization |
| 4 | CORS solo acepta la UI | api | PASA | 0.5 | 9ff7c3a99f17 | origen ajeno: "", origen de la UI: "http://localhost:3000" |
| 5 | Login con JWT | api | PASA | 19.0 | 8aa39988ff04 | HTTP 200, rol admin, token de 189 caracteres |
| 6 | Nodos del clúster responden PING | api → nodos | PASA | 2.0 | 846126cdfb7f | 4 de 4 activos: nodo1:9100 1.0 ms, nodo2:9100 1.3 ms, nodo3:9100 1.2 ms, nodo4:9100 2.3 ms |
| 7 | WebSocket conectado | ui → api | PASA | 8.2 |  | conectado a ws://localhost:3000/ws |
| 8 | Entrenamiento iniciado | api | PASA | 8.3 | c08d495f56ee | HTTP 202, id riesgo-sharding-20261129-190636, 40 árboles en modo sharding |
| 9 | Progreso en vivo por WebSocket | nodos → api → ui | PASA | 2731.8 |  | 40 eventos de progreso de 4 nodos, eventos carga=4 entrenamiento_fin=1 entrenamiento_inicio=1 nodo_listo=4 progreso=40, fin: completado |
| 10 | Entrenamiento guardado con métricas | api → mongo | PASA | 2.1 | 56c9383ae1ca | estado completado, F1 macro 0.500, exactitud balanceada 0.605, 40 árboles de 4 nodos, 0 reasignados, 0.3 s |
| 11 | Impacto social del nuevo modelo | api → redis | PASA | 0.6 | 9ba977347af5 | modelo riesgo-sharding-20261129-190636, caché MEM, visitando el 10% de colegios se llega al 66.9% de 72562 alumnos en riesgo alto (por tamaño 32.7%) |
| 12 | Predicción votada por los nodos | ui → api → nodos | PASA | 4.5 | 7eccef0901c5 | Riesgo bajo, fuente cluster, votos [38 2 0], 2.37 ms dentro de la API |
| 13 | Misma predicción desde Redis | ui → api → redis | PASA | 1.1 | 144afd0294e7 | Riesgo bajo, fuente cache, votos [38 2 0], 0.18 ms dentro de la API |
| 14 | Ranking leído de MongoDB | api → mongo | PASA | 2.3 | da602767b7ec | X-Cache MISS, 7 colegios, primero 60993 RAMON CASTILLA Y MARQUEZADO |
| 15 | Ranking servido por Redis | api → redis | PASA | 0.5 | 62f6ebed7387 | X-Cache HIT, 7 colegios, primero 60993 RAMON CASTILLA Y MARQUEZADO |
| 16 | Ficha del primer colegio | api | PASA | 2.8 | a282a5b20282 | HTTP 200, código modular 1147537, caché MISS |
| 17 | Eventos en los logs del sistema | api → mongo | PASA | 5.0 | 42dee6455c65 | 2 eventos mencionan riesgo-sharding-20261129-190636 |

## Evidencia por componente

### ui

3 líneas relacionadas con la prueba. Log completo en `ui.log`.

```
2026/11/29 19:06:36 [web] GET /api/salud 17.6ms id=865c2859df76
2026/11/29 19:06:39 [web] POST /api/predicciones 3.1ms id=7eccef0901c5
2026/11/29 19:06:39 [web] POST /api/predicciones 0.6ms id=144afd0294e7
```

### api

14 líneas relacionadas con la prueba. Log completo en `api.log`.

```
2026/11/29 19:06:36 [api] GET /api/cluster 200 0.8ms id=846126cdfb7f
2026/11/29 19:06:36 [entrenamiento] riesgo-sharding-20261129-190636 iniciado por admin (40 árboles, modo sharding, petición id=c08d495f56ee)
2026/11/29 19:06:36 [api] POST /api/entrenamientos 202 7.5ms id=c08d495f56ee
2026/11/29 19:06:39 [entrenamiento] riesgo-sharding-20261129-190636 completado en 0.3 s: F1 macro 0.500, exactitud balanceada 0.605, 48013 colegios
2026/11/29 19:06:39 [api] GET /api/entrenamientos/riesgo-sharding-20261129-190636 200 0.7ms id=56c9383ae1ca
2026/11/29 19:06:39 [api] GET /api/impacto 200 0.1ms id=9ba977347af5
2026/11/29 19:06:39 [api] POST /api/predicciones 200 2.6ms id=7eccef0901c5
2026/11/29 19:06:39 [api] POST /api/predicciones 200 0.2ms id=144afd0294e7
2026/11/29 19:06:39 [api] GET /api/colegios 200 1.3ms id=da602767b7ec
2026/11/29 19:06:39 [api] GET /api/colegios 200 0.2ms id=62f6ebed7387
2026/11/29 19:06:39 [api] GET /api/colegios/1147537 200 2.4ms id=a282a5b20282
2026/11/29 19:06:39 [api] GET /api/logs 200 4.0ms id=42dee6455c65
```

### nodo1

4 líneas relacionadas con la prueba. Log completo en `nodo1.log`.

```
2026/11/29 19:06:37 [nodo1] fragmento riesgo-sharding-20261129-190636-s0 cargado: 193302 filas
2026/11/29 19:06:37 [nodo1] entrenando 10 árboles del modelo riesgo-sharding-20261129-190636 sobre 193302 filas
2026/11/29 19:06:37 [nodo1] 10 árboles del modelo riesgo-sharding-20261129-190636 listos en 134 ms
2026/11/29 19:06:39 [nodo1] PREDICT id=7eccef0901c5 modelo riesgo-sharding-20261129-190636: 1 fila(s), 10 árboles votaron
```

### nodo2

4 líneas relacionadas con la prueba. Log completo en `nodo2.log`.

```
2026/11/29 19:06:37 [nodo2] fragmento riesgo-sharding-20261129-190636-s1 cargado: 193302 filas
2026/11/29 19:06:37 [nodo2] entrenando 10 árboles del modelo riesgo-sharding-20261129-190636 sobre 193302 filas
2026/11/29 19:06:37 [nodo2] 10 árboles del modelo riesgo-sharding-20261129-190636 listos en 131 ms
2026/11/29 19:06:39 [nodo2] PREDICT id=7eccef0901c5 modelo riesgo-sharding-20261129-190636: 1 fila(s), 10 árboles votaron
```

### nodo3

4 líneas relacionadas con la prueba. Log completo en `nodo3.log`.

```
2026/11/29 19:06:37 [nodo3] fragmento riesgo-sharding-20261129-190636-s2 cargado: 193301 filas
2026/11/29 19:06:37 [nodo3] entrenando 10 árboles del modelo riesgo-sharding-20261129-190636 sobre 193301 filas
2026/11/29 19:06:37 [nodo3] 10 árboles del modelo riesgo-sharding-20261129-190636 listos en 133 ms
2026/11/29 19:06:39 [nodo3] PREDICT id=7eccef0901c5 modelo riesgo-sharding-20261129-190636: 1 fila(s), 10 árboles votaron
```

### nodo4

4 líneas relacionadas con la prueba. Log completo en `nodo4.log`.

```
2026/11/29 19:06:37 [nodo4] fragmento riesgo-sharding-20261129-190636-s3 cargado: 193301 filas
2026/11/29 19:06:37 [nodo4] entrenando 10 árboles del modelo riesgo-sharding-20261129-190636 sobre 193301 filas
2026/11/29 19:06:37 [nodo4] 10 árboles del modelo riesgo-sharding-20261129-190636 listos en 143 ms
2026/11/29 19:06:39 [nodo4] PREDICT id=7eccef0901c5 modelo riesgo-sharding-20261129-190636: 1 fila(s), 10 árboles votaron
```

### mongo

Documento del entrenamiento en `mongo_entrenamiento.txt`.

```
{
  _id: 'riesgo-sharding-20261129-190636',
  objetivo: 'riesgo',
  modo: 'sharding',
  estado: 'completado',
  usuario: 'admin',
  arboles: 40,
  profundidad: 14,
  balance: 0.5,
  nodos: [
    'nodo1:9100',
    'nodo2:9100',
    'nodo3:9100',
    'nodo4:9100'
  ],
  filas_entrenamiento: 773206,
  filas_prueba: 248213,
  carga_ms: 112.05,
  entrenamiento_ms: 165.295,
  total_ms: 277.351,
  arboles_reasignados: 0,
  metricas: {
    clases: [
      'Riesgo bajo',
      'Riesgo medio',
      'Riesgo alto'
    ],
    exactitud: 0.8399560055275106,
    exactitud_balanceada: 0.605020662597643,
    f1_macro: 0.5004298056955913,
    precision: [
      0.9587461839859619,
      0.24491587417702998,
      0.18402238110040411
    ],
    recall: [
      0.8674493360069945,
      0.5288681778690467,
      0.4187444739168877
    ],
    f1: [
      0.9108156619517609,
      0.33479163020924474,
      0.255682124925768
    ]
  },
  reportes: [
    {
      nodo: 'nodo1:9100',
      filas: 193302,
      arboles: 10,
      bytesenviados: Long('4127171'),
      bytesrecibidos: Long('615135'),
      cargams: 38.529,
      entrenamientoms: 160.296,
      computoms: 134.322,
      workers: 4,
      fallo: ''
    },
    {
      nodo: 'nodo2:9100',
      filas: 193302,
      arboles: 10,
      bytesenviados: Long('4127171'),
      bytesrecibidos: Long('619831'),
      cargams: 38.121,
      entrenamientoms: 154.192,
      computoms: 130.688,
      workers: 4,
      fallo: ''
    },
    {
      nodo:...
```

### redis

9 claves, por prefijo: map[api:1 cluster:1 colegio:1 impacto:1 pred:1 ranking:4]. Lista en `redis_claves.txt`.
