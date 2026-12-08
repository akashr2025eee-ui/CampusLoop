import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { api } from "../services/api";

const AuthContext = createContext(null);
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!localStorage.getItem("campusloop-token")) { setLoading(false); return; }
    api.get("/auth/me").then(({ data }) => setUser(data.user)).catch(() => localStorage.removeItem("campusloop-token")).finally(() => setLoading(false));
  }, []);

  const value = useMemo(() => ({
    user, loading,
    async login(credentials) {
      const { data } = await api.post("/auth/login", credentials);
      localStorage.setItem("campusloop-token", data.token);
      setUser(data.user);
      return data.user;
    },
    async register(values) {
      const { data } = await api.post("/auth/register", values);
      localStorage.setItem("campusloop-token", data.token);
      setUser(data.user);
      return data.user;
    },
    async logout() {
      try { await api.post("/auth/logout"); } finally {
        localStorage.removeItem("campusloop-token");
        setUser(null);
      }
    },
    async updateProfile(values) {
      const { data } = await api.patch("/auth/profile", values);
      setUser(data.user);
      return data.user;
    }
  }), [user, loading]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
export const useAuth = () => useContext(AuthContext);
