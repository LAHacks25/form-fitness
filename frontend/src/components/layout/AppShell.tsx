import { NavLink, Outlet, useLocation } from "react-router-dom";
import { Activity, Dumbbell, Plus } from "lucide-react";

import { AppSidebar } from "./AppSidebar";
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { Separator } from "@/components/ui/separator";
import { Button } from "@/components/ui/button";
import { CoachBlazeFab } from "@/components/chat/CoachBlazeFab";
import { useAuth } from "@/contexts/AuthContext";

interface AppShellProps {
  children?: React.ReactNode;
}

const ROUTE_META: Record<string, { title: string; coordinate: string }> = {
  "/dashboard": {
    title: "Dashboard",
    coordinate: "01 / LIVE STUDIO",
  },
  "/workouttracker": {
    title: "Workout Logger",
    coordinate: "02 / TRAINING LOG",
  },
  "/profile": {
    title: "Profile",
    coordinate: "03 / ATHLETE PROFILE",
  },
};

export function AppShell({ children }: AppShellProps) {
  const location = useLocation();
  const { mode } = useAuth();

  const meta = ROUTE_META[location.pathname] ?? {
    title: "Form Fitness",
    coordinate: "00 / STUDIO",
  };

  const isCloudSynced = mode === "backend";
  const isOnDashboard = location.pathname === "/dashboard";

  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset className="min-h-svh bg-background">
        <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-border bg-background px-4">
          <div className="flex min-w-0 items-center gap-3">
            <SidebarTrigger className="-ml-1 size-8 rounded-[4px] text-muted-foreground hover:bg-secondary hover:text-foreground" />
            <Separator orientation="vertical" className="h-5 bg-border" />
            <div className="flex min-w-0 items-baseline gap-3">
              <h1 className="truncate font-heading text-lg font-extrabold tracking-wider uppercase text-foreground sm:text-xl">
                {meta.title}
              </h1>
              <span className="hidden truncate font-mono text-[11px] font-medium tracking-[0.14em] uppercase text-muted-foreground md:inline">
                {meta.coordinate}
              </span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2.5">
            <div className="hidden h-7 items-center gap-2 rounded-[4px] border border-border bg-muted px-2.5 font-mono text-[11px] font-medium tracking-[0.12em] uppercase text-foreground sm:inline-flex">
              <span
                aria-hidden="true"
                className="size-1.5 rounded-full bg-primary"
              />
              <span>{isCloudSynced ? "CLOUD SYNC" : "ON-DEVICE AI"}</span>
            </div>

            {isOnDashboard ? (
              <Button
                render={<NavLink to="/workouttracker" />}
                variant="outline"
                size="sm"
                className="h-8 gap-1.5 rounded-[4px] border-border px-3 font-mono text-[11px] font-medium tracking-[0.1em] uppercase"
              >
                <Plus className="size-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Log Workout</span>
                <Dumbbell className="size-3.5 sm:hidden" aria-hidden="true" />
              </Button>
            ) : (
              <Button
                render={<NavLink to="/dashboard" />}
                size="sm"
                className="h-8 gap-1.5 rounded-[4px] px-3 font-mono text-[11px] font-bold tracking-[0.1em] uppercase"
              >
                <Activity className="size-3.5" aria-hidden="true" />
                <span>Live Studio</span>
              </Button>
            )}
          </div>
        </header>

        <main className="flex flex-1 flex-col gap-5 p-4 sm:p-6">
          {children ?? <Outlet />}
        </main>

        {/* Mounted ONCE in the persistent shell so Coach Blaze chat history survives route switches */}
        <CoachBlazeFab />
      </SidebarInset>
    </SidebarProvider>
  );
}

export default AppShell;
