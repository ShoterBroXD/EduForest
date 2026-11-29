import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ApiError, api, fmt, getSession, pct } from '../api.js'
import { useLive } from '../live.jsx'
import { BarraClases, Cargando, Error, Leyenda, ObjetivoSwitch, OBJETIVOS, useObjetivo } from '../components/ui.jsx'

const LIMITES = [20, 50, 100]

// Padrón de colegios ordenado por alumnos esperados en la clase alta, con la
// ficha del colegio elegido a la derecha.
export default function Colegios() {
  const { codmod } = useParams()
  const live = useLive()
  const [objetivo, setObjetivo] = useObjetivo()
  const o = OBJETIVOS[objetivo]
  const [q, setQ] = useState('')
  const [limite, setLimite] = useState(20)
  const [filas, setFilas] = useState(null)
  const [error, setError] = useState('')
  const [ms, setMs] = useState(null)

  useEffect(() => {
    const texto = q.trim()
    if (texto.length > 0 && texto.length < 3) return undefined
    let vivo = true
    // Espera 300 ms a que se deje de escribir antes de consultar.
    const t = setTimeout(() => {
      const url = texto
        ? `/api/colegios/buscar?objetivo=${objetivo}&q=${encodeURIComponent(texto)}`
        : `/api/colegios?objetivo=${objetivo}&limite=${limite}`
      const inicio = performance.now()
      api(url)
        .then((d) => {
          if (!vivo) return
          setFilas(d)
          setError('')
          setMs(performance.now() - inicio)
        })
        .catch((e) => vivo && setError(e.status === 404 ? 'Todavía no hay predicciones: entrena un modelo primero.' : e.message))
    }, texto ? 300 : 0)
    return () => {
      vivo = false
      clearTimeout(t)
    }
  }, [q, limite, objetivo, live.version])

  const buscando = q.trim().length > 0
  const elegido = codmod || (filas && filas[0] ? String(filas[0].cod_mod) : null)

  return (
    <main className="pagina" style={{ gap: 28 }}>
      <div className="encabezado">
        <div>
          <h1 className="titulo">Padrón de colegios</h1>
          <p className="subtitulo">Ordenado por alumnos que se espera estén en grupos con {o.alta}. Empieza por arriba.</p>
        </div>
        <label className="campo" style={{ flex: '0 1 380px' }}>
          Buscar por nombre o código modular
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ej. José María Arguedas o 0456095" />
        </label>
      </div>
      <div className="encabezado" style={{ alignItems: 'baseline' }}>
        <ObjetivoSwitch value={objetivo} onChange={setObjetivo} />
        {ms !== null && <span className="chico tenue">Respuesta en {ms.toFixed(0)} ms</span>}
      </div>
      <Error error={error} />

      <div className="columnas">
        <section className="ancha">
          {buscando && q.trim().length < 3 && <p className="tenue">Escribe al menos 3 letras.</p>}
          {!filas && !error && <Cargando />}
          {filas && filas.length === 0 && <p>No hay colegios con ese nombre o código en 2024.</p>}
          {filas && filas.length > 0 && (
            <>
              <div className="padron">
                <div className="cab">
                  <span>{buscando ? `${filas.length} resultados` : 'Colegio'}</span>
                  <span style={{ textAlign: 'right' }}>Alumnos</span>
                  <span style={{ textAlign: 'right' }}>Esperados con {o.cortas[2] === 'alto' ? 'riesgo alto' : 'logro bajo'}</span>
                </div>
                <ol className="padron">
                  {filas.map((c, i) => {
                    const max = filas[0].alumnos_alta_esperados || 1
                    return (
                      <li key={c.id}>
                        {!buscando && (
                          <span className="en-margen" aria-hidden="true">
                            {i + 1}
                          </span>
                        )}
                        <Link to={`/colegios/${c.cod_mod}`} aria-current={String(c.cod_mod) === elegido ? 'true' : undefined}>
                          <span style={{ minWidth: 0 }}>
                            <span className="nombre">{c.nombre || `Colegio ${c.cod_mod}`}</span>
                            <span className="chico tenue">
                              {String(c.cod_mod).padStart(7, '0')}, {c.nivel.toLowerCase()}, {c.gestion.toLowerCase()}
                            </span>
                          </span>
                          <span style={{ textAlign: 'right' }}>{fmt(c.alumnos)}</span>
                          <span className="trazo">
                            {!buscando && <i aria-hidden="true" style={{ width: `${Math.round((90 * c.alumnos_alta_esperados) / max)}px` }} />}
                            <strong>{fmt(Math.round(c.alumnos_alta_esperados))}</strong>
                          </span>
                        </Link>
                      </li>
                    )
                  })}
                </ol>
              </div>
              {!buscando && (
                <div className="encabezado" style={{ marginTop: 14, alignItems: 'center' }}>
                  <span className="chico tenue">
                    Los {filas.length} primeros de {fmt(48013)} colegios
                  </span>
                  {limite < LIMITES[LIMITES.length - 1] && (
                    <button className="boton borde" onClick={() => setLimite(LIMITES[LIMITES.indexOf(limite) + 1])}>
                      Ver hasta {LIMITES[LIMITES.indexOf(limite) + 1]}
                    </button>
                  )}
                </div>
              )}
            </>
          )}
        </section>

        <aside className="angosta" aria-label="Ficha del colegio">
          {elegido && <Ficha codmod={elegido} objetivo={objetivo} o={o} />}
        </aside>
      </div>
    </main>
  )
}

function Ficha({ codmod, objetivo, o }) {
  const [cs, setCs] = useState(null)
  const [error, setError] = useState('')
  const [cache, setCache] = useState('')

  useEffect(() => {
    let vivo = true
    setError('')
    const inicio = performance.now()
    fetchConCache(`/api/colegios/${codmod}?objetivo=${objetivo}`)
      .then(({ data, xcache }) => {
        if (!vivo) return
        setCs(data)
        setCache(`${xcache === 'HIT' ? 'Desde Redis' : 'Desde MongoDB'} en ${(performance.now() - inicio).toFixed(0)} ms`)
      })
      .catch((e) => vivo && setError(e.status === 404 ? 'No hay predicciones para ese código modular en 2024.' : e.message))
    return () => {
      vivo = false
    }
  }, [codmod, objetivo])

  if (error) return <Error error={error} />
  if (!cs || !cs.length) return <Cargando />
  const c = cs[0]
  const reales = c.alumnos_reales_por_clase[2]
  return (
    <article className="ficha">
      <div className="encabezado chico tenue" style={{ gap: 8 }}>
        <span>Ficha del colegio</span>
        <span>Cód. {String(c.cod_mod).padStart(7, '0')}</span>
      </div>
      <h2>{c.nombre || `Colegio ${c.cod_mod}`}</h2>
      <p style={{ fontSize: 15, lineHeight: 2 }}>
        {c.nivel}, {c.gestion.toLowerCase()}
        <br />
        {fmt(c.alumnos)} alumnos en {fmt(c.grupos)} grupos en 2024
      </p>
      <div style={{ display: 'flex', gap: 24, alignItems: 'flex-end', flexWrap: 'wrap' }}>
        <div>
          <div className="grande">{fmt(Math.round(c.alumnos_alta_esperados))}</div>
          <div className="chico">esperados con {o.alta}</div>
        </div>
        <div>
          <div className="medio">{pct(c.prob_clase_alta)}</div>
          <div className="chico">probabilidad media</div>
        </div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, background: '#fff', padding: '4px 0' }}>
        <div className="comparar">
          <span>Predicción</span>
          <BarraClases valores={c.alumnos_por_clase} clases={o.clases} />
          <span>Real 2024</span>
          <BarraClases valores={c.alumnos_reales_por_clase} clases={o.clases} />
        </div>
        <Leyenda clases={o.clases} />
      </div>
      <p className="mano" style={{ fontSize: 23, lineHeight: 1.2 }}>
        {reales > 0
          ? `En 2024 sí tuvo ${fmt(reales)} alumnos con ${o.alta}. Bien marcado.`
          : `En 2024 no tuvo ${o.alta}, pero sus grupos se parecen a los que sí. Visita preventiva.`}
      </p>
      {cs.length > 1 && <p className="chico tenue">Este código tiene {cs.length} anexos; se muestra el primero.</p>}
      <Link className="boton" to="/simulador">
        Simular un grupo
      </Link>
      <p className="chico tenue">{cache}</p>
    </article>
  )
}

// Igual que api(), pero además devuelve la cabecera X-Cache para mostrar si
// la respuesta salió de Redis.
async function fetchConCache(path) {
  const s = getSession()
  const res = await fetch(path, { headers: s ? { Authorization: `Bearer ${s.token}` } : {} })
  const data = await res.json().catch(() => null)
  if (!res.ok) throw new ApiError(res.status, data?.error || `Error ${res.status}`)
  return { data, xcache: res.headers.get('X-Cache') }
}
