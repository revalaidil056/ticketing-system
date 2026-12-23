import axios from 'axios';

const api = axios.create({ baseURL: '/api' });
export const publicApi = axios.create({ baseURL: '/api/public' });

export function getPublicAttachmentUrl(attachmentId, ticket, code, download = false) {
  const params = { ticket, code };
  if (download) params.download = '1';
  return publicApi.getUri({
    url: `/tickets/attachments/${encodeURIComponent(attachmentId)}`,
    params
  });
}

export function postPublicTicketComment(payload) {
  return publicApi.post('/tickets/comments', payload);
}

export function confirmPublicTicket(payload) {
  return publicApi.post('/tickets/confirm', payload);
}

export function submitPublicTicket(formData, followUp) {
  if (followUp?.parent_ticket_number && followUp?.parent_tracking_code) {
    formData.append('parent_ticket_number', followUp.parent_ticket_number);
    formData.append('parent_tracking_code', followUp.parent_tracking_code);
  }
  return publicApi.post('/tickets', formData);
}

export function getMyPasswordChangeRequest() {
  return api.get('/password-requests/me');
}

export function createPasswordChangeRequest(payload) {
  return api.post('/password-requests', payload);
}

export function getPasswordChangeRequests(params = {}) {
  return api.get('/password-requests', { params });
}

export function reviewPasswordChangeRequest(id, action, payload = {}) {
  return api.post(`/password-requests/${encodeURIComponent(id)}/${action}`, payload);
}

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('ticketing_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

export function getErrorMessage(error) {
  return error.response?.data?.message || 'Tidak dapat terhubung ke server. Coba lagi.';
}

export default api;
