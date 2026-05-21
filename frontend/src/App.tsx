import { Route, Routes, useLocation } from "react-router-dom";
import { AnimatePresence } from "framer-motion";

import Home from "./pages/home";
import Dashboard from "./pages/dashboard";
import Login from "./pages/login";
import WorkoutLogger from "./pages/workoutlogger/workoutlogger";
import Signup from "./pages/signup";
import Profile from "./pages/profile";
import { RequireAuth } from "./components/RequireAuth";
import { AppShell } from "./components/layout/AppShell";
import { PageTransition } from "./components/layout/PageTransition";
import { CoachBlazeFab } from "./components/chat/CoachBlazeFab";

function App() {
  const location = useLocation();

  return (
    <AnimatePresence mode="wait">
      <Routes location={location} key={location.pathname}>
        {/* Public routes — outside the sidebar shell */}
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

        {/* Authenticated routes — inside the sidebar shell (RequireAuth is the guard) */}
        <Route
          path="/dashboard"
          element={
            <RequireAuth>
              <AppShell>
                <CoachBlazeFab />
                <PageTransition>
                  <Dashboard />
                </PageTransition>
              </AppShell>
            </RequireAuth>
          }
        />
        <Route
          path="/workouttracker"
          element={
            <RequireAuth>
              <AppShell>
                <CoachBlazeFab />
                <PageTransition>
                  <WorkoutLogger />
                </PageTransition>
              </AppShell>
            </RequireAuth>
          }
        />
        <Route
          path="/profile"
          element={
            <RequireAuth>
              <AppShell>
                <CoachBlazeFab />
                <PageTransition>
                  <Profile />
                </PageTransition>
              </AppShell>
            </RequireAuth>
          }
        />
      </Routes>
    </AnimatePresence>
  );
}

export default App;
