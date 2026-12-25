import axios from 'axios';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api',
  timeout: 15000,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

let accessToken = null;
let refreshPromise = null;

export function setAccessToken(token) {
  accessToken = token;
}

function readCookie(name) {
  if (typeof document === 'undefined') {
    return null;
  }
  const cookie = document.cookie
    .split('; ')
    .find((item) => item.startsWith(`${name}=`));
  return cookie ? decodeURIComponent(cookie.split('=').slice(1).join('=')) : null;
}

function csrfHeaders() {
  const token = readCookie('csrftoken');
  return token ? { 'X-CSRFToken': token } : {};
}

function isAuthEndpoint(url = '') {
  return url.includes('/auth/login/')
    || url.includes('/auth/register/')
    || url.includes('/auth/token/refresh/');
}

async function requestNewAccessToken() {
  if (!refreshPromise) {
    const authBaseUrl = `${api.defaults.baseURL.replace(/\/$/, '')}/auth`;
    refreshPromise = axios
      .get(`${authBaseUrl}/csrf/`, {
        withCredentials: true,
        timeout: api.defaults.timeout,
      })
      .then(() => axios.post(
        `${authBaseUrl}/token/refresh/`,
        {},
        {
          withCredentials: true,
          headers: csrfHeaders(),
          timeout: api.defaults.timeout,
        },
      ))
      .then((response) => {
        setAccessToken(response.data.access);
        return response.data.access;
      })
      .catch((error) => {
        if ([400, 401].includes(error.response?.status)) {
          setAccessToken(null);
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new Event('bookease:auth-expired'));
          }
        }
        throw error;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

export async function refreshAccessToken() {
  return requestNewAccessToken();
}

api.interceptors.request.use((config) => {
  const method = (config.method || 'get').toLowerCase();
  if (['post', 'put', 'patch', 'delete'].includes(method)) {
    config.headers = config.headers || {};
    Object.assign(config.headers, csrfHeaders());
  }
  if (accessToken) {
    config.headers = config.headers || {};
    config.headers.Authorization = `Bearer ${accessToken}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const config = error.config;
    if (
      error.response?.status !== 401
      || !config
      || config._retry
      || isAuthEndpoint(config.url)
    ) {
      return Promise.reject(error);
    }

    config._retry = true;
    try {
      await requestNewAccessToken();
      return api(config);
    } catch {
      return Promise.reject(error);
    }
  },
);

export default api;
