import { useEffect, useMemo, useState } from 'react'
import { api, fmt, hora } from '../api.js'
import { useLive } from '../live.jsx'
import { Error } from '../components/ui.jsx'

const LLAMADOS = 30

// Panel del administrador: la API "pasa lista" a los nodos con PING y cada
// respuesta queda como una marca en el registro de asistencia.
export default function Cluster() {
  const live = useLive()
  const [inicial, setInicial] = useState(null)
  const [previas, setPrevias] = useState([])
  const [error, setError] = useState('')

  useEffect(() => {
    api('/api/cluster?en_vivo=1').then((d) => setInicial(d.nodos)).catch((e) => setError(e.message))
    api('/api/cluster/metricas?limite=400').then(setPrevias).catch(() => {})
  }, [])

  const nodos = live.nodos.length ? live.nodos : inicial || []
  const activos = nodos.filter((n) => n.activo).length

  // Une las mediciones guardadas en MongoDB con las que llegan por WebSocket,
  // una por cada intervalo de 5 segundos.
  const series = useMemo(() => {
    const porNodo = {}
    const poner = (t, nodo, activo, cpu, lat) => {
      const k = Math.round(t / 5000)
      ;(porNodo[nodo] ||= new Map()).set(k, { activo, cpu, lat })
    }
    for (const m of previas) poner(new Date(m.fecha).getTime(), m.nodo, m.activo, m.activo ? Math.max(0, m.cpu_pct) : null, m.activo ? m.latencia_ms : null)
    for (const [nodo, serie] of Object.entries(live.historial)) for (const p of serie) poner(p.t, nodo, p.lat !== null, p.cpu, p.lat)
    const out = {}
    for (const [nodo, mapa] of Object.entries(porNodo)) {
      out[nodo] = [...mapa.entries()].sort((a, b) => a[0] - b[0]).map((x) => x[1]).slice(-LLAMADOS)
    }
    return out
  }, [previas, live.historial])

  return (
    <main className="pagina">
      <div className="encabezado">
        <div>
          <h1 className="titulo">Clúster</h1>
          <p className="subtitulo">
            La API pasa lista a cada nodo con un PING por TCP. {activos} de {nodos.length} presentes.
          </p>
        </div>
      </div>
      <Error error={error} />

      <section className="seccion">
        <h2>Registro de asistencia</h2>
        <div className="asistencia scroll">
          <table className="tabla">
            <thead>
              <tr>
                <th scope="col">Nodo</th>
                <th scope="col">Últimos {LLAMADOS} llamados, el más nuevo a la derecha</th>
                <th scope="col" className="num">Latencia</th>
                <th scope="col" className="num">CPU</th>
                <th scope="col" className="num">Memoria</th>
                <th scope="col" className="num">Goroutines</th>
                <th scope="col" className="num">Workers</th>
                <th scope="col" className="num">Árboles</th>
              </tr>
            </thead>
            <tbody>
              {nodos.map((n, i) => {
                const serie = series[n.direccion] || []
                const faltas = serie.filter((p) => !p.activo).length
                const vacios = LLAMADOS - serie.length
                return (
                  <tr key={n.direccion} className={n.activo ? '' : 'falto'}>
                    <th scope="row">
                      <b style={{ fontSize: 17 }}>nodo{i + 1}</b>
                      <br />
                      <span className="chico tenue" style={{ fontWeight: 400 }}>{n.direccion}</span>
                    </th>
                    <td>
                      <span className="lista" role="img" aria-label={`Respondió ${serie.length - faltas} de ${serie.length} llamados`}>
                        {Array.from({ length: vacios }, (_, j) => (
                          <span key={`v${j}`} className="v">.</span>
                        ))}
                        {serie.map((p, j) => (
                          <span key={j} className={p.activo ? '' : 'f'}>
                            {p.activo ? '/' : 'F'}
                          </span>
                        ))}
                      </span>
                    </td>
                    <td className="num">
                      {n.activo ? <b>{n.latencia_ms.toFixed(2)} ms</b> : <b style={{ color: 'var(--rojo)' }}>sin respuesta</b>}
                      <Chispa valores={serie.map((p) => p.lat)} />
                    </td>
                    <td className="num">
                      {n.activo && n.info && n.info.cpu_pct >= 0 ? `${n.info.cpu_pct.toFixed(0)}%` : '–'}
                      <Chispa valores={serie.map((p) => p.cpu)} tope={100} />
                    </td>
                    <td className="num">{n.activo && n.info ? `${n.info.heap_mb.toFixed(1)} MB` : '–'}</td>
                    <td className="num">{n.activo && n.info ? n.info.goroutines : '–'}</td>
                    <td className="num">{n.activo && n.info ? n.info.workers : '–'}</td>
                    <td className="num">{n.activo && n.info ? fmt(n.info.arboles_entrenados) : '0'}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        <div className="chico" style={{ display: 'flex', flexWrap: 'wrap', gap: 20 }}>
          <span>
            <b style={{ color: 'var(--tinta)' }}>/</b> respondió el PING
          </span>
          <span>
            <b style={{ color: 'var(--rojo)' }}>F</b> faltó, sus árboles pasan a otro nodo
          </span>
          <span className="tenue">Se actualiza cada 5 segundos por WebSocket.</span>
        </div>
      </section>

      <div className="columnas">
        <Incidencias version={live.version} eventos={live.eventos} />
        <div className="angosta" style={{ display: 'flex', flexDirection: 'column', gap: 36 }}>
          <Peticiones />
          <Usuarios />
        </div>
      </div>
    </main>
  )
}

// Línea pequeña con los últimos valores; un hueco cuando el nodo no respondió.
function Chispa({ valores, tope }) {
  const nums = valores.filter((v) => v !== null && v !== undefined)
  if (nums.length < 2) return null
  const max = tope || Math.max(...nums, 0.001)
  const w = 110
  const h = 22
  const paso = w / (LLAMADOS - 1)
  const inicio = LLAMADOS - valores.length
  const tramos = []
  let actual = []
  valores.forEach((v, i) => {
    if (v === null || v === undefined) {
      if (actual.length) tramos.push(actual)
      actual = []
    } else actual.push(`${((inicio + i) * paso).toFixed(1)},${(h - 2 - (v / max) * (h - 4)).toFixed(1)}`)
  })
  if (actual.length) tramos.push(actual)
  return (
    <svg className="chispa" width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true" style={{ marginLeft: 'auto', marginTop: 4 }}>
      <line x1="0" y1={h - 1} x2={w} y2={h - 1} stroke="#C9D2DC" />
      {tramos.map((t, i) => (
        <polyline key={i} points={t.join(' ')} fill="none" stroke="#1C3D8C" strokeWidth="1.8" />
      ))}
    </svg>
  )
}

function Incidencias({ version, eventos }) {
  const [logs, setLogs] = useState([])
  useEffect(() => {
    api('/api/logs?limite=40').then(setLogs).catch(() => {})
  }, [version, eventos.length])
  return (
    <section className="seccion ancha">
      <h2>Cuaderno de incidencias</h2>
      <ol className="incidencias">
        {logs.map((l, i) => (
          <li key={i} className={`nivel-${l.nivel}`}>
            <time dateTime={l.fecha} className="tenue">{hora(l.fecha)}</time>
            <span className="origen">{l.origen}</span>
            <span className="msg">{l.mensaje}</span>
          </li>
        ))}
      </ol>
    </section>
  )
}

function Peticiones() {
  const [st, setSt] = useState(null)
  useEffect(() => {
    api('/api/estadisticas').then(setSt).catch(() => {})
  }, [])
  if (!st) return null
  const filas = Object.entries(st.peticiones_por_ruta).sort((a, b) => b[1] - a[1]).slice(0, 8)
  const max = filas[0]?.[1] || 1
  return (
    <section className="seccion" style={{ gap: 10 }}>
      <h2>Peticiones por ruta</h2>
      <div className="barras blanco">
        {filas.map(([ruta, n]) => (
          <div key={ruta} style={{ gridTemplateColumns: 'minmax(0, 1fr) 48px', rowGap: 4 }}>
            <span style={{ fontSize: 14 }}>
              <span className="tenue">{ruta.split(' ')[0]}</span> {ruta.split(' ').slice(1).join(' ')}
            </span>
            <span style={{ textAlign: 'right', fontWeight: 700 }}>{fmt(n)}</span>
            <i style={{ width: `${(100 * n) / max}%`, gridColumn: '1 / -1', height: 8 }} />
          </div>
        ))}
      </div>
      <p className="chico tenue">Contadas en Redis desde que arrancó la API.</p>
    </section>
  )
}

function Usuarios() {
  const [us, setUs] = useState([])
  const [nuevo, setNuevo] = useState({ usuario: '', clave: '', rol: 'analista' })
  const [msg, setMsg] = useState('')
  const [error, setError] = useState('')
  const cargar = () => api('/api/usuarios').then(setUs).catch((e) => setError(e.message))
  useEffect(() => {
    cargar()
  }, [])

  const crear = async (e) => {
    e.preventDefault()
    setError('')
    setMsg('')
    try {
      await api('/api/usuarios', { method: 'POST', body: nuevo })
      setMsg(`Usuario ${nuevo.usuario} creado.`)
      setNuevo({ usuario: '', clave: '', rol: 'analista' })
      cargar()
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <section className="seccion" style={{ gap: 12 }}>
      <h2>Usuarios</h2>
      <div className="blanco">
        {us.map((u) => (
          <div key={u.usuario} style={{ display: 'flex', justifyContent: 'space-between', padding: '9px 0', borderBottom: '1px solid var(--regla)' }}>
            <b>{u.usuario}</b>
            <span>{u.rol === 'admin' ? 'Administrador' : 'Analista'}</span>
          </div>
        ))}
      </div>
      <form className="caja" onSubmit={crear}>
        <b style={{ fontSize: 17 }}>Nuevo usuario</b>
        <label className="campo">
          Usuario
          <input value={nuevo.usuario} onChange={(e) => setNuevo({ ...nuevo, usuario: e.target.value })} required minLength={3} placeholder="Ej. ugel03.analista" />
        </label>
        <label className="campo">
          Clave
          <input type="password" value={nuevo.clave} onChange={(e) => setNuevo({ ...nuevo, clave: e.target.value })} required minLength={6} />
        </label>
        <label className="campo">
          Rol
          <select value={nuevo.rol} onChange={(e) => setNuevo({ ...nuevo, rol: e.target.value })}>
            <option value="analista">Analista, solo consulta</option>
            <option value="admin">Administrador</option>
          </select>
        </label>
        <button className="boton">Crear usuario</button>
        {msg && <p className="ok">{msg}</p>}
        <Error error={error} />
      </form>
    </section>
  )
}
