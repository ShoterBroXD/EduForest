import { useEffect, useState } from 'react'
import { api, hora } from '../api.js'
import { Arbol, Cargando, ETIQUETAS, Error, ObjetivoSwitch, OBJETIVOS, useObjetivo } from '../components/ui.jsx'

const PREV = ['no_logro_servicio_prev', 'retiro_servicio_prev']
// Proporciones que se mueven con un deslizador, con una ayuda corta.
const SENALES = [
  ['pct_atraso', 'Mayores que la edad normal de su grado'],
  ['pct_sin_dni', 'Sin DNI o con DNI sin validar'],
  ['pct_extranjero', 'Alumnos de otro país'],
  ['pct_discapacidad', 'Sobre el total del grupo'],
  ['pct_mujer', 'Sobre el total del grupo'],
  ['pct_atraso_servicio', 'En todo el colegio, mismo nivel'],
  ['no_logro_servicio_prev', 'En todo el colegio, el año pasado'],
  ['retiro_servicio_prev', 'En todo el colegio, el año pasado'],
]

// Casos de ejemplo para no llenar las 15 variables a mano.
const EJEMPLOS = [
  { nombre: 'Típico de 2024', valores: {} },
  {
    nombre: 'Señales de alerta',
    valores: { secundaria: 1, gestion: 0, edad: 16, alumnos_grupo: 9, pct_atraso: 0.55, pct_atraso_servicio: 0.3, retiro_servicio_prev: 0.08, no_logro_servicio_prev: 0.2, alumnos_servicio: 140, pct_sin_dni: 0.1 },
  },
  {
    nombre: 'Privado grande',
    valores: { secundaria: 1, gestion: 1, edad: 14, alumnos_grupo: 60, pct_atraso: 0, pct_atraso_servicio: 0.01, retiro_servicio_prev: 0, no_logro_servicio_prev: 0.01, alumnos_servicio: 600, pct_sin_dni: 0 },
  },
]

const FUENTES = { cluster: 'votaron los nodos', cache: 'ya estaba en Redis', local: 'votó la copia de la API' }
const COLORES = ['var(--clase-0)', 'var(--clase-1)', 'var(--clase-2)']

export default function Simulador() {
  const [objetivo, setObjetivo] = useObjetivo()
  const o = OBJETIVOS[objetivo]
  const [vars, setVars] = useState(null)
  const [valores, setValores] = useState({})
  const [ejemplo, setEjemplo] = useState(0)
  const [res, setRes] = useState(null)
  const [historial, setHistorial] = useState([])
  const [error, setError] = useState('')
  const [enviando, setEnviando] = useState(false)

  useEffect(() => {
    api('/api/variables')
      .then((vs) => {
        setVars(vs)
        setValores(medianas(vs))
      })
      .catch((e) => setError(e.message))
  }, [])

  const porNombre = Object.fromEntries((vars || []).map((v) => [v.nombre, v]))
  const set = (k, v) => setValores((x) => ({ ...x, [k]: v }))
  const cargar = (i) => {
    setEjemplo(i)
    setValores({ ...medianas(vars), ...EJEMPLOS[i].valores })
  }

  const predecir = async (e) => {
    e?.preventDefault()
    setEnviando(true)
    setError('')
    const inicio = performance.now()
    try {
      const r = await api('/api/predicciones', { method: 'POST', body: { objetivo, variables: valores } })
      const ida = performance.now() - inicio
      setRes({ ...r, ida })
      setHistorial((h) => [{ t: new Date(), nombre: EJEMPLOS[ejemplo]?.nombre || 'Propio', ...r }, ...h].slice(0, 6))
    } catch (err) {
      setError(err.status === 404 ? 'No hay un modelo entrenado para este objetivo.' : err.message)
    } finally {
      setEnviando(false)
    }
  }

  if (!vars) return <main className="pagina">{error ? <Error error={error} /> : <Cargando />}</main>

  const sinPrevio = valores.no_logro_servicio_prev < 0
  const numero = (k, ancho) => (
    <label>
      <span className="oculto">{ETIQUETAS[k]}</span>
      <input className="llenar" type="number" min={porNombre[k]?.min} max={porNombre[k]?.max} value={valores[k] ?? ''}
        onChange={(e) => { set(k, Number(e.target.value)); setEjemplo(-1) }} style={{ width: ancho }} />
    </label>
  )
  const lista = (k) => (
    <label>
      <span className="oculto">{ETIQUETAS[k]}</span>
      <select className="llenar" value={valores[k]} onChange={(e) => { set(k, Number(e.target.value)); setEjemplo(-1) }}>
        {(porNombre[k]?.opciones || []).map((op) => (
          <option key={op.valor} value={op.valor}>
            {op.etiqueta.toLowerCase()}
          </option>
        ))}
      </select>
    </label>
  )

  return (
    <main className="pagina" style={{ gap: 36 }}>
      <div className="encabezado">
        <div>
          <h1 className="titulo">Simulador</h1>
          <p className="subtitulo">Describe un grupo de alumnos. Los árboles de los nodos votan y la API suma los votos.</p>
        </div>
        <div role="group" aria-label="Ejemplos" style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', fontSize: 15 }}>
          <span className="tenue">Copiar de</span>
          {EJEMPLOS.map((ej, i) => (
            <button key={ej.nombre} className="chip" aria-pressed={ejemplo === i} onClick={() => cargar(i)}>
              {ej.nombre}
            </button>
          ))}
        </div>
      </div>
      <ObjetivoSwitch value={objetivo} onChange={setObjetivo} />

      <div className="columnas">
        <form className="ancha" onSubmit={predecir} style={{ display: 'flex', flexDirection: 'column', gap: 34 }}>
          <p className="oracion">
            Un grupo de {numero('alumnos_grupo', 70)} alumnos de {numero('edad', 56)} años, en {lista('secundaria')} de un colegio{' '}
            {lista('gestion')} que tiene {numero('alumnos_servicio', 88)} alumnos.
          </p>

          <fieldset style={{ margin: 0, padding: 0, border: 0 }}>
            <legend className="raya" style={{ fontWeight: 800, fontSize: 22, width: '100%', borderBottom: '2px solid var(--grafito)', paddingBottom: 10 }}>
              Señales del grupo y del colegio
            </legend>
            {SENALES.map(([k, ayuda]) => {
              const bloqueado = PREV.includes(k) && sinPrevio
              const v = bloqueado ? 0 : valores[k] || 0
              return (
                <label key={k} className="senal">
                  <span>
                    <span style={{ display: 'block', fontWeight: 700 }}>{ETIQUETAS[k]}</span>
                    <span className="chico tenue">{ayuda}</span>
                  </span>
                  <span className="mano">{bloqueado ? '—' : `${Math.round(v * 100)}%`}</span>
                  <input type="range" min={0} max={100} value={Math.round(v * 100)} disabled={bloqueado}
                    onChange={(e) => { set(k, Number(e.target.value) / 100); setEjemplo(-1) }} />
                </label>
              )
            })}
            <label className="check" style={{ padding: '14px 0 4px' }}>
              <input type="checkbox" checked={valores.tipo_disca_registrado === 1} onChange={(e) => set('tipo_disca_registrado', e.target.checked ? 1 : 0)} />
              La discapacidad está registrada en el SIAGIE
            </label>
            <label className="check" style={{ padding: '8px 0' }}>
              <input type="checkbox" checked={sinPrevio}
                onChange={(e) => PREV.forEach((k) => set(k, e.target.checked ? -1 : porNombre[k]?.mediana ?? 0))} />
              El colegio es nuevo y no tiene datos del año anterior
            </label>
          </fieldset>
        </form>

        <section className="angosta" aria-live="polite" style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <Resultado res={res} o={o} enviando={enviando} onPredecir={predecir} />
          <Error error={error} />
          {historial.length > 0 && (
            <div className="seccion" style={{ gap: 0 }}>
              <h2 style={{ fontSize: 18, borderBottom: '2px solid var(--grafito)', paddingBottom: 8, fontWeight: 700 }}>Anteriores</h2>
              {historial.map((h, i) => {
                const k = o.clases.indexOf(h.etiqueta)
                return (
                  <div key={i} className="blanco" style={{ display: 'grid', gridTemplateColumns: '70px 1fr auto', gap: 10, padding: '8px 0', borderBottom: '1px solid var(--regla)', fontSize: 15 }}>
                    <span className="tenue">{hora(h.t)}</span>
                    <span>
                      {h.nombre}
                      {h.fuente === 'cache' && <span className="tenue">, desde Redis</span>}
                    </span>
                    <strong className={`texto-${k}`}>{o.cortas[k] || h.etiqueta}</strong>
                  </div>
                )
              })}
            </div>
          )}
        </section>
      </div>
    </main>
  )
}

function Resultado({ res, o, enviando, onPredecir }) {
  const k = res ? o.clases.indexOf(res.etiqueta) : -1
  const votos = res?.votos || []
  const total = votos.reduce((a, b) => a + b, 0)
  const arboles = []
  for (let c = votos.length - 1; c >= 0; c--) for (let i = 0; i < votos[c]; i++) arboles.push(c)
  return (
    <div className="bosque-dice" style={{ boxShadow: `6px 6px 0 ${k >= 0 ? COLORES[k] : 'var(--tinta)'}` }}>
      <div className="encabezado chico tenue" style={{ alignItems: 'baseline', gap: 8 }}>
        <span>El bosque dice</span>
        {res && (
          <span>
            {FUENTES[res.fuente] || res.fuente}, {res.latencia_ms} ms en la API
          </span>
        )}
      </div>
      {!res && <p className="tenue">Llena la oración y pregunta al bosque. Aquí aparece el voto de cada árbol.</p>}
      {res && (
        <>
          <div>
            <div className={`veredicto texto-${k}`}>{res.etiqueta}</div>
            <div style={{ marginTop: 8 }}>
              {votos[k]} de {total} árboles votaron por esta clase
            </div>
          </div>
          <div className="arboles" role="img" aria-label={o.cortas.map((c, i) => `${votos[i] || 0} votan ${c}`).join(', ')}
            style={{ gridTemplateColumns: `repeat(${total > 60 ? 20 : 12}, minmax(0, 1fr))` }}>
            {arboles.map((c, i) => (
              <Arbol key={i} relleno={COLORES[c]} />
            ))}
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 18, fontSize: 15 }}>
            {o.cortas.map((c, i) => (
              <span key={c}>
                <b className={`texto-${i}`}>{votos[i] || 0}</b> votan {c}
              </span>
            ))}
          </div>
        </>
      )}
      <button className="boton" onClick={onPredecir} disabled={enviando}>
        {enviando ? 'Preguntando…' : 'Preguntar al bosque'}
      </button>
    </div>
  )
}

function medianas(vs) {
  return Object.fromEntries(vs.map((v) => [v.nombre, v.nombre === 'anio' ? 2024 : v.mediana]))
}
