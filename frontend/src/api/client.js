import axios from 'axios';

// One Axios instance for the whole app. The API address comes from .env.
const client = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:3000/api',
  timeout: 15000,
});

export const TOKEN_KEY = 'sbr_token';
export const USER_KEY = 'sbr_user';

// Attach Authorization: Bearer <token> to every request.
client.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// On a 401 clear the saved session and send the rider to /login.
client.interceptors.response.use(
  (res) => res,
  (err) => {
    const url = err.config?.url || '';
    const isAuthCall = url.includes('/auth/');
    if (err.response?.status === 401 && !isAuthCall) {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(USER_KEY);
      if (window.location.pathname !== '/login') window.location.assign('/login');
    }
    return Promise.reject(err);
  },
);

/** Turn any Axios error into a short message a rider can read. */
export function errorMessage(err) {
  if (!err.response) return 'You appear to be offline. This action needs internet.';
  return err.response.data?.error || `Something went wrong (${err.response.status}).`;
}

export default client;
