import { useState } from 'react'
import { api } from '../api.js'
import { Logo } from '../components/ui.jsx'

// El formulario imita la etiqueta de la carátula de un cuaderno.
export default function Login({ onLogin }) {
  const [usuario, setUsuario] = useState('')
  const [clave, setClave] = useState('')
  const [error, setError] = useState('')
  const [enviando, setEnviando] = useState(false)

  const enviar = async (e) => {
    e.preventDefault()
    setError('')
    setEnviando(true)
    try {
      const s = await api('/api/auth/login', { method: 'POST', body: { usuario, clave } })
      onLogin(s)
    } catch (err) {
      setError(err.status === 429 ? 'Demasiados intentos. Espera un minuto y vuelve a probar.' : err.message)
    } finally {
      setEnviando(false)
    }
  }

  return (
    <div className="hoja login">
      <div className="pagina">
        <section className="login-texto">
          <div className="logo">
            <Logo ancho={46} />
            <span style={{ fontSize: 30 }}>EduForest</span>
          </div>
          <h1 className="titulo" style={{ maxWidth: '14ch' }}>
            Llegar a tiempo a quien podría dejar el colegio.
          </h1>
          <p style={{ fontSize: 20, maxWidth: '32em' }}>
            Un bosque de árboles de decisión, entrenado en 4 nodos con los datos abiertos del SIAGIE, ordena los{' '}
            <mark className="resaltado">colegios del país</mark> según cuántos alumnos en riesgo se espera encontrar.
          </p>
          <dl className="cifras" style={{ maxWidth: 640 }}>
            <div>
              <dt>Registros 2021 a 2024</dt>
              <dd>2.2 millones</dd>
            </div>
            <div>
              <dt>Colegios en 2024</dt>
              <dd>48,013</dd>
            </div>
            <div>
              <dt>Nodos del clúster</dt>
              <dd>4</dd>
            </div>
          </dl>
        </section>

        <form className="caratula" onSubmit={enviar}>
          <div className="encabezado-h2">
            <h2>Ingreso</h2>
            <span className="chico tenue">UGEL y equipo técnico</span>
          </div>
          <label>
            Usuario:
            <input type="text" value={usuario} onChange={(e) => setUsuario(e.target.value)} autoComplete="username" autoFocus required />
          </label>
          <label>
            Clave:
            <input type="password" value={clave} onChange={(e) => setClave(e.target.value)} autoComplete="current-password" required />
          </label>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <button className="boton" disabled={enviando}>
            {enviando ? 'Entrando…' : 'Entrar'}
          </button>
          <p className="chico tenue">
            La sesión se borra al cerrar la pestaña. Después de 10 intentos fallidos en un minuto hay que esperar para probar otra vez.
          </p>
        </form>
      </div>
    </div>
  )
}
