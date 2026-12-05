import axios from 'axios';

const defaultBase = `${window.location.protocol}//${window.location.hostname}:5000/api`;

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || defaultBase,
  withCredentials: true,
  timeout: 15000,
});

// Attach token from sessionStorage on every request
api.interceptors.request.use((config) => {
  const token = sessionStorage.getItem('sfr_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  res => res,
  err => {
    if (err.response?.status === 401 && window.location.pathname !== '/login') {
      sessionStorage.removeItem('sfr_token');
      window.location.href = '/login';
    }
    return Promise.reject(err);
  }
);

export default api;

// Auth
export const authApi = {
  register: (data) => api.post('/auth/register', data),
  login: (data) => api.post('/auth/login', data),
  logout: () => api.post('/auth/logout'),
  me: () => api.get('/auth/me'),
  updateProfile: (data) => api.patch('/auth/profile', data),
  changePassword: (data) => api.patch('/auth/change-password', data),
};

// Donations
export const donationApi = {
  list: (params) => api.get('/donations', { params }),
  getOne: (id) => api.get(`/donations/${id}`),
  create: (formData) => api.post('/donations', formData, { headers: { 'Content-Type': 'multipart/form-data' } }),
  update: (id, data) => api.patch(`/donations/${id}`, data),
  changeStatus: (id, data) => api.patch(`/donations/${id}/status`, data),
  delete: (id) => api.delete(`/donations/${id}`),
  myDonations: (params) => api.get('/donations/my', { params }),
};

// Claims
export const claimApi = {
  create: (data) => api.post('/claims', data),
  myClaims: (params) => api.get('/claims/my', { params }),
  forDonation: (donationId) => api.get(`/claims/donation/${donationId}`),
  respond: (claimId, data) => api.patch(`/claims/${claimId}/respond`, data),
  cancel: (claimId) => api.patch(`/claims/${claimId}/cancel`),
};

// Volunteers
export const volunteerApi = {
  getTasks: (params) => api.get('/volunteers/tasks', { params }),
  acceptTask: (donationId) => api.post('/volunteers/tasks/accept', { donationId }),
  getAssignments: (params) => api.get('/volunteers/assignments', { params }),
  getAssignmentByDonation: (donationId) => api.get(`/volunteers/assignments/by-donation/${donationId}`),
  getAssignmentByClaim: (claimId) => api.get(`/volunteers/assignments/by-claim/${claimId}`),
  getQR: (assignmentId) => api.get(`/volunteers/assignments/${assignmentId}/qr`),
  verifyPickup: (assignmentId, token) => api.post(`/volunteers/assignments/${assignmentId}/verify-pickup`, { token }),
  donorVerifyPickup: (assignmentId, token) => api.post(`/volunteers/assignments/${assignmentId}/donor-verify-pickup`, { token }),
  verifyDelivery: (assignmentId, code) => api.post(`/volunteers/assignments/${assignmentId}/verify-delivery`, { code }),
  updateLocation: (assignmentId, lat, lng) => api.post(`/volunteers/assignments/${assignmentId}/update-location`, { lat, lng }),
  track: (assignmentId) => api.get(`/volunteers/assignments/${assignmentId}/track`),
  payFee: (assignmentId, amount, note) => api.post(`/volunteers/assignments/${assignmentId}/pay-fee`, { amount, note }),
};

// Notifications
export const notificationApi = {
  list: (params) => api.get('/notifications', { params }),
  markRead: (id) => api.patch(`/notifications/${id}/read`),
  markAllRead: () => api.patch('/notifications/read-all'),
};

// Matching
export const matchingApi = {
  forNgo: (params) => api.get('/matching/for-ngo', { params }),
  forDonation: (donationId) => api.get(`/matching/for-donation/${donationId}`),
};

// Analytics
export const analyticsApi = {
  overview: () => api.get('/analytics/overview'),
  trends: (params) => api.get('/analytics/trends', { params }),
  exportCsv: (params) => api.get('/analytics/export/csv', { params, responseType: 'blob' }),
  donorInsights: () => api.get('/analytics/donor-insights'),
};

// Requirements
export const requirementApi = {
  list: () => api.get('/requirements'),
  create: (data) => api.post('/requirements', data),
  update: (id, data) => api.patch(`/requirements/${id}`, data),
  delete: (id) => api.delete(`/requirements/${id}`),
};

// Admin
export const adminApi = {
  getUsers: (params) => api.get('/admin/users', { params }),
  toggleUser: (userId) => api.patch(`/admin/users/${userId}/toggle-status`),
  pendingVerifications: () => api.get('/admin/verifications/pending'),
  verifyOrg: (userId, data) => api.patch(`/admin/verifications/${userId}`, data),
  flagDonation: (donationId, reason) => api.patch(`/admin/donations/${donationId}/flag`, { reason }),
  getReports: (params) => api.get('/admin/reports', { params }),
  resolveReport: (reportId, data) => api.patch(`/admin/reports/${reportId}/resolve`, data),
  getAuditLogs: (params) => api.get('/admin/audit-logs', { params }),
};

// Reports
export const reportApi = {
  create: (data) => api.post('/reports', data),
  myReports: () => api.get('/reports/my'),
};
