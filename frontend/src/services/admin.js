import api from './api';

const adminPath = '/admin/';

function pageQuery({ limit = 25, offset = 0, ...filters } = {}) {
  return Object.fromEntries(
    Object.entries({ limit, offset, ...filters })
      .filter(([, value]) => value !== '' && value !== null && value !== undefined),
  );
}

export async function getAdminOverview() {
  const response = await api.get(`${adminPath}overview/`);
  return response.data;
}

export async function getAdminCategories(params) {
  const response = await api.get(`${adminPath}categories/`, { params: pageQuery(params) });
  return response.data;
}

export async function createAdminCategory(payload) {
  const response = await api.post(`${adminPath}categories/`, payload);
  return response.data;
}

export async function updateAdminCategory(id, payload) {
  const response = await api.patch(`${adminPath}categories/${id}/`, payload);
  return response.data;
}

export async function deleteAdminCategory(id) {
  await api.delete(`${adminPath}categories/${id}/`);
}

export async function getAdminServices(params) {
  const response = await api.get(`${adminPath}services/`, { params: pageQuery(params) });
  return response.data;
}

export async function createAdminService(payload) {
  const response = await api.post(`${adminPath}services/`, payload);
  return response.data;
}

export async function updateAdminService(id, payload) {
  const response = await api.patch(`${adminPath}services/${id}/`, payload);
  return response.data;
}

export async function deleteAdminService(id) {
  await api.delete(`${adminPath}services/${id}/`);
}

export async function uploadAdminServiceImage(serviceId, file, altText = '') {
  const form = new FormData();
  form.append('image', file);
  form.append('alt_text', altText || file.name);
  const response = await api.post(`${adminPath}services/${serviceId}/images/`, form, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return response.data;
}

export async function deleteAdminServiceImage(serviceId, imageId) {
  await api.delete(`${adminPath}services/${serviceId}/images/${imageId}/`);
}

export async function getAdminBookings(params) {
  const response = await api.get(`${adminPath}bookings/`, { params: pageQuery(params) });
  return response.data;
}

export async function updateAdminBooking(id, action) {
  const response = await api.post(`${adminPath}bookings/${id}/action/`, { action });
  return response.data;
}

export async function getAdminUsers(params) {
  const response = await api.get(`${adminPath}users/`, { params: pageQuery(params) });
  return response.data;
}

export async function updateAdminUserStatus(id, active) {
  const response = await api.post(`${adminPath}users/${id}/status/`, { active });
  return response.data;
}
