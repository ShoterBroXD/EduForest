import { createContext, useContext, useEffect, useReducer, useRef } from 'react'

// Conexión WebSocket con la API. Recibe en tiempo real el progreso de los
// entrenamientos, el estado del clúster cada 5 s y los logs, y los deja en un
// estado compartido por todas las páginas.
const LiveContext = createContext(null)
const MAX_PUNTOS = 60
const MAX_EVENTOS = 150

const inicial = {
  conectado: false,
  nodos: [],
  historial: {}, // nodo -> [{t, cpu, lat}]
  eventos: [], // logs y avisos recientes
  entrenamiento: null, // el que está en curso o el último que terminó
  version: 0, // sube cuando termina un entrenamiento, para recargar datos
}

function reducer(st, a) {
  switch (a.type) {
    case 'conexion':
      return { ...st, conectado: a.conectado }
    case 'cluster': {
      const t = Date.now()
      const historial = { ...st.historial }
      for (const n of a.nodos) {
        const serie = (historial[n.direccion] || []).concat({
          t,
          cpu: n.activo && n.info ? Math.max(0, n.info.cpu_pct) : null,
          lat: n.activo ? n.latencia_ms : null,
        })
        historial[n.direccion] = serie.slice(-MAX_PUNTOS)
      }
      return { ...st, nodos: a.nodos, historial }
    }
    case 'evento':
      return { ...st, eventos: [a.ev, ...st.eventos].slice(0, MAX_EVENTOS) }
    case 'entrenamiento':
      return { ...st, entrenamiento: a.fn(st.entrenamiento) }
    case 'fin':
      return { ...st, entrenamiento: a.fn(st.entrenamiento), version: st.version + 1 }
    default:
      return st
  }
}

function manejar(m, dispatch) {
  const ev = m.evento || {}
  switch (m.tipo) {
    case 'cluster':
      dispatch({ type: 'cluster', nodos: m.nodos || [] })
      break
    case 'log':
      dispatch({ type: 'evento', ev: { t: Date.now(), nivel: m.nivel, origen: m.origen, mensaje: m.mensaje } })
      break
    case 'entrenamiento_inicio':
      dispatch({
        type: 'entrenamiento',
        fn: () => ({ id: m.id, objetivo: m.objetivo, modo: m.modo, total: m.arboles, hechos: 0, estado: 'en_curso', nodos: {} }),
      })
      break
    case 'carga':
      dispatch({
        type: 'entrenamiento',
        fn: (e) => e && { ...e, nodos: { ...e.nodos, [ev.nodo]: { ...(e.nodos[ev.nodo] || { hechos: 0 }), filas: ev.mensaje } } },
      })
      break
    case 'progreso':
      dispatch({
        type: 'entrenamiento',
        fn: (e) =>
          e && {
            ...e,
            hechos: ev.hechos,
            total: ev.total || e.total,
            nodos: { ...e.nodos, [ev.nodo]: { ...(e.nodos[ev.nodo] || {}), hechos: ((e.nodos[ev.nodo] || {}).hechos || 0) + 1 } },
          },
      })
      break
    case 'nodo_listo':
    case 'nodo_caido':
      dispatch({
        type: 'entrenamiento',
        fn: (e) => e && { ...e, nodos: { ...e.nodos, [ev.nodo]: { ...(e.nodos[ev.nodo] || { hechos: 0 }), estado: m.tipo } } },
      })
      break
    case 'entrenamiento_fin':
      dispatch({ type: 'fin', fn: (e) => ({ ...(e || { id: m.id }), estado: m.estado, error: m.error, metricas: m.metricas, total_ms: m.total_ms }) })
      break
    default:
  }
}

export function LiveProvider({ token, children }) {
  const [st, dispatch] = useReducer(reducer, inicial)
  const intento = useRef(0)

  useEffect(() => {
    if (!token) return undefined
    let ws
    let timer
    let cerrado = false
    const abrir = () => {
      const proto = window.location.protocol === 'https:' ? 'wss' : 'ws'
      ws = new WebSocket(`${proto}://${window.location.host}/ws?token=${encodeURIComponent(token)}`)
      ws.onopen = () => {
        intento.current = 0
        dispatch({ type: 'conexion', conectado: true })
      }
      ws.onmessage = (e) => {
        try {
          manejar(JSON.parse(e.data), dispatch)
        } catch {
          /* mensaje que no es JSON */
        }
      }
      ws.onclose = () => {
        dispatch({ type: 'conexion', conectado: false })
        if (cerrado) return
        // Reintento con espera creciente: 1, 2, 4... hasta 15 s.
        const espera = Math.min(15000, 1000 * 2 ** intento.current++)
        timer = setTimeout(abrir, espera)
      }
    }
    abrir()
    return () => {
      cerrado = true
      clearTimeout(timer)
      if (ws) ws.close()
    }
  }, [token])

  return <LiveContext.Provider value={st}>{children}</LiveContext.Provider>
}

export const useLive = () => useContext(LiveContext)
