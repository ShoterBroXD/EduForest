import { useEffect, useState } from 'react'
import { Link, NavLink, Navigate, Route, Routes, useNavigate } from 'react-router-dom'
import { getSession, saveSession } from './api.js'
import { LiveProvider, useLive } from './live.jsx'
import { Logo } from './components/ui.jsx'
import Login from './pages/Login.jsx'
import Inicio from './pages/Inicio.jsx'
import Colegios from './pages/Colegios.jsx'
import Simulador from './pages/Simulador.jsx'
import Entrenamiento from './pages/Entrenamiento.jsx'
import Cluster from './pages/Cluster.jsx'

// Pestañas de la cabecera, como los separadores de un cuaderno.
const MENU = [
  { to: '/', label: 'Inicio', end: true },
  { to: '/colegios', label: 'Colegios' },
  { to: '/simulador', label: 'Simulador' },
  { to: '/entrenamiento', label: 'Entrenamiento' },
  { to: '/cluster', label: 'Clúster', admin: true },
]

export default function App() {
  const [sesion, setSesion] = useState(getSession)
  const navigate = useNavigate()

  useEffect(() => {
    const vencida = () => setSesion(null)
    window.addEventListener('eduforest:sesion-vencida', vencida)
    return () => window.removeEventListener('eduforest:sesion-vencida', vencida)
  }, [])

  const entrar = (s) => {
    saveSession(s)
    setSesion(s)
    navigate('/')
  }
  const salir = () => {
    saveSession(null)
    setSesion(null)
  }

  if (!sesion) return <Login onLogin={entrar} />
  const admin = sesion.rol === 'admin'

  return (
    <LiveProvider token={sesion.token}>
      <header className="cabecera">
        <Link to="/" className="logo">
          <Logo />
          <span>EduForest</span>
        </Link>
        <nav className="pestanas" aria-label="Secciones">
          {MENU.filter((m) => !m.admin || admin).map((m) => (
            <NavLink key={m.to} to={m.to} end={m.end}>
              {m.label}
            </NavLink>
          ))}
        </nav>
        <Sesion sesion={sesion} onSalir={salir} />
      </header>
      <div className="hoja">
        <Routes>
          <Route path="/" element={<Inicio admin={admin} />} />
          <Route path="/colegios" element={<Colegios />} />
          <Route path="/colegios/:codmod" element={<Colegios />} />
          <Route path="/simulador" element={<Simulador />} />
          <Route path="/entrenamiento" element={<Entrenamiento admin={admin} />} />
          <Route path="/cluster" element={admin ? <Cluster /> : <Navigate to="/" />} />
          <Route path="*" element={<Navigate to="/" />} />
        </Routes>
      </div>
    </LiveProvider>
  )
}

// Estado de la conexión en vivo: un cuadrito por nodo, verde si responde.
function Sesion({ sesion, onSalir }) {
  const live = useLive()
  const activos = live.nodos.filter((n) => n.activo).length
  return (
    <div className="sesion">
      <span className="en-linea" title="Estado que llega por WebSocket cada 5 segundos">
        {live.conectado ? (
          <>
            <span className="cuadritos" aria-hidden="true">
              {live.nodos.length ? live.nodos.map((n) => <i key={n.direccion} className={n.activo ? '' : 'falta'} />) : <i className="espera" />}
            </span>
            {live.nodos.length ? `${activos} de ${live.nodos.length} nodos en línea` : 'En vivo'}
          </>
        ) : (
          'Reconectando…'
        )}
      </span>
      <span>
        {sesion.usuario}, {sesion.rol === 'admin' ? 'administrador' : 'analista'}
      </span>
      <button className="enlace" onClick={onSalir}>
        Salir
      </button>
    </div>
  )
}
