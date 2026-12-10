import axiosClient from './axiosClient';

export const rentApi = {
  // Auth & Tenants
  getTenants: () => axiosClient.get('/auth/tenants/'),
  createTenant: (data) => axiosClient.post('/auth/tenants/', data),

  // Properties, Rooms, Leases, Bookings & Reviews
  getBuildings: () => axiosClient.get('/properties/buildings/'),
  createBuilding: (data) => axiosClient.post('/properties/buildings/', data),
  updateBuilding: (id, data) => axiosClient.patch(`/properties/buildings/${id}/`, data),
  getAreaDirectory: (params) => axiosClient.get('/properties/directory/', { params }),
  getUnits: (params) => axiosClient.get('/properties/units/', { params }),
  createUnit: (data) => axiosClient.post('/properties/units/', data),
  updateUnit: (id, data) => axiosClient.patch(`/properties/units/${id}/`, data),
  deleteUnit: (id) => axiosClient.delete(`/properties/units/${id}/`),
  getLeases: () => axiosClient.get('/properties/leases/'),
  createLease: (data) => axiosClient.post('/properties/leases/', data),
  vacateLease: (id) => axiosClient.post(`/properties/leases/${id}/vacate/`),
  getBookings: () => axiosClient.get('/properties/bookings/'),
  createBooking: (data) => axiosClient.post('/properties/bookings/', data),
  confirmBooking: (id) => axiosClient.post(`/properties/bookings/${id}/confirm/`),
  cancelBooking: (id) => axiosClient.post(`/properties/bookings/${id}/cancel/`),
  getReviews: (params) => axiosClient.get('/properties/reviews/', { params }),
  createReview: (data) => axiosClient.post('/properties/reviews/', data),

  // Billing & Invoices
  getLandlordSummary: () => axiosClient.get('/billing/landlord/summary/'),
  getLandlordLedger: () => axiosClient.get('/billing/landlord/ledger/'),
  getInvoices: () => axiosClient.get('/billing/invoices/'),
  generateMonthlyInvoices: () => axiosClient.post('/billing/landlord/invoices/generate-monthly/'),
  getPayments: () => axiosClient.get('/billing/payments/'),
  getTenantInvoices: () => axiosClient.get('/billing/tenant/invoices/'),
  getTenantTransactions: () => axiosClient.get('/billing/tenant/transactions/'),

  // M-Pesa Daraja & SMS Verification
  initiateStkPush: (payload) => axiosClient.post('/mpesa/stk-push/', payload),
  checkMpesaStatus: (checkoutRequestId) => axiosClient.get(`/mpesa/status/${checkoutRequestId}/`),
  getMpesaTransactions: (params) => axiosClient.get('/mpesa/transactions/', { params }),
  verifyMpesaSms: (payload) => axiosClient.post('/mpesa/verify-sms/', payload),
  bulkVerifyMpesaSms: (bulkText) => axiosClient.post('/mpesa/verify-sms/bulk/', { bulk_text: bulkText }),
  reconcileMpesaTransaction: (txId, invoiceId) =>
    axiosClient.post(`/mpesa/transactions/${txId}/reconcile/`, { invoice_id: invoiceId }),
  simulateC2BPayment: (payload) => axiosClient.post('/mpesa/c2b/simulate/', payload),
  registerC2BUrls: (payload) => axiosClient.post('/mpesa/c2b/register/', payload),

  // Notifications
  sendRentReminders: (payload) => axiosClient.post('/notifications/remind/', payload),
};
