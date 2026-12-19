import axios from 'axios';

const axiosClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api',
  timeout: 15000
});

axiosClient.interceptors.request.use((config) => {
  const token = localStorage.getItem('safeticket_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

axiosClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      // Clear expired token if needed while avoiding redirect loops on login page
      if (window.location.pathname !== '/login') {
        localStorage.removeItem('safeticket_token');
        localStorage.removeItem('safeticket_user');
      }
    }
    return Promise.reject(error);
  }
);

export default axiosClient;
