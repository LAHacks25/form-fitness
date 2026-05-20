import { useEffect, useState } from "react";
import { Navigate, useLocation } from "react-router-dom";

type AuthState = "loading" | "authenticated" | "unauthenticated";

export function RequireAuth({ children }: { children: React.ReactNode }) {
  const [authState, setAuthState] = useState<AuthState>("loading");
  const location = useLocation();

  useEffect(() => {
    fetch("/api/auth/check_auth", { credentials: "include" })
      .then((r) => r.json())
      .then((data) => {
        setAuthState(data?.authenticated ? "authenticated" : "unauthenticated");
      })
      .catch(() => setAuthState("unauthenticated"));
  }, []);

  if (authState === "loading") {
    // Return null while probing — no flash of protected content before redirect.
    return null;
  }
  if (authState === "unauthenticated") {
    // `replace` is non-negotiable: pushing /login would let the back button
    // bounce the user back to the protected route in a redirect loop.
    return <Navigate to="/login" state={{ from: location }} replace />;
  }
  return <>{children}</>;
}

export default RequireAuth;
