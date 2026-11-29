import { useState } from 'react'

export const OBJETIVOS = {
  riesgo: {
    nombre: 'Riesgo de deserción',
    clases: ['Riesgo bajo', 'Riesgo medio', 'Riesgo alto'],
    cortas: ['bajo', 'medio', 'alto'],
    alta: 'riesgo alto de retiro',
  },
  logro: {
    nombre: 'Nivel de logro',
    clases: ['Logro alto', 'Logro medio', 'Logro bajo'],
    cortas: ['alto', 'medio', 'bajo'],
    alta: 'logro bajo',
  },
}

const CLAVE = 'eduforest.objetivo'

// El objetivo elegido se recuerda entre páginas en esta pestaña.
export function useObjetivo() {
  const [obj, setObj] = useState(() => {
    try {
      return sessionStorage.getItem(CLAVE) || 'riesgo'
    } catch {
      return 'riesgo'
    }
  })
  const cambiar = (o) => {
    setObj(o)
    try {
      sessionStorage.setItem(CLAVE, o)
    } catch {
      /* sin storage */
    }
  }
  return [obj, cambiar]
}

// Pestañas de texto subrayado para elegir qué predecir.
export function ObjetivoSwitch({ value, onChange }) {
  return (
    <div className="objetivo" role="radiogroup" aria-label="Qué predecir">
      <span className="tenue">Ver</span>
      {Object.entries(OBJETIVOS).map(([k, o]) => (
        <button key={k} role="radio" aria-checked={value === k} onClick={() => onChange(k)}>
          {o.nombre}
        </button>
      ))}
    </div>
  )
}

// Barra apilada con la cantidad de alumnos de cada clase.
export function BarraClases({ valores, clases, alto = 18 }) {
  const total = valores.reduce((a, b) => a + Math.max(0, b), 0)
  return (
    <div className="barra-clases" style={{ height: alto }} role="img" aria-label={clases.map((c, i) => `${c}: ${valores[i]}`).join(', ')}>
      {total > 0 &&
        valores.map((v, i) => (v > 0 ? <span key={i} className={`clase-${i}`} style={{ flex: `${v} 1 0` }} title={`${clases[i]}: ${v}`} /> : null))}
    </div>
  )
}

export function Leyenda({ clases }) {
  return (
    <ul className="leyenda">
      {clases.map((c, i) => (
        <li key={c}>
          <i className={`clase-${i}`} />
          {c}
        </li>
      ))}
    </ul>
  )
}

// Arbolito del bosque: relleno cuando ya existe o votó, contorno cuando falta.
export function Arbol({ relleno = 'var(--clase-0)', borde = 'var(--grafito)' }) {
  return (
    <svg viewBox="0 0 20 26" aria-hidden="true">
      <path d="M10 1l8 13h-5l5 8H2l5-8H2z" fill={relleno} stroke={borde} strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M10 22v4" stroke={borde} strokeWidth="2" />
    </svg>
  )
}

export function Logo({ ancho = 34 }) {
  return (
    <svg width={ancho} height={(ancho * 30) / 34} viewBox="0 0 34 30" aria-hidden="true">
      <path d="M9 3l7 10h-4l5 8H1l5-8H2z" fill="#1C3D8C" />
      <path d="M24 1l8 12h-4l5 9H15l5-9h-4z" fill="#2F7D4F" />
      <path d="M9 21v7M24 22v6" stroke="#1F2328" strokeWidth="2" />
    </svg>
  )
}

export function Cargando({ texto = 'Cargando…' }) {
  return <p className="tenue">{texto}</p>
}

export function Error({ error }) {
  if (!error) return null
  return (
    <p className="error" role="alert">
      {error}
    </p>
  )
}

// Nombres legibles de las 15 variables del modelo, iguales a los de /api/variables.
export const ETIQUETAS = {
  anio: 'Año',
  secundaria: 'Nivel',
  gestion: 'Tipo de gestión',
  edad: 'Edad',
  alumnos_grupo: 'Alumnos del grupo',
  pct_mujer: 'Mujeres',
  pct_discapacidad: 'Con discapacidad',
  tipo_disca_registrado: 'Discapacidad registrada',
  pct_extranjero: 'Extranjeros',
  pct_sin_dni: 'Sin DNI validado',
  pct_atraso: 'Con atraso escolar',
  alumnos_servicio: 'Alumnos del colegio',
  pct_atraso_servicio: 'Atraso en el colegio',
  no_logro_servicio_prev: 'No aprobó el año anterior',
  retiro_servicio_prev: 'Retiro del año anterior',
}
