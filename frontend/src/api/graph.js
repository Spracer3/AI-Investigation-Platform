import axios from "axios";

const API_BASE = "http://localhost:5000/api";

const api = axios.create({
  baseURL: API_BASE,
  withCredentials: true,
});

export const getCaseGraph = (caseId) => 
  api.get(`/cases/${caseId}/graph`).then((res) => res.data);

export const suggestLinks = (caseId) =>
  api.post(`/cases/${caseId}/graph/suggest`).then((res) => res.data);

export const applySuggestedLink = (caseId, data) =>
  api.post(`/cases/${caseId}/graph/suggest/apply`, data).then((res) => res.data);

export const findHiddenConnections = (caseId, startId, maxHops = 4) =>
  api.post(`/cases/${caseId}/graph/hidden-connections`, { startId, maxHops }).then((res) => res.data);

export const askGraph = (caseId, question) =>
  api.post(`/cases/${caseId}/graph/ask`, { question }).then((res) => res.data);

export const getGraphStatus = (caseId) =>
  api.get(`/cases/${caseId}/graph/status`).then((res) => res.data);

export const suggestNextSteps = (caseId) =>
  api.post(`/cases/${caseId}/graph/next-steps`).then((res) => res.data);
