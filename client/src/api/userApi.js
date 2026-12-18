import { http } from './http.js';

export async function updateMyProfile(payload) {
  const { data } = await http.patch('/users/me', payload);
  return data.data.user;
}

export async function searchUsers(query, limit = 15) {
  const { data } = await http.get('/users/search', {
    params: { q: query, limit },
  });
  return data.data.users;
}
