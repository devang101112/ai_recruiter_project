import { Navigate } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";

export default function ProtectedRoute({ children }: { children: JSX.Element }) {
  const { user } = useAuth();
  const hasToken = !!localStorage.getItem("arp_token");
  if (!user && !hasToken) return <Navigate to="/login" replace />;
  return children;
}
