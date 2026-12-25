import api from './api';

export async function getBookingAvailability(params, signal) {
  const response = await api.get('/bookings/availability/', { params, signal });
  return response.data;
}

export async function getMyBookings(signal) {
  const response = await api.get('/bookings/', { signal });
  return response.data;
}

export async function createBooking(details) {
  const response = await api.post('/bookings/', details);
  return response.data;
}

export async function cancelBooking(bookingId) {
  const response = await api.post(`/bookings/${bookingId}/cancel/`);
  return response.data;
}
