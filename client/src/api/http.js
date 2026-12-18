import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api/v1';

export const http = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

let tokenGetter = () => null;
let sessionUpdater = () => {};
let sessionClearer = () => {};
let refreshPromise = null;

/**
 * Connects the HTTP client to the auth store without creating circular imports.
 */
export function configureHttpAuth({ getAccessToken, onSessionRefreshed, onSessionExpired }) {
  tokenGetter = getAccessToken;
  sessionUpdater = onSessionRefreshed;
  sessionClearer = onSessionExpired;
}

http.interceptors.request.use((config) => {
  const token = tokenGetter();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

http.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    const status = error.response?.status;
    const requestUrl = originalRequest?.url || '';

    const isAuthRoute =
      requestUrl.includes('/auth/login') ||
      requestUrl.includes('/auth/register') ||
      requestUrl.includes('/auth/refresh');

    if (status === 401 && !originalRequest?._retry && !isAuthRoute) {
      originalRequest._retry = true;

      try {
        if (!refreshPromise) {
          refreshPromise = http
            .post('/auth/refresh')
            .then((res) => res.data.data)
            .finally(() => {
              refreshPromise = null;
            });
        }

        const refreshed = await refreshPromise;
        sessionUpdater(refreshed.user, refreshed.accessToken);
        originalRequest.headers.Authorization = `Bearer ${refreshed.accessToken}`;
        return http(originalRequest);
      } catch (refreshError) {
        sessionClearer();
        return Promise.reject(refreshError);
      }
    }

    return Promise.reject(error);
  }
);
