
import axios from 'axios'

// Obtiene la URL de la API: variable de entorno o ruta relativa /api para AWS ALB / Nginx
const getBaseUrl = () => {
  return import.meta.env.VITE_API_URL || '/api'
}

const api = axios.create({
  baseURL: getBaseUrl(),
})

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token')
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status
    const errMsg = error.response?.data?.error || ''

    if (
      status === 401 ||
      (status === 403 &&
        (errMsg.includes('desactivad') ||
          errMsg.includes('deshabilitad')))
    ) {
      localStorage.removeItem('token')
      localStorage.removeItem('usuario')

      if (window.location.pathname !== '/login') {
        window.location.href = '/login'
      }
    }

    return Promise.reject(error)
  }
)

export default api
