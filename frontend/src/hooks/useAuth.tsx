import { createContext, useContext, useState, ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../api/client";

interface AuthUser {
  id: string;
  email: string;
  full_name: string;
  role: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, fullName: string, password: string) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(() => {
    const raw = localStorage.getItem("arp_user");
    return raw ? JSON.parse(raw) : null;
  });
  const navigate = useNavigate();

  const persist = (token: string, u: AuthUser) => {
    localStorage.setItem("arp_token", token);
    localStorage.setItem("arp_user", JSON.stringify(u));
    setUser(u);
  };

  const login = async (email: string, password: string) => {
    const res = await api.login({ email, password });
    persist(res.data.access_token, res.data.user);
    navigate("/dashboard");
  };

  const register = async (email: string, fullName: string, password: string) => {
    const res = await api.register({ email, full_name: fullName, password });
    persist(res.data.access_token, res.data.user);
    navigate("/dashboard");
  };

  const logout = () => {
    localStorage.removeItem("arp_token");
    localStorage.removeItem("arp_user");
    setUser(null);
    navigate("/login");
  };

  return <AuthContext.Provider value={{ user, login, register, logout }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
