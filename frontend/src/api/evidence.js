import axios from "axios";

const API_URL = "http://localhost:5000/api";

const axiosInstance = axios.create({
  baseURL: API_URL,
  withCredentials: true,
});

export const getEvidence = async (caseId, filters = {}) => {
  const { type, tags, search, page = 1, limit = 20 } = filters;

  const params = new URLSearchParams();
  if (type && type !== "all") params.append("type", type);
  if (tags && tags.length > 0)
    params.append("tags", tags.map((t) => t.toLowerCase()).join(","));
  if (search) params.append("search", search);
  params.append("page", page);
  params.append("limit", limit);

  const response = await axiosInstance.get(
    `/evidence/${caseId}/evidence?${params.toString()}`
  );
  return response.data;
};

export const getEvidenceById = async (id) => {
  const response = await axiosInstance.get(`/evidence/item/${id}`);
  return response.data;
};

export const createEvidence = async (caseId, data, onUploadProgress) => {
  const isFormData = data instanceof FormData;
  const response = await axiosInstance.post(
    `/evidence/${caseId}/evidence`,
    data,
    {
      headers: isFormData ? { "Content-Type": "multipart/form-data" } : { "Content-Type": "application/json" },
      timeout: 60000,
      onUploadProgress,
    }
  );
  return response.data;
};

export const updateEvidence = async (id, updates) => {
  const response = await axiosInstance.put(`/evidence/${id}`, updates);
  return response.data;
};

export const deleteEvidence = async (id) => {
  const response = await axiosInstance.delete(`/evidence/${id}`);
  return response.data;
};

export const getEvidenceTags = async (caseId) => {
  const response = await axiosInstance.get(`/evidence/${caseId}/tags`);
  return response.data;
};

