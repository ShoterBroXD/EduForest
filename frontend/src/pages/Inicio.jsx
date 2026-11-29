import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, fmt } from '../api.js'
import { useLive } from '../live.jsx'
import { Cargando, Error, ObjetivoSwitch, OBJETIVOS, useObjetivo } from '../components/ui.jsx'

// Escala del gráfico: el eje x usa raíz cuadrada para abrir la zona de los
// primeros colegios, que es donde la UGEL decide.
const X0 = 48
const ANCHO = 600
const Y0 = 296
const ALTO = 280
const fx = (p) => X0 + (Math.sqrt(p) / 10) * ANCHO
const fy = (v) => Y0 - (v / 100) * ALTO
const MARCAS_X = [1, 5, 10, 20, 50, 100]

const linea = (curva, k) => [[0, 0], ...curva.map((c) => [c.pct_colegios, c[k]])].map(([p, v]) => `${fx(p).toFixed(1)},${fy(v).toFixed(1)}`).join(' ')

export default function Inicio({ admin }) {
  const [objetivo, setObjetivo] = useObjetivo()
  const live = useLive()
  const [imp, setImp] = useState(null)
  const [ranking, setRanking] = useState([])
  const [modelo, setModelo] = useState(null)
  const [error, setError] = useState('')
  const [sinModelo, setSinModelo] = useState(false)
  const [pctSel, setPctSel] = useState(10)

  useEffect(() => {
    let vivo = true
    setError('')
    setSinModelo(false)
    Promise.all([
      api(`/api/impacto?objetivo=${objetivo}`),
      api(`/api/colegios?objetivo=${objetivo}&limite=6`),
      api('/api/entrenamientos?limite=20'),
    ])
      .then(([i, r, es]) => {
        if (!vivo) return
        setImp(i)
        setRanking(r)
        setModelo(es.find((e) => e.objetivo === objetivo && e.estado === 'completado') || null)
      })
      .catch((e) => {
        if (!vivo) return
        if (e.status === 404) setSinModelo(true)
        else setError(e.message)
        setImp(null)
      })
    return () => {
      vivo = false
    }
  }, [objetivo, live.version])

  const o = OBJETIVOS[objetivo]
  const pasos = imp ? imp.curva.filter((c) => c.pct_colegios <= 30) : []
  const punto = pasos.find((c) => c.pct_colegios === pctSel) || pasos[pasos.length - 1]

  return (
    <main className="pagina">
      <Error error={error} />
      {sinModelo && (
        <section className="vacio">
          <ObjetivoSwitch value={objetivo} onChange={setObjetivo} />
          <h1 className="pregunta">Todavía no hay una lista</h1>
          <p className="respuesta">Hay que entrenar el bosque una vez para ordenar los colegios por {o.alta}.</p>
          {admin ? (
            <Link className="boton" to="/entrenamiento">
              Ir a entrenar
            </Link>
          ) : (
            <p className="tenue">Pide a un administrador que entrene el primer modelo.</p>
          )}
        </section>
      )}
      {!imp && !sinModelo && !error && <Cargando />}
      {imp && punto && (
        <>
          <section className="seccion" style={{ gap: 28 }}>
            <ObjetivoSwitch value={objetivo} onChange={setObjetivo} />
            <h1 className="pregunta">¿A qué colegios ir primero?</h1>
            <p className="respuesta">
              Si la UGEL visita <strong style={{ color: 'var(--tinta)' }}>{fmt(punto.colegios)} colegios</strong> siguiendo esta lista, llega
              al <mark className="resaltado" style={{ fontWeight: 800 }}>{Math.round(punto.pct_modelo)}% de los alumnos</mark> que en 2024
              estuvieron en grupos con {o.alta}.
            </p>
            <div className="regla" role="group" aria-label="Porcentaje de colegios que la UGEL puede visitar">
              <div className="regla-dibujo" aria-hidden="true" />
              <div className="regla-marcas" style={{ gridTemplateColumns: `repeat(${pasos.length}, minmax(0, 1fr))` }}>
                {pasos.map((c) => (
                  <button key={c.pct_colegios} aria-pressed={c.pct_colegios === punto.pct_colegios} onClick={() => setPctSel(c.pct_colegios)}>
                    <span>{c.pct_colegios}%</span>
                  </button>
                ))}
              </div>
              <p className="chico tenue" style={{ marginTop: 6 }}>
                Elige cuántos colegios, de los {fmt(imp.colegios)}, puede visitar la UGEL este año.
              </p>
            </div>
          </section>

          <section className="seccion">
            <Curva imp={imp} punto={punto} />
            <table className="tabla criterios">
              <thead>
                <tr>
                  <th scope="col">Criterio para elegir</th>
                  <th scope="col" className="num">Alumnos alcanzados</th>
                  <th scope="col" className="num">De {fmt(imp.alumnos_alta_reales)}</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row" style={{ fontWeight: 700 }}>
                    <i className="linea-muestra" style={{ height: 4, background: 'var(--tinta)' }} />
                    Orden de EduForest
                  </th>
                  <td className="num" style={{ fontWeight: 800, color: 'var(--tinta)' }}>{fmt(Math.round((punto.pct_modelo / 100) * imp.alumnos_alta_reales))}</td>
                  <td className="num" style={{ fontWeight: 800, color: 'var(--tinta)' }}>{Math.round(punto.pct_modelo)}%</td>
                </tr>
                <tr>
                  <th scope="row" style={{ fontWeight: 400 }}>
                    <i className="linea-muestra" style={{ height: 2, background: 'var(--grafito)' }} />
                    Los colegios más grandes primero
                  </th>
                  <td className="num">{fmt(Math.round((punto.pct_por_tamano / 100) * imp.alumnos_alta_reales))}</td>
                  <td className="num">{Math.round(punto.pct_por_tamano)}%</td>
                </tr>
                <tr>
                  <th scope="row" style={{ fontWeight: 400 }}>
                    <i className="linea-muestra" style={{ borderTop: '2px dotted var(--gris-claro)' }} />
                    Al azar
                  </th>
                  <td className="num">{fmt(Math.round((punto.pct_azar / 100) * imp.alumnos_alta_reales))}</td>
                  <td className="num">{Math.round(punto.pct_azar)}%</td>
                </tr>
              </tbody>
            </table>
          </section>

          <div className="columnas">
            <section className="seccion ancha">
              <div className="encabezado-h2">
                <h2>Empezar por aquí</h2>
                <Link to="/colegios" style={{ fontWeight: 700 }}>
                  Padrón completo
                </Link>
              </div>
              <ol className="padron-corto">
                {ranking.map((c, i) => (
                  <li key={c.id} className="con-margen blanco">
                    <span className="en-margen" aria-hidden="true">{i + 1}</span>
                    <Link to={`/colegios/${c.cod_mod}`} style={{ display: 'block', color: 'inherit', textDecoration: 'none', minWidth: 0 }}>
                      <span className="nombre">{c.nombre || `Colegio ${c.cod_mod}`}</span>
                      <span className="chico tenue">
                        {c.nivel}, {c.gestion.toLowerCase()}, {fmt(c.alumnos)} alumnos
                      </span>
                    </Link>
                    <span style={{ whiteSpace: 'nowrap' }}>
                      <strong style={{ fontSize: 20 }}>{fmt(Math.round(c.alumnos_alta_esperados))}</strong>
                      <span className="chico tenue"> esperados</span>
                    </span>
                  </li>
                ))}
              </ol>
            </section>

            <section className="seccion angosta" style={{ gap: 22 }}>
              <h2>Dónde estuvo en 2024</h2>
              <Reparto grupos={imp.por_gestion} colores={['var(--tinta)', '#7F95C6', 'var(--regla)']} />
              <Reparto grupos={imp.por_nivel} colores={['var(--grafito)', 'var(--gris-claro)', 'var(--regla)']} />
              <p className="chico tenue">
                De cada 100 alumnos en grupos con {o.alta}. 2024 no se usó para entrenar: el modelo lo ve por primera vez, como pasaría con
                el próximo año.
              </p>
            </section>
          </div>

          {modelo && (
            <footer className="chico tenue" style={{ borderTop: '1px solid var(--regla)', paddingTop: 14 }}>
              Modelo {modelo.id}: {modelo.arboles} árboles en {modelo.nodos?.length || 0} nodos, modo {modelo.modo}, F1 macro{' '}
              {modelo.metricas?.f1_macro?.toFixed(3)} en 2024.
            </footer>
          )}
        </>
      )}
    </main>
  )
}

function Curva({ imp, punto }) {
  const cx = fx(punto.pct_colegios)
  const ym = fy(punto.pct_modelo)
  const yt = fy(punto.pct_por_tamano)
  const yr = fy(punto.pct_azar)
  const veces = punto.pct_por_tamano > 0 ? (punto.pct_modelo / punto.pct_por_tamano).toFixed(1).replace('.0', '') : null
  return (
    <svg className="curva" viewBox="0 0 700 340" role="img"
      aria-label={`Visitando el ${punto.pct_colegios}% de los colegios: ${punto.pct_modelo}% con EduForest, ${punto.pct_por_tamano}% por tamaño y ${punto.pct_azar}% al azar`}>
      <rect x={X0} y={Y0 - ALTO} width={ANCHO} height={ALTO} fill="#fff" opacity="0.6" />
      <g fontSize="13" fill="#4A525C">
        <text x="40" y={Y0 - ALTO + 4} textAnchor="end">100%</text>
        <text x="40" y={fy(50) + 4} textAnchor="end">50%</text>
        <text x="40" y={Y0 + 4} textAnchor="end">0</text>
        {MARCAS_X.map((p) => (
          <text key={p} x={fx(p)} y="320" textAnchor={p === 100 ? 'end' : 'middle'}>{p}%</text>
        ))}
        <text x="348" y="338" textAnchor="middle">colegios visitados, en orden</text>
      </g>
      <line x1={X0} y1={Y0} x2={X0 + ANCHO} y2={Y0} stroke="#1F2328" strokeWidth="2" />
      <line x1={X0} y1={Y0 - ALTO} x2={X0} y2={Y0} stroke="#1F2328" strokeWidth="2" />
      <polyline fill="none" stroke="#8A929B" strokeWidth="2" strokeDasharray="2 6" strokeLinecap="round" points={linea(imp.curva, 'pct_azar')} />
      <polyline fill="none" stroke="#1F2328" strokeWidth="2" points={linea(imp.curva, 'pct_por_tamano')} />
      <polyline fill="none" stroke="#1C3D8C" strokeWidth="4" strokeLinejoin="round" strokeLinecap="round" points={linea(imp.curva, 'pct_modelo')} />
      <line x1={cx} y1={Y0 - ALTO} x2={cx} y2={Y0} stroke="#C62F28" strokeWidth="1.5" />
      <circle cx={cx} cy={ym} r="7" fill="#1C3D8C" stroke="#fff" strokeWidth="3" />
      <circle cx={cx} cy={yt} r="5.5" fill="#1F2328" stroke="#fff" strokeWidth="3" />
      <circle cx={cx} cy={yr} r="5" fill="#8A929B" stroke="#fff" strokeWidth="3" />
      <g fontWeight="800" fontSize="16">
        <text x={cx - 14} y={ym - 12} textAnchor="end" fill="#1C3D8C">{Math.round(punto.pct_modelo)}%</text>
        <text x={cx + 12} y={yt + 22} fill="#1F2328">{Math.round(punto.pct_por_tamano)}%</text>
        <text x={cx - 12} y={yr - 6} textAnchor="end" fill="#5B6470">{Math.round(punto.pct_azar)}%</text>
      </g>
      {veces && (
        <text x={X0 + ANCHO - 8} y={Y0 - 14} textAnchor="end" fill="#C62F28" fontFamily="Caveat, cursive" fontWeight="700" fontSize="24">
          {veces} veces lo que logra ir a los grandes
        </text>
      )}
    </svg>
  )
}

// Barra de cada 100 alumnos repartida por grupo, con su lista debajo.
function Reparto({ grupos, colores }) {
  const total = grupos.reduce((a, g) => a + g.alumnos_alta_reales, 0) || 1
  const orden = [...grupos].sort((a, b) => b.alumnos_alta_reales - a.alumnos_alta_reales)
  const de100 = orden.map((g) => Math.round((100 * g.alumnos_alta_reales) / total))
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div className="de-cada-100" aria-hidden="true">
        {orden.map((g, i) => (
          <div key={g.grupo} style={{ flex: `${g.alumnos_alta_reales} 1 0`, background: colores[i] || 'var(--regla)' }} />
        ))}
      </div>
      <dl className="reparto blanco">
        {orden.map((g, i) => (
          <div key={g.grupo} style={{ display: 'contents' }}>
            <dt style={{ color: i === 0 ? colores[0] : 'var(--gris)' }}>{de100[i]}</dt>
            <dd>
              {g.grupo.toLowerCase()} <span className="chico tenue">({fmt(g.alumnos_alta_reales)})</span>
            </dd>
          </div>
        ))}
      </dl>
    </div>
  )
}
