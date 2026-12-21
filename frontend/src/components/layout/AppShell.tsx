import { Outlet, useLocation } from "react-router-dom";

import { AppSidebar } from "./AppSidebar";
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { CoachBlazeFab } from "@/components/chat/CoachBlazeFab";

interface AppShellProps {
  children?: React.ReactNode;
}

const ROUTE_TITLES: Record<string, string> = {
  "/dashboard": "Dashboard",
  "/workouttracker": "Workout Logger",
  "/profile": "Profile",
};

export function AppShell({ children }: AppShellProps) {
  const location = useLocation();
  const title = ROUTE_TITLES[location.pathname] ?? "Form Fitness";

  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset className="min-h-svh bg-background">
        <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center border-b border-border bg-background/95 px-4 backdrop-blur-sm sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <SidebarTrigger className="-ml-1 size-8 rounded-md text-muted-foreground hover:bg-white/[0.06] hover:text-foreground" />
            <h1 className="truncate text-sm font-semibold tracking-tight text-foreground sm:text-base">
              {title}
            </h1>
          </div>
        </header>

        <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 p-6 sm:p-8">
          {children ?? <Outlet />}
        </main>

        {/* Mounted ONCE in the persistent shell so Coach Blaze chat history survives route switches */}
        <CoachBlazeFab />
      </SidebarInset>
    </SidebarProvider>
  );
}

export default AppShell;
