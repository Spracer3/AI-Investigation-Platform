import axios from "axios";

const API_BASE = "http://localhost:5000/api";

const api = axios.create({
  baseURL: API_BASE,
  withCredentials: true,
});

export const getTimeline = (caseId) =>
  api.get(`/cases/${caseId}/timeline`).then((res) => res.data);

export const createEvent = (caseId, data) =>
  api.post(`/cases/${caseId}/timeline`, data).then((res) => res.data);

export const updateEvent = (caseId, eventId, data) =>
  api.put(`/cases/${caseId}/timeline/${eventId}`, data).then((res) => res.data);

export const deleteEvent = (caseId, eventId) =>
  api.delete(`/cases/${caseId}/timeline/${eventId}`).then((res) => res.data);

export const autoGenerateEvents = (caseId) =>
  api.post(`/cases/${caseId}/timeline/auto-generate`).then((res) => res.data);
