import { http } from './http.js';

export async function fetchSupportedLanguages() {
  const { data } = await http.get('/users/languages');
  return data.data.languages;
}

export async function registerUser(payload) {
  const { data } = await http.post('/auth/register', payload);
  return data.data;
}

export async function loginUser(payload) {
  const { data } = await http.post('/auth/login', payload);
  return data.data;
}

export async function refreshSession() {
  const { data } = await http.post('/auth/refresh');
  return data.data;
}

export async function logoutUser() {
  await http.post('/auth/logout');
}

export async function fetchCurrentUser() {
  const { data } = await http.get('/auth/me');
  return data.data.user;
}
