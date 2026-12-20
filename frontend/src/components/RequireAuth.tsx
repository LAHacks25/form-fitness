import { useEffect, useState } from "react";
import { Navigate, useLocation } from "react-router-dom";

import { useAuth } from "@/contexts/AuthContext";

type FallbackAuthState = "loading" | "authenticated" | "unauthenticated";

function useOptionalAuth() {
  try {
    return useAuth();
  } catch {
    return null;
  }
}

export function RequireAuth({ children }: { children: React.ReactNode }) {
  const auth = useOptionalAuth();
  const [fallbackState, setFallbackState] =
    useState<FallbackAuthState>("loading");
  const location = useLocation();

  useEffect(() => {
    // When wrapped in AuthProvider, rely directly on AuthContext with zero refetch flash.
    if (auth !== null) return;

    let cancelled = false;
    fetch("/api/auth/check_auth", { credentials: "include" })
      .then((r) => r.json())
      .then((data) => {
        if (!cancelled) {
          setFallbackState(
            data?.authenticated ? "authenticated" : "unauthenticated"
          );
        }
      })
      .catch(() => {
        if (!cancelled) {
          setFallbackState("unauthenticated");
        }
      });

    return () => {
      cancelled = true;
    };
  }, [auth]);

  const isLoading = auth !== null ? auth.loading : fallbackState === "loading";
  const isAuthenticated =
    auth !== null ? auth.authenticated : fallbackState === "authenticated";

  if (isLoading) {
    // Return null while probing — no flash of protected content before redirect.
    return null;
  }

  if (!isAuthenticated) {
    // `replace` is non-negotiable: pushing /login would let the back button
    // bounce the user back to the protected route in a redirect loop.
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return <>{children}</>;
}

export default RequireAuth;
