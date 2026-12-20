import { Navigate, Route, Routes } from "react-router-dom";

import Home from "./pages/home";
import Dashboard from "./pages/dashboard";
import Login from "./pages/login";
import WorkoutLogger from "./pages/workoutlogger/workoutlogger";
import Signup from "./pages/signup";
import Profile from "./pages/profile";
import { RequireAuth } from "./components/RequireAuth";
import { AppShell } from "./components/layout/AppShell";
import { PageTransition } from "./components/layout/PageTransition";

function App() {
  return (
    <Routes>
      {/* Public routes — outside the persistent sidebar shell */}
      <Route
        path="/"
        element={
          <PageTransition>
            <Home />
          </PageTransition>
        }
      />
      <Route
        path="/login"
        element={
          <PageTransition>
            <Login />
          </PageTransition>
        }
      />
      <Route
        path="/signup"
        element={
          <PageTransition>
            <Signup />
          </PageTransition>
        }
      />

      {/* Authenticated routes — single persistent RequireAuth + AppShell layout */}
      <Route
        element={
          <RequireAuth>
            <AppShell />
          </RequireAuth>
        }
      >
        <Route
          path="/dashboard"
          element={
            <PageTransition>
              <Dashboard />
            </PageTransition>
          }
        />
        <Route
          path="/workouttracker"
          element={
            <PageTransition>
              <WorkoutLogger />
            </PageTransition>
          }
        />
        <Route
          path="/profile"
          element={
            <PageTransition>
              <Profile />
            </PageTransition>
          }
        />
      </Route>

      {/* Catch-all fallback */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default App;
