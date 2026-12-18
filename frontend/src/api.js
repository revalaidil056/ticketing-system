import axios from 'axios';

const api = axios.create({ baseURL: '/api' });
export const publicApi = axios.create({ baseURL: '/api/public' });

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('ticketing_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

export function getErrorMessage(error) {
  return error.response?.data?.message || 'Tidak dapat terhubung ke server. Coba lagi.';
}

export default api;
