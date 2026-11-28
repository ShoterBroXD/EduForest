import { useEffect, useState } from 'react'
import { api, fecha, fmt, hora } from '../api.js'
import { useLive } from '../live.jsx'
import { Arbol, ETIQUETAS, Error, OBJETIVOS } from '../components/ui.jsx'

const ESTADOS = { en_curso: 'En curso', completado: 'Completado', fallido: 'Fallido' }

// Tres pasos, con su número en el margen: configurar, ver crecer y revisar.
export default function Entrenamiento({ admin }) {
  const live = useLive()
  const [historial, setHistorial] = useState([])
  const [sel, setSel] = useState(null)
  const [detalle, setDetalle] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    api('/api/entrenamientos?limite=15')
      .then((es) => {
        setHistorial(es)
        setSel((s) => s || es.find((e) => e.estado === 'completado')?.id || null)
      })
      .catch((e) => setError(e.message))
  }, [live.version])

  // Al terminar un entrenamiento se muestra su resultado.
  useEffect(() => {
    if (live.entrenamiento?.estado === 'completado') setSel(live.entrenamiento.id)
  }, [live.entrenamiento?.estado, live.entrenamiento?.id])

  useEffect(() => {
    if (!sel) return
    api(`/api/entrenamientos/${sel}`).then(setDetalle).catch((e) => setError(e.message))
  }, [sel, live.version])

  // nodo1, nodo2... según el orden de NODES en la API.
  const nombre = (addr) => {
    const i = live.nodos.findIndex((n) => n.direccion === addr)
    return i >= 0 ? `nodo${i + 1}` : addr
  }

  return (
    <main className="pagina">
      <div>
        <h1 className="titulo">Entrenamiento</h1>
        <p className="subtitulo">Cada entrenamiento reemplaza el ranking y el impacto de su objetivo.</p>
      </div>
      <Error error={error} />

      <section className="seccion con-margen">
        <span className="en-margen paso" aria-hidden="true">1</span>
        <h2>Configura el bosque</h2>
        {admin ? <Formulario /> : <p className="tenue">Solo un administrador puede entrenar. Puedes revisar los resultados más abajo.</p>}
      </section>

      <section className="seccion con-margen" aria-live="polite">
        <span className="en-margen paso" aria-hidden="true">2</span>
        <div className="encabezado-h2">
          <h2>Míralo crecer</h2>
          {live.entrenamiento && (
            <span className="chico">
              <span className={`estado estado-${live.entrenamiento.estado}`}>{ESTADOS[live.entrenamiento.estado] || live.entrenamiento.estado}</span>{' '}
              <span className="tenue">{live.entrenamiento.id}</span>
            </span>
          )}
        </div>
        <div className="columnas">
          <div className="ancha">
            <Vivero e={live.entrenamiento} ultimo={detalle} nombre={nombre} />
          </div>
          <ol className="eventos angosta blanco" aria-label="Eventos recientes">
            {live.eventos.length === 0 && <li><span /><span className="tenue">Los avisos de los nodos llegan aquí por WebSocket.</span></li>}
            {live.eventos.slice(0, 7).map((ev, i) => (
              <li key={i} className={`nivel-${ev.nivel}`}>
                <span className="tenue">{hora(ev.t)}</span>
                <span>{ev.mensaje}</span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="seccion con-margen">
        <span className="en-margen paso" aria-hidden="true">3</span>
        <div className="encabezado-h2">
          <h2>Revisa con 2024</h2>
          {detalle?.filas_prueba > 0 && (
            <span className="chico tenue">
              {fmt(detalle.filas_entrenamiento)} filas para entrenar, {fmt(detalle.filas_prueba)} para evaluar
            </span>
          )}
        </div>
        {detalle ? <Resultado e={detalle} nombre={nombre} /> : <p className="tenue">Todavía no hay entrenamientos terminados.</p>}

        <h3 style={{ fontSize: 18, marginTop: 20 }}>Historial</h3>
        <div className="scroll blanco">
          <table className="tabla" style={{ minWidth: 640 }}>
            <thead>
              <tr>
                <th scope="col">Entrenamiento</th>
                <th scope="col">Estado</th>
                <th scope="col">Usuario</th>
                <th scope="col" className="num">Árboles</th>
                <th scope="col" className="num">Nodos</th>
                <th scope="col" className="num">Tiempo</th>
                <th scope="col" className="num">F1 macro</th>
              </tr>
            </thead>
            <tbody>
              {historial.map((e) => (
                <tr key={e.id} className={e.id === sel ? 'elegida' : ''}>
                  <th scope="row">
                    <button className="enlace" onClick={() => setSel(e.id)} aria-pressed={e.id === sel}>
                      {e.id}
                    </button>
                  </th>
                  <td>{ESTADOS[e.estado] || e.estado}</td>
                  <td>{e.usuario}</td>
                  <td className="num">{e.arboles}</td>
                  <td className="num">{e.nodos?.length || '–'}</td>
                  <td className="num">{e.total_ms ? `${(e.total_ms / 1000).toFixed(1)} s` : '–'}</td>
                  <td className="num">{e.metricas ? e.metricas.f1_macro.toFixed(3) : '–'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  )
}

function Formulario() {
  const [p, setP] = useState({ objetivo: 'riesgo', modo: 'sharding', arboles: 60, profundidad: 14, balance: 0.5 })
  const [error, setError] = useState('')
  const [enviando, setEnviando] = useState(false)
  const set = (k, v) => setP((x) => ({ ...x, [k]: v }))

  const iniciar = async (e) => {
    e.preventDefault()
    setError('')
    setEnviando(true)
    try {
      await api('/api/entrenamientos', { method: 'POST', body: p })
    } catch (err) {
      setError(err.status === 409 ? 'Ya hay un entrenamiento en curso. Espera a que termine.' : err.message)
    } finally {
      setEnviando(false)
    }
  }

  return (
    <form onSubmit={iniciar} style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
      <div className="columnas blanco" style={{ gap: '24px 48px' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div className="objetivo" role="radiogroup" aria-label="Qué predecir" style={{ fontSize: 17 }}>
            {Object.entries(OBJETIVOS).map(([k, o]) => (
              <button type="button" key={k} role="radio" aria-checked={p.objetivo === k} onClick={() => set('objetivo', k)}>
                {o.nombre}
              </button>
            ))}
          </div>
          <fieldset style={{ margin: 0, padding: 0, border: 0, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <legend style={{ fontWeight: 700, marginBottom: 10 }}>Cómo repartir el trabajo entre los nodos</legend>
            <label className="opcion">
              <input type="radio" name="modo" checked={p.modo === 'sharding'} onChange={() => set('modo', 'sharding')} style={{ width: 20, height: 20, margin: '2px 0 0' }} />
              <span>
                <b>Sharding</b>
                <br />
                <span className="chico">Cada nodo entrena con su parte de las filas. Lo más rápido.</span>
              </span>
            </label>
            <label className="opcion">
              <input type="radio" name="modo" checked={p.modo === 'replicado'} onChange={() => set('modo', 'replicado')} style={{ width: 20, height: 20, margin: '2px 0 0' }} />
              <span>
                <b>Replicado</b>
                <br />
                <span className="chico">Todos ven todas las filas. Sale el mismo bosque que en un solo proceso.</span>
              </span>
            </label>
          </fieldset>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <label className="deslizador">
            <b>Árboles</b>
            <span className="mano">{p.arboles}</span>
            <input type="range" min={8} max={200} step={4} value={p.arboles} onChange={(e) => set('arboles', Number(e.target.value))} />
          </label>
          <label className="deslizador">
            <b>Profundidad máxima</b>
            <span className="mano">{p.profundidad}</span>
            <input type="range" min={4} max={24} value={p.profundidad} onChange={(e) => set('profundidad', Number(e.target.value))} />
          </label>
          <label className="deslizador">
            <span>
              <b>Corrección del desbalance</b>
              <br />
              <span className="chico tenue">0 no corrige, 1 iguala las clases. Con 0.5 salió el mejor resultado.</span>
            </span>
            <span className="mano">{p.balance.toFixed(1)}</span>
            <input type="range" min={0} max={1} step={0.1} value={p.balance} onChange={(e) => set('balance', Number(e.target.value))} />
          </label>
        </div>
      </div>
      <Error error={error} />
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'center' }}>
        <button className="boton" disabled={enviando}>
          {enviando ? 'Enviando…' : `Entrenar ${OBJETIVOS[p.objetivo].nombre.toLowerCase()}`}
        </button>
        <span className="chico tenue">El avance aparece en el paso 2.</span>
      </div>
    </form>
  )
}

// Una fila de arbolitos por nodo: se rellenan a medida que llegan los PROGRESS.
function Vivero({ e, ultimo, nombre }) {
  let filas = []
  let hechos = 0
  let total = 0
  let leyenda = ''
  if (e && e.estado === 'en_curso') {
    const nodos = Object.entries(e.nodos || {}).sort()
    const porNodo = nodos.length ? Math.ceil(e.total / nodos.length) : e.total
    filas = nodos.map(([addr, n]) => ({ addr, total: porNodo, hechos: n.hechos || 0, caido: n.estado === 'nodo_caido' }))
    hechos = e.hechos
    total = e.total
    leyenda = 'árboles listos'
  } else if (ultimo?.reportes?.length) {
    filas = ultimo.reportes.map((r) => ({ addr: r.nodo, total: r.arboles, hechos: r.arboles, caido: !!r.fallo }))
    hechos = ultimo.arboles
    total = ultimo.arboles
    leyenda = `árboles del bosque ${ultimo.id}`
  }
  if (!filas.length) return <p className="tenue">Cuando entrenes, aquí crece un arbolito por cada árbol que termine un nodo.</p>
  const cols = Math.max(...filas.map((f) => f.total), 1)
  return (
    <div className="vivero blanco">
      {filas.map((f) => (
        <div key={f.addr} className="fila-nodo">
          <b style={{ color: f.caido ? 'var(--rojo)' : undefined }}>{nombre(f.addr)}</b>
          <span className="plantones" style={{ gridTemplateColumns: `repeat(${Math.min(cols, 30)}, minmax(0, 1fr))` }}>
            {Array.from({ length: Math.min(f.total, 30) }, (_, j) =>
              j < f.hechos ? <Arbol key={j} /> : <Arbol key={j} relleno="transparent" borde="#B7C0CA" />,
            )}
          </span>
          <span style={{ textAlign: 'right', fontWeight: 700, color: f.caido ? 'var(--rojo)' : undefined }}>{f.caido ? 'cayó' : `${f.hechos}/${f.total}`}</span>
        </div>
      ))}
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 12, marginTop: 8 }}>
        <span style={{ fontWeight: 800, fontSize: 56, lineHeight: 1, color: 'var(--tinta)' }}>{hechos}</span>
        <span style={{ fontSize: 18 }}>
          de {total} {leyenda}
        </span>
      </div>
    </div>
  )
}

function Resultado({ e, nombre }) {
  if (e.estado !== 'completado' || !e.metricas) {
    return <p>{e.estado === 'fallido' ? `Falló: ${e.error}` : `${e.id} sigue en curso.`}</p>
  }
  const m = e.metricas
  const imp = (e.importancia || []).slice(0, 8)
  const maxImp = imp[0]?.valor || 1
  const filasPct = m.matriz_confusion.map((fila) => {
    const t = fila.reduce((a, b) => a + b, 0) || 1
    return fila.map((v) => (100 * v) / t)
  })
  const de10 = Math.round(m.recall[2] * 10)
  return (
    <>
      <p className="chico tenue">
        {e.arboles} árboles en modo {e.modo}, iniciado por {e.usuario} el {fecha(e.inicio)}
      </p>
      <dl className="cifras blanco">
        <div>
          <dt>{m.clases[2]} encontrado</dt>
          <dd style={{ color: 'var(--rojo)' }}>{(m.recall[2] * 100).toFixed(1)}%</dd>
        </div>
        <div>
          <dt>F1 macro</dt>
          <dd>{m.f1_macro.toFixed(3)}</dd>
        </div>
        <div>
          <dt>Exactitud balanceada</dt>
          <dd>{m.exactitud_balanceada.toFixed(3)}</dd>
        </div>
        <div>
          <dt>Tiempo total</dt>
          <dd>{(e.total_ms / 1000).toFixed(1)} s</dd>
        </div>
        <div>
          <dt>Árboles reasignados</dt>
          <dd>{e.arboles_reasignados}</dd>
        </div>
      </dl>
      <div className="columnas">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <h3 style={{ fontSize: 18 }}>De cada 100 grupos, cuántos acierta</h3>
          <div className="scroll">
            <table className="matriz">
              <thead>
                <tr>
                  <th scope="col" className="chico tenue" style={{ fontWeight: 400, textAlign: 'left' }}>Real, predicho</th>
                  {m.clases.map((c) => (
                    <th key={c} scope="col">{c.split(' ')[1]}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filasPct.map((fila, i) => (
                  <tr key={i}>
                    <th scope="row" style={{ textAlign: 'left' }}>{m.clases[i].split(' ')[1]}</th>
                    {fila.map((v, j) => (
                      <td key={j} className={`${i === j ? 'acierto' : ''} ${i === 2 && j === 2 ? 'clave' : ''}`}
                        title={`${fmt(m.matriz_confusion[i][j])} grupos`}
                        style={{ background: `rgba(28, 61, 140, ${(0.06 + (0.9 * v) / 100).toFixed(2)})`, color: v > 55 ? '#fff' : undefined }}>
                        {Math.round(v)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mano roja" style={{ fontSize: 24 }}>
            {de10} de cada 10 grupos con {m.clases[2].toLowerCase()} salen marcados
          </p>
        </div>
        <div className="barras blanco">
          <h3 style={{ fontSize: 18, marginBottom: 4 }}>Lo que más mira el bosque</h3>
          {imp.map((x) => (
            <div key={x.variable}>
              <span>{ETIQUETAS[x.variable] || x.variable}</span>
              <i style={{ width: `${(100 * x.valor) / maxImp}%` }} />
              <span style={{ textAlign: 'right' }}>{(x.valor * 100).toFixed(1)}%</span>
            </div>
          ))}
        </div>
      </div>
      <div className="scroll blanco">
        <table className="tabla" style={{ minWidth: 600 }}>
          <thead>
            <tr>
              <th scope="col">Nodo</th>
              <th scope="col" className="num">Filas</th>
              <th scope="col" className="num">Árboles</th>
              <th scope="col" className="num">Carga</th>
              <th scope="col" className="num">Cómputo</th>
              <th scope="col" className="num">Datos enviados</th>
            </tr>
          </thead>
          <tbody>
            {(e.reportes || []).map((r) => (
              <tr key={r.nodo}>
                <th scope="row" title={r.fallo || r.nodo} style={{ color: r.fallo ? 'var(--rojo)' : undefined }}>
                  {nombre(r.nodo)}
                  {r.fallo ? ', falló' : ''}
                </th>
                <td className="num">{fmt(r.filas)}</td>
                <td className="num">{r.arboles}</td>
                <td className="num">{Math.round(r.carga_ms)} ms</td>
                <td className="num">{Math.round(r.computo_ms)} ms</td>
                <td className="num">{(r.bytes_enviados / 2 ** 20).toFixed(1)} MB</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}
