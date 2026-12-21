import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api';

export const TOKEN_KEY = 'reviewflow_token';

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    if (status === 401 && !window.location.pathname.startsWith('/login') && !window.location.pathname.startsWith('/register')) {
      localStorage.removeItem(TOKEN_KEY);
      window.dispatchEvent(new Event('reviewflow:unauthorized'));
    }
    return Promise.reject(error);
  }
);

export function extractErrorMessage(err, fallback = 'Something went wrong. Please try again.') {
  const data = err?.response?.data;
  if (data?.error?.message) return data.error.message;
  if (err?.message === 'Network Error') {
    return 'Unable to reach the ReviewFlow API server. Confirm the backend is running.';
  }
  return fallback;
}

export function extractErrorDetails(err) {
  const details = err?.response?.data?.error?.details;
  return Array.isArray(details) ? details : [];
}

export default api;
