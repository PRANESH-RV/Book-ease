import api from './api';

export async function getCategories(signal) {
  const response = await api.get('/services/categories/', { signal });
  return response.data;
}

export async function getServices(params = {}, signal) {
  const response = await api.get('/services/', { params, signal });
  return response.data;
}

export async function getServiceReviews(serviceId, page = 1, signal) {
  const response = await api.get(`/services/${serviceId}/reviews/`, {
    params: { page },
    signal,
  });
  return response.data;
}

export async function createServiceReview(serviceId, review) {
  const response = await api.post(`/services/${serviceId}/reviews/`, review);
  return response.data;
}

export async function getService(serviceId, signal) {
  const response = await api.get(`/services/${serviceId}/`, { signal });
  return response.data;
}
