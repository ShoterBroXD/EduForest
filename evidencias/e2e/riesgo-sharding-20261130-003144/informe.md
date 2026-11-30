# Prueba de punta a punta de EduForest

Fecha: 2026-11-29 19:31:44. Entrenamiento: `riesgo-sharding-20261130-003144`.

Resultado: 17 de 18 pasos pasan en 22.2 s.

| # | Paso | Componentes | Resultado | ms | X-Request-ID | Detalle |
|---|---|---|---|---|---|---|
| 1 | La UI sirve la SPA | ui | PASA | 34.5 |  | HTTP 200, index.html con #root, CSP: "default-src 'self'; script-src 'self'; style-src 'self' 'uns..." |
| 2 | La UI reenvía /api a la API | ui → api | PASA | 2.7 | 67d849dd57db | HTTP 200: {"entrenando":false,"estado":"ok","mongo":"ok","muestras":1021419,"nodos_registr... |
| 3 | Rechaza peticiones sin token | api | PASA | 7.0 | 38357de41627 | HTTP 401 sin cabecera Authorization |
| 4 | CORS solo acepta la UI | api | PASA | 2.1 | 0deb16d9196f | origen ajeno: "", origen de la UI: "http://localhost:3000" |
| 5 | Login con JWT | api | PASA | 18.5 | 655f86b9e211 | HTTP 200, rol admin, token de 189 caracteres |
| 6 | Nodos del clúster responden PING | api → nodos | PASA | 2.1 | 1ac7ddd74ece | 4 de 4 activos: nodo1:9100 1.8 ms, nodo2:9100 2.3 ms, nodo3:9100 1.9 ms, nodo4:9100 2.0 ms |
| 7 | WebSocket conectado | ui → api | PASA | 6.9 |  | conectado a ws://localhost:3000/ws |
| 8 | Entrenamiento iniciado | api | PASA | 4.4 | 503bc0564c66 | HTTP 202, id riesgo-sharding-20261130-003144, 400 árboles en modo sharding |
| 9 | Progreso en vivo por WebSocket | nodos → api → ui | PASA | 14578.7 |  | 400 eventos de progreso de 3 nodos, eventos carga=3 entrenamiento_fin=1 entrenamiento_inicio=1 nodo_listo=3 progreso=400, fin: completado |
| 10 | Entrenamiento guardado con métricas | api → mongo | PASA | 1.6 | 34d6dca04950 | estado completado, F1 macro 0.499, exactitud balanceada 0.611, 400 árboles de 3 nodos, 0 reasignados, 7.6 s |
| 11 | Tolerancia a la caída de nodo3 | api → nodos | FALLA | 0.0 |  | 0 eventos nodo_caido, 0 árboles reasignados |
| 12 | Impacto social del nuevo modelo | api → redis | PASA | 2.4 | aedd2e8728dd | modelo riesgo-sharding-20261130-003144, caché MEM, visitando el 10% de colegios se llega al 67.2% de 72562 alumnos en riesgo alto (por tamaño 32.7%) |
| 13 | Predicción votada por los nodos | ui → api → nodos | PASA | 13.0 | a512ccd26552 | Riesgo bajo, fuente cluster, votos [375 23 2], 8.65 ms dentro de la API |
| 14 | Misma predicción desde Redis | ui → api → redis | PASA | 3.0 | f0966b7d729f | Riesgo bajo, fuente cache, votos [375 23 2], 0.39 ms dentro de la API |
| 15 | Ranking leído de MongoDB | api → mongo | PASA | 8.2 | e5265ef57ef2 | X-Cache MISS, 7 colegios, primero 60993 RAMON CASTILLA Y MARQUEZADO |
| 16 | Ranking servido por Redis | api → redis | PASA | 4.4 | a873e2fb5adc | X-Cache HIT, 7 colegios, primero 60993 RAMON CASTILLA Y MARQUEZADO |
| 17 | Ficha del primer colegio | api | PASA | 7.5 | 4a49498ac509 | HTTP 200, código modular 1147537, caché MISS |
| 18 | Eventos en los logs del sistema | api → mongo | PASA | 7.4 | 816439c9b17a | 2 eventos mencionan riesgo-sharding-20261130-003144 |

## Evidencia por componente

### ui

3 líneas relacionadas con la prueba. Log completo en `ui.log`.

```
2026/11/30 00:31:44 [web] GET /api/salud 1.5ms id=67d849dd57db
2026/11/30 00:31:59 [web] POST /api/predicciones 10.9ms id=a512ccd26552
2026/11/30 00:31:59 [web] POST /api/predicciones 1.2ms id=f0966b7d729f
```

### api

14 líneas relacionadas con la prueba. Log completo en `api.log`.

```
2026/11/30 00:31:44 [api] GET /api/cluster 200 0.6ms id=1ac7ddd74ece
2026/11/30 00:31:44 [api] POST /api/entrenamientos 202 3.1ms id=503bc0564c66
2026/11/30 00:31:44 [entrenamiento] riesgo-sharding-20261130-003144 iniciado por admin (400 árboles, modo sharding, petición id=503bc0564c66)
2026/11/30 00:31:58 [entrenamiento] riesgo-sharding-20261130-003144 completado en 7.6 s: F1 macro 0.499, exactitud balanceada 0.611, 48013 colegios
2026/11/30 00:31:58 [api] GET /api/entrenamientos/riesgo-sharding-20261130-003144 200 0.8ms id=34d6dca04950
2026/11/30 00:31:59 [api] GET /api/impacto 200 0.2ms id=aedd2e8728dd
2026/11/30 00:31:59 [api] POST /api/predicciones 200 9.0ms id=a512ccd26552
2026/11/30 00:31:59 [api] POST /api/predicciones 200 0.5ms id=f0966b7d729f
2026/11/30 00:31:59 [api] GET /api/colegios 200 5.5ms id=e5265ef57ef2
2026/11/30 00:31:59 [api] GET /api/colegios 200 1.3ms id=a873e2fb5adc
2026/11/30 00:31:59 [api] GET /api/colegios/1147537 200 4.4ms id=4a49498ac509
2026/11/30 00:31:59 [api] GET /api/logs 200 4.0ms id=816439c9b17a
```

### nodo1

4 líneas relacionadas con la prueba. Log completo en `nodo1.log`.

```
2026/11/30 00:31:46 [nodo1] fragmento riesgo-sharding-20261130-003144-s0 cargado: 257736 filas
2026/11/30 00:31:46 [nodo1] entrenando 134 árboles del modelo riesgo-sharding-20261130-003144 sobre 257736 filas
2026/11/30 00:31:51 [nodo1] 134 árboles del modelo riesgo-sharding-20261130-003144 listos en 4818 ms
2026/11/30 00:31:59 [nodo1] PREDICT id=a512ccd26552 modelo riesgo-sharding-20261130-003144: 1 fila(s), 134 árboles votaron
```

### nodo2

4 líneas relacionadas con la prueba. Log completo en `nodo2.log`.

```
2026/11/30 00:31:46 [nodo2] fragmento riesgo-sharding-20261130-003144-s1 cargado: 257735 filas
2026/11/30 00:31:46 [nodo2] entrenando 133 árboles del modelo riesgo-sharding-20261130-003144 sobre 257735 filas
2026/11/30 00:31:51 [nodo2] 133 árboles del modelo riesgo-sharding-20261130-003144 listos en 4880 ms
2026/11/30 00:31:59 [nodo2] PREDICT id=a512ccd26552 modelo riesgo-sharding-20261130-003144: 1 fila(s), 133 árboles votaron
```

### nodo3

0 líneas relacionadas con la prueba. Log completo en `nodo3.log`.

```

```

### nodo4

4 líneas relacionadas con la prueba. Log completo en `nodo4.log`.

```
2026/11/30 00:31:46 [nodo4] fragmento riesgo-sharding-20261130-003144-s2 cargado: 257735 filas
2026/11/30 00:31:46 [nodo4] entrenando 133 árboles del modelo riesgo-sharding-20261130-003144 sobre 257735 filas
2026/11/30 00:31:51 [nodo4] 133 árboles del modelo riesgo-sharding-20261130-003144 listos en 4794 ms
2026/11/30 00:31:59 [nodo4] PREDICT id=a512ccd26552 modelo riesgo-sharding-20261130-003144: 1 fila(s), 133 árboles votaron
```

### mongo

Documento del entrenamiento en `mongo_entrenamiento.txt`.

```
{
  _id: 'riesgo-sharding-20261130-003144',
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
  carga_ms: 2157.195,
  entrenamiento_ms: 5419.332,
  total_ms: 7576.547,
  arboles_reasignados: 0,
  metricas: {
    clases: [
      'Riesgo bajo',
      'Riesgo medio',
      'Riesgo alto'
    ],
    exactitud: 0.8351778512809562,
    exactitud_balanceada: 0.6114979554138962,
    f1_macro: 0.4986670232711714,
    precision: [
      0.9596396693253734,
      0.2414074705297543,
      0.18022363516772638
    ],
    recall: [
      0.8614161994284397,
      0.5370033962562198,
      0.4360742705570292
    ],
    f1: [
      0.9078789629191566,
      0.3330802204531537,
      0.25504188644120385
    ]
  },
  reportes: [
    {
      nodo: 'nodo1:9100',
      filas: 257736,
      arboles: 134,
      bytesenviados: Long('5502235'),
      bytesrecibidos: Long('9929568'),
      cargams: 44.234,
      entrenamientoms: 5385.491,
      computoms: 4817.669,
      workers: 4,
      fallo: ''
    },
    {
      nodo: 'nodo2:9100',
      filas: 257735,
      arboles: 133,
      bytesenviados: Long('5502233'),
      bytesrecibidos: Long('9876086'),
      cargams: 55.81,
      entrenamientoms: 5418.981,
      computoms: 4879.799,
      workers: 4,
      fallo: ''
    },
    {
      nodo: 'nod...
```

### redis

18 claves, por prefijo: map[api:1 cluster:1 colegio:2 impacto:1 pred:3 ranking:10]. Lista en `redis_claves.txt`.
