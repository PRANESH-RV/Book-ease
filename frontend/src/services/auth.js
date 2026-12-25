import api, { refreshAccessToken } from './api';

async function prepareCsrf() {
  await api.get('/auth/csrf/');
}

export async function registerCustomer(payload) {
  await prepareCsrf();
  const response = await api.post('/auth/register/', payload);
  return response.data;
}

export async function login(payload) {
  await prepareCsrf();
  const response = await api.post('/auth/login/', payload);
  return response.data;
}

export async function refreshSession() {
  return { access: await refreshAccessToken() };
}

export async function logout() {
  await prepareCsrf();
  return api.post('/auth/logout/');
}

export async function getProfile() {
  const response = await api.get('/auth/me/');
  return response.data;
}

export async function updateProfile(payload) {
  const response = await api.patch('/auth/me/', payload);
  return response.data;
}

export async function changePassword(payload) {
  await prepareCsrf();
  const response = await api.post('/auth/password/change/', payload);
  return response.data;
}

export async function requestPasswordReset(email) {
  await prepareCsrf();
  const response = await api.post('/auth/password/reset/', { email });
  return response.data;
}

export async function confirmPasswordReset(payload) {
  await prepareCsrf();
  const response = await api.post('/auth/password/reset/confirm/', payload);
  return response.data;
}
