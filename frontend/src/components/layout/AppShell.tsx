import { NavLink, Outlet, useLocation } from "react-router-dom";
import { Activity, Cloud, Cpu, Dumbbell, Plus } from "lucide-react";

import { AppSidebar } from "./AppSidebar";
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { Separator } from "@/components/ui/separator";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { CoachBlazeFab } from "@/components/chat/CoachBlazeFab";
import { useAuth } from "@/contexts/AuthContext";

interface AppShellProps {
  children?: React.ReactNode;
}

const ROUTE_META: Record<string, { title: string; subtitle: string }> = {
  "/dashboard": {
    title: "Dashboard",
    subtitle: "Live AI Pose & Form Studio",
  },
  "/workouttracker": {
    title: "Workout Logger",
    subtitle: "Sessions, Volume & History",
  },
  "/profile": {
    title: "Profile",
    subtitle: "Account & Performance Preferences",
  },
};

export function AppShell({ children }: AppShellProps) {
  const location = useLocation();
  const { mode } = useAuth();

  const meta = ROUTE_META[location.pathname] ?? {
    title: "Form Fitness",
    subtitle: "Real-Time AI Form Coach",
  };

  const isCloudSynced = mode === "backend";

  const isOnDashboard = location.pathname === "/dashboard";

  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset className="min-h-svh bg-background">
        <header className="glass-nav sticky top-0 z-30 flex h-15 shrink-0 items-center justify-between gap-3 px-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <SidebarTrigger className="-ml-1 size-9 text-muted-foreground hover:text-foreground" />
            <Separator orientation="vertical" className="h-4 bg-border" />
            <div className="flex min-w-0 items-baseline gap-2.5">
              <h1 className="truncate font-heading text-sm font-semibold tracking-tight text-foreground sm:text-base">
                {meta.title}
              </h1>
              <span className="hidden truncate text-xs text-muted-foreground md:inline">
                {meta.subtitle}
              </span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2.5">
            <Badge
              variant="outline"
              className={
                isCloudSynced
                  ? "hidden h-7 gap-1.5 border-primary/35 bg-primary/10 px-2.5 text-xs font-medium text-foreground sm:inline-flex"
                  : "hidden h-7 gap-1.5 border-accent-emerald/35 bg-accent-emerald/10 px-2.5 text-xs font-medium text-accent-emerald sm:inline-flex"
              }
            >
              {isCloudSynced ? (
                <Cloud className="size-3.5 text-primary" aria-hidden="true" />
              ) : (
                <Cpu
                  className="size-3.5 text-accent-emerald"
                  aria-hidden="true"
                />
              )}
              <span>{isCloudSynced ? "Cloud Synced" : "On-Device AI Ready"}</span>
            </Badge>

            {isOnDashboard ? (
              <Button
                render={<NavLink to="/workouttracker" />}
                variant="secondary"
                size="sm"
                className="h-8 gap-1.5 rounded-lg border border-border/80 px-3 text-xs font-medium"
              >
                <Plus className="size-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Log Workout</span>
                <Dumbbell className="size-3.5 sm:hidden" aria-hidden="true" />
              </Button>
            ) : (
              <Button
                render={<NavLink to="/dashboard" />}
                size="sm"
                className="h-8 gap-1.5 rounded-lg px-3 text-xs font-medium"
              >
                <Activity className="size-3.5" aria-hidden="true" />
                <span>Live Studio</span>
              </Button>
            )}
          </div>
        </header>

        <div className="flex flex-1 flex-col gap-4 p-4 sm:p-6">
          {children ?? <Outlet />}
        </div>

        {/* Mounted ONCE in the persistent shell so Coach Blaze chat history survives route switches */}
        <CoachBlazeFab />
      </SidebarInset>
    </SidebarProvider>
  );
}

export default AppShell;
