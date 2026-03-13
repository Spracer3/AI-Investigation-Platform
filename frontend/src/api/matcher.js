import axios from "axios";

const API_URL = "http://localhost:5000/api";

const axiosInstance = axios.create({
  baseURL: API_URL,
  withCredentials: true,
});

/**
 * Checks if an Instagram profile exists via the backend proxy.
 * @param {string} username - The username to check.
 */
export const checkInstagramProfile = async (username) => {
  try {
    const response = await axiosInstance.get(`/matcher/check-ig/${username}`);
    return response.data;
  } catch (error) {
    console.error(`Error checking IG profile ${username}:`, error);
    return { exists: "unknown", username, error: error.message };
  }
};
