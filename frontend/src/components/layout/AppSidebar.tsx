import { NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  Activity,
  ChevronsUpDown,
  Dumbbell,
  LogOut,
  ShieldCheck,
  Terminal,
  User,
} from "lucide-react";

import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { useAuth } from "@/contexts/AuthContext";

interface NavItem {
  code: string;
  label: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
}

const navItems: NavItem[] = [
  { code: "01", label: "Dashboard", to: "/dashboard", icon: Activity },
  { code: "02", label: "Workout Logger", to: "/workouttracker", icon: Dumbbell },
  { code: "03", label: "Profile", to: "/profile", icon: User },
];

function FormFitnessMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <rect
        x="2"
        y="2"
        width="60"
        height="60"
        rx="6"
        fill="#0A0A0B"
        stroke="#242428"
        strokeWidth="2"
      />
      <rect x="14" y="14" width="10" height="36" fill="#D4FF00" />
      <polygon points="14,14 50,14 45,23 14,23" fill="#D4FF00" />
      <polygon points="14,29 42,29 37,38 14,38" fill="#F4F4F0" />
      <rect x="42" y="42" width="8" height="8" fill="#D4FF00" />
    </svg>
  );
}

export function AppSidebar() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const displayName =
    user?.username?.trim() ||
    (user?.email ? user.email.split("@")[0] : "") ||
    "Athlete";
  const displayEmail = user?.email || "Instant Guest Session";
  const isGuest = Boolean(user?.isGuest);

  const initials =
    displayName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("") || "FF";

  const handleLogout = async () => {
    try {
      await logout();
      navigate("/");
    } catch (error) {
      console.error("Logout failed:", error);
    }
  };

  return (
    <Sidebar
      collapsible="icon"
      className="border-r border-sidebar-border bg-sidebar"
    >
      <SidebarHeader className="h-14 justify-center border-b border-sidebar-border px-2 py-0">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              size="lg"
              render={<NavLink to="/" />}
              tooltip="Form Fitness Home"
              className="h-10 rounded-[4px] px-2 hover:bg-sidebar-accent"
            >
              <FormFitnessMark className="size-7 shrink-0" />
              <div className="grid flex-1 text-left leading-none">
                <span className="truncate font-heading text-base font-extrabold tracking-wider uppercase text-foreground">
                  FORM <span className="text-primary">//</span> FITNESS
                </span>
                <span className="mt-0.5 truncate font-mono text-[10px] tracking-[0.14em] uppercase text-muted-foreground">
                  BIOMECHANICS v2.0
                </span>
              </div>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent className="py-3">
        <SidebarGroup className="px-2">
          <SidebarGroupLabel className="mb-1.5 px-2 font-mono text-[10px] font-medium tracking-[0.16em] uppercase text-muted-foreground">
            TRAINING // 01
          </SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu className="gap-1">
              {navItems.map(({ code, label, to, icon: Icon }) => {
                const isActive =
                  location.pathname === to ||
                  location.pathname.startsWith(`${to}/`);

                return (
                  <SidebarMenuItem key={to}>
                    <SidebarMenuButton
                      isActive={isActive}
                      render={<NavLink to={to} />}
                      tooltip={label}
                      className="relative h-9 rounded-[3px] px-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-foreground data-active:bg-sidebar-accent data-active:font-semibold data-active:text-foreground data-active:before:absolute data-active:before:inset-y-0 data-active:before:left-0 data-active:before:w-[2px] data-active:before:bg-primary data-active:before:content-['']"
                    >
                      <Icon
                        className={
                          isActive
                            ? "size-4 shrink-0 text-primary"
                            : "size-4 shrink-0 text-muted-foreground"
                        }
                      />
                      <span className="flex-1 truncate">{label}</span>
                      <span
                        aria-hidden="true"
                        className={
                          isActive
                            ? "font-mono text-[10px] font-bold tracking-wider text-primary group-data-[collapsible=icon]:hidden"
                            : "font-mono text-[10px] tracking-wider text-muted-foreground/70 group-data-[collapsible=icon]:hidden"
                        }
                      >
                        {code}
                      </span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="border-t border-sidebar-border p-2">
        <SidebarMenu>
          <SidebarMenuItem>
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <SidebarMenuButton
                    size="lg"
                    className="min-h-[48px] rounded-[4px] border border-transparent hover:border-border hover:bg-sidebar-accent data-[state=open]:border-border data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
                  />
                }
              >
                <Avatar className="size-8 shrink-0 rounded-[4px] border border-border">
                  <AvatarFallback className="rounded-[4px] bg-secondary font-mono text-xs font-bold text-primary">
                    {initials}
                  </AvatarFallback>
                </Avatar>
                <div className="grid flex-1 text-left text-sm leading-tight">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate font-semibold text-foreground">
                      {displayName}
                    </span>
                    <span
                      className={
                        isGuest
                          ? "inline-flex items-center gap-1 rounded-[2px] border border-border bg-background px-1.5 py-0.5 font-mono text-[9px] font-medium tracking-wider uppercase text-muted-foreground"
                          : "inline-flex items-center gap-1 rounded-[2px] border border-primary/40 bg-primary/10 px-1.5 py-0.5 font-mono text-[9px] font-bold tracking-wider uppercase text-primary"
                      }
                    >
                      {isGuest ? (
                        <Terminal className="size-2.5" aria-hidden="true" />
                      ) : (
                        <ShieldCheck className="size-2.5" aria-hidden="true" />
                      )}
                      {isGuest ? "GUEST" : "MEMBER"}
                    </span>
                  </div>
                  <span className="truncate font-mono text-[11px] text-muted-foreground">
                    {displayEmail}
                  </span>
                </div>
                <ChevronsUpDown
                  className="ml-auto size-4 shrink-0 text-muted-foreground"
                  aria-hidden="true"
                />
              </DropdownMenuTrigger>

              <DropdownMenuContent
                className="min-w-56 rounded-[4px] border border-border bg-popover p-1 shadow-xl"
                side="top"
                align="end"
                sideOffset={8}
              >
                <DropdownMenuLabel className="px-2 py-1.5">
                  <div className="flex flex-col gap-0.5">
                    <span className="text-sm font-semibold text-foreground">
                      {displayName}
                    </span>
                    <span className="truncate font-mono text-[11px] font-normal text-muted-foreground">
                      {displayEmail}
                    </span>
                  </div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator className="bg-border" />
                <DropdownMenuItem
                  render={
                    <NavLink
                      to="/profile"
                      className="cursor-pointer rounded-[3px]"
                    />
                  }
                >
                  <User className="size-4" aria-hidden="true" />
                  Profile &amp; Settings
                </DropdownMenuItem>
                <DropdownMenuSeparator className="bg-border" />
                <DropdownMenuItem
                  variant="destructive"
                  className="cursor-pointer rounded-[3px]"
                  onClick={() => void handleLogout()}
                >
                  <LogOut className="size-4" aria-hidden="true" />
                  Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}

export default AppSidebar;
