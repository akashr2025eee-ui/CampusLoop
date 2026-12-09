import axios from "axios";

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || (import.meta.env.PROD ? "/api" : "http://localhost:5000/api")
});
api.interceptors.request.use((config) => {
  const token = localStorage.getItem("campusloop-token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

export function getError(error) {
  return error.response?.data?.message || error.message || "Something went wrong";
}

export async function uploadFile(file) {
  const form = new FormData();
  form.append("file", file);
  const { data } = await api.post("/uploads", form);
  return data.url;
}
