// Cliente de la API. El token JWT vive en sessionStorage: dura lo que la
// pestaña y no se comparte con otras pestañas.
const KEY = 'eduforest.sesion'

export function getSession() {
  try {
    const s = JSON.parse(sessionStorage.getItem(KEY))
    if (s && new Date(s.expira) > new Date()) return s
  } catch {
    /* sesión inválida o storage bloqueado */
  }
  return null
}

export function saveSession(s) {
  try {
    if (s) sessionStorage.setItem(KEY, JSON.stringify(s))
    else sessionStorage.removeItem(KEY)
  } catch {
    /* sin storage la sesión vive solo en memoria */
  }
}

export class ApiError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

export async function api(path, { method = 'GET', body } = {}) {
  const s = getSession()
  const headers = {}
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (s) headers.Authorization = `Bearer ${s.token}`
  let res
  try {
    res = await fetch(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) })
  } catch {
    throw new ApiError(0, 'No hay conexión con la API. Revisa que los contenedores estén arriba.')
  }
  const text = await res.text()
  let data = null
  try {
    data = text ? JSON.parse(text) : null
  } catch {
    data = null
  }
  if (res.status === 401 && path !== '/api/auth/login') {
    saveSession(null)
    window.dispatchEvent(new Event('eduforest:sesion-vencida'))
  }
  if (!res.ok) throw new ApiError(res.status, (data && data.error) || `Error ${res.status}`)
  return data
}

const nf = new Intl.NumberFormat('es-PE')
export const fmt = (n) => (n === null || n === undefined || Number.isNaN(n) ? '–' : nf.format(n))
export const pct = (v, d = 1) => `${(v * 100).toFixed(d)}%`
export const fecha = (s) =>
  s ? new Date(s).toLocaleString('es-PE', { dateStyle: 'short', timeStyle: 'medium' }) : '–'

// Hora corta en formato de 24 horas, para listas de eventos.
export const hora = (iso) =>
  new Date(iso).toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })
