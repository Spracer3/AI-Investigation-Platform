import axios from "axios";

const API_BASE = "http://localhost:5000/api";

export const caseAPI = {
  createCase: async (data) => {
    const response = await axios.post(`${API_BASE}/cases`, data, {
      withCredentials: true,
    });
    return response.data;
  },

  getCases: async () => {
    const response = await axios.get(`${API_BASE}/cases`, {
      withCredentials: true,
    });
    return response.data;
  },

  getCase: async (id) => {
    const response = await axios.get(`${API_BASE}/cases/${id}`, {
      withCredentials: true,
    });
    return response.data;
  },

  updateCase: async (id, data) => {
    const response = await axios.put(`${API_BASE}/cases/${id}`, data, {
      withCredentials: true,
    });
    return response.data;
  },

  addMember: async (id, email) => {
    const response = await axios.post(
      `${API_BASE}/cases/${id}/members`,
      { email },
      { withCredentials: true }
    );
    return response.data;
  },

  toggleArchiveCase: async (id) => {
    const response = await axios.post(
      `${API_BASE}/cases/${id}/toggle-archive`,
      {},
      { withCredentials: true }
    );
    return response.data;
  },

  analyzeCase: async (id) => {
    const response = await axios.post(
      `${API_BASE}/cases/${id}/analyze`,
      {},
      { withCredentials: true }
    );
    return response.data;
  },

  syncUser: async (email, displayName) => {
    const response = await axios.post(
      `${API_BASE}/user/sync`,
      { email, displayName },
      { withCredentials: true }
    );
    return response.data;
  },
};
