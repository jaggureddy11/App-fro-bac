// goTABb — API Service Layer
// Handles all HTTP calls to the backend

const API_BASE = 'http://localhost:3001/api/v1';

// ── Token Management ──────────────────────────────────────────────────────────
const Auth = {
  getToken: () => localStorage.getItem('gotabb_access_token'),
  getRefresh: () => localStorage.getItem('gotabb_refresh_token'),
  setTokens: (access, refresh) => {
    localStorage.setItem('gotabb_access_token', access);
    localStorage.setItem('gotabb_refresh_token', refresh);
  },
  setUser: (user) => localStorage.setItem('gotabb_user', JSON.stringify(user)),
  getUser: () => JSON.parse(localStorage.getItem('gotabb_user') || 'null'),
  clear: () => {
    localStorage.removeItem('gotabb_access_token');
    localStorage.removeItem('gotabb_refresh_token');
    localStorage.removeItem('gotabb_user');
  },
  isLoggedIn: () => !!localStorage.getItem('gotabb_access_token'),
};

// ── Base fetch with auto auth header ─────────────────────────────────────────
async function apiFetch(path, options = {}) {
  const token = Auth.getToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(token && { Authorization: `Bearer ${token}` }),
    ...options.headers,
  };

  let res = await fetch(`${API_BASE}${path}`, { ...options, headers });

  // Auto-refresh if token expired
  if (res.status === 401) {
    const refresh = Auth.getRefresh();
    if (refresh) {
      const refreshRes = await fetch(`${API_BASE}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: refresh }),
      });
      if (refreshRes.ok) {
        const data = await refreshRes.json();
        Auth.setTokens(data.data.accessToken, data.data.refreshToken);
        headers.Authorization = `Bearer ${data.data.accessToken}`;
        res = await fetch(`${API_BASE}${path}`, { ...options, headers });
      } else {
        Auth.clear();
        window.location.reload();
        return;
      }
    }
  }

  const json = await res.json();
  if (!json.success) throw new Error(json.message || 'Request failed');
  return json.data;
}

// ── AUTH ──────────────────────────────────────────────────────────────────────
const AuthAPI = {
  sendOTP: (phone) =>
    apiFetch('/auth/send-otp', {
      method: 'POST',
      body: JSON.stringify({ phone }),
    }),

  verifyOTP: async (phone, otp) => {
    const data = await apiFetch('/auth/verify-otp', {
      method: 'POST',
      body: JSON.stringify({ phone, otp }),
    });
    Auth.setTokens(data.accessToken, data.refreshToken);
    Auth.setUser(data.user);
    return data;
  },

  logout: async () => {
    try { await apiFetch('/auth/logout', { method: 'POST' }); } catch {}
    Auth.clear();
  },

  me: () => apiFetch('/auth/me'),
};

// ── USERS ─────────────────────────────────────────────────────────────────────
const UsersAPI = {
  getProfile: () => apiFetch('/users/profile'),

  updateProfile: (data) =>
    apiFetch('/users/profile', { method: 'PUT', body: JSON.stringify(data) }),

  switchRole: (role) =>
    apiFetch('/users/role', { method: 'POST', body: JSON.stringify({ role }) }),

  saveBankDetails: (data) =>
    apiFetch('/users/bank-details', { method: 'POST', body: JSON.stringify(data) }),

  getBankDetails: () => apiFetch('/users/bank-details'),

  submitAadhaar: (aadhaarNumber) =>
    apiFetch('/users/dude/verify', {
      method: 'POST',
      body: JSON.stringify({ aadhaarNumber }),
    }),

  saveFCMToken: (token) =>
    apiFetch('/users/fcm-token', { method: 'POST', body: JSON.stringify({ token }) }),

  getNotifications: () => apiFetch('/users/notifications'),

  markAllRead: () =>
    apiFetch('/users/notifications/read-all', { method: 'POST' }),
};

// ── PROPERTIES ────────────────────────────────────────────────────────────────
const PropertiesAPI = {
  search: (lat, lng, params = {}) => {
    const query = new URLSearchParams({ lat, lng, ...params }).toString();
    return apiFetch(`/properties?${query}`);
  },

  getById: (id) => apiFetch(`/properties/${id}`),

  getSaved: () => apiFetch('/properties/saved'),

  toggleSave: (id) =>
    apiFetch(`/properties/${id}/save`, { method: 'POST' }),

  submitReport: (id, data) =>
    apiFetch(`/properties/${id}/report`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),
};

// ── BOUNTIES ──────────────────────────────────────────────────────────────────
const BountiesAPI = {
  getAll: (page = 1) => apiFetch(`/bounties?page=${page}`),

  getById: (id) => apiFetch(`/bounties/${id}`),

  create: (data) =>
    apiFetch('/bounties', { method: 'POST', body: JSON.stringify(data) }),

  updateStatus: (id, status) =>
    apiFetch(`/bounties/${id}/status`, {
      method: 'PUT',
      body: JSON.stringify({ status }),
    }),

  release: (id) =>
    apiFetch(`/bounties/${id}/release`, { method: 'POST' }),

  dispute: (id, reason) =>
    apiFetch(`/bounties/${id}/dispute`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),

  review: (id, rating, comment) =>
    apiFetch(`/bounties/${id}/review`, {
      method: 'POST',
      body: JSON.stringify({ rating, comment }),
    }),
};

// ── PAYMENTS ──────────────────────────────────────────────────────────────────
const PaymentsAPI = {
  getHistory: () => apiFetch('/payments/history'),
  getBalance: () => apiFetch('/payments/balance'),
};

// ── Razorpay Checkout Helper ──────────────────────────────────────────────────
async function openRazorpayCheckout(bountyData) {
  // 1. Create bounty + get Razorpay order from backend
  const result = await BountiesAPI.create(bountyData);
  const { payment, bounty } = result;

  return new Promise((resolve, reject) => {
    const options = {
      key: payment.keyId,
      amount: payment.amount,
      currency: payment.currency,
      name: 'goTABb',
      description: `Bounty — ${bountyData.area}`,
      order_id: payment.orderId,
      handler: (response) => {
        // Payment captured — backend webhook will set bounty to OPEN
        resolve({ bounty, payment: response });
      },
      prefill: {
        contact: Auth.getUser()?.phone,
      },
      theme: { color: '#0F6E56' },
      modal: {
        ondismiss: () => reject(new Error('Payment cancelled')),
      },
    };

    const rzp = new window.Razorpay(options);
    rzp.open();
  });
}

// Export everything to window for use in app.js
window.GoTABb = {
  Auth,
  AuthAPI,
  UsersAPI,
  PropertiesAPI,
  BountiesAPI,
  PaymentsAPI,
  openRazorpayCheckout,
};
