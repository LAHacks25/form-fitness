import { NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  Activity,
  ChevronsUpDown,
  Dumbbell,
  LogOut,
  ShieldCheck,
  Sparkles,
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
import { Badge } from "@/components/ui/badge";
import { useAuth } from "@/contexts/AuthContext";

interface NavItem {
  label: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
}

const navItems: NavItem[] = [
  { label: "Dashboard", to: "/dashboard", icon: Activity },
  { label: "Workout Logger", to: "/workouttracker", icon: Dumbbell },
  { label: "Profile", to: "/profile", icon: User },
];

function FormFitnessMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <linearGradient
          id="ff-sidebar-bg"
          x1="8"
          y1="6"
          x2="56"
          y2="58"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#1b182c" />
          <stop offset="100%" stopColor="#0f0e1a" />
        </linearGradient>
        <linearGradient
          id="ff-sidebar-bolt"
          x1="16"
          y1="12"
          x2="48"
          y2="52"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#a78bfa" />
          <stop offset="50%" stopColor="#7c3aed" />
          <stop offset="100%" stopColor="#34d399" />
        </linearGradient>
      </defs>
      <rect
        x="3"
        y="3"
        width="58"
        height="58"
        rx="16"
        fill="url(#ff-sidebar-bg)"
        stroke="#8b5cf6"
        strokeOpacity="0.45"
        strokeWidth="2.5"
      />
      <rect x="11" y="23" width="5" height="18" rx="2.5" fill="#8b5cf6" />
      <rect x="48" y="23" width="5" height="18" rx="2.5" fill="#34d399" />
      <path
        d="M35.5 13L20.5 34.5H31L27.5 51L43.5 29.5H33L35.5 13Z"
        fill="url(#ff-sidebar-bolt)"
        stroke="#ffffff"
        strokeOpacity="0.2"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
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

  const initials = displayName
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
    <Sidebar collapsible="icon" className="border-r border-sidebar-border">
      <SidebarHeader className="border-b border-sidebar-border/60 py-3">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              size="lg"
              render={<NavLink to="/" />}
              tooltip="Form Fitness Home"
              className="hover:bg-sidebar-accent/70"
            >
              <FormFitnessMark className="size-8 shrink-0" />
              <div className="grid flex-1 text-left leading-tight">
                <span className="truncate font-semibold tracking-tight text-foreground">
                  Form Fitness
                </span>
                <span className="truncate text-[11px] font-medium text-muted-foreground">
                  AI Form Coach
                </span>
              </div>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent className="py-2">
        <SidebarGroup>
          <SidebarGroupLabel className="text-[11px] font-semibold tracking-wider uppercase text-muted-foreground/80">
            Training
          </SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu className="gap-1">
              {navItems.map(({ label, to, icon: Icon }) => {
                const isActive =
                  location.pathname === to ||
                  location.pathname.startsWith(`${to}/`);

                return (
                  <SidebarMenuItem key={to}>
                    <SidebarMenuButton
                      isActive={isActive}
                      render={<NavLink to={to} />}
                      tooltip={label}
                      className="h-9 rounded-lg px-2.5 text-muted-foreground transition-colors hover:bg-sidebar-accent/70 hover:text-foreground data-active:bg-primary/15 data-active:font-semibold data-active:text-foreground data-active:ring-1 data-active:ring-primary/35"
                    >
                      <Icon
                        className={
                          isActive
                            ? "size-4 shrink-0 text-primary"
                            : "size-4 shrink-0"
                        }
                      />
                      <span>{label}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="border-t border-sidebar-border/60 py-2.5">
        <SidebarMenu>
          <SidebarMenuItem>
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <SidebarMenuButton
                    size="lg"
                    className="min-h-[48px] rounded-lg hover:bg-sidebar-accent/70 data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
                  />
                }
              >
                <Avatar className="size-8 shrink-0 rounded-lg ring-1 ring-primary/30">
                  <AvatarFallback className="rounded-lg bg-primary/20 text-xs font-semibold text-primary">
                    {initials}
                  </AvatarFallback>
                </Avatar>
                <div className="grid flex-1 text-left text-sm leading-tight">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate font-semibold text-foreground">
                      {displayName}
                    </span>
                    <Badge
                      variant="outline"
                      className={
                        isGuest
                          ? "h-4 border-accent-emerald/35 bg-accent-emerald/10 px-1.5 text-[10px] font-medium text-accent-emerald"
                          : "h-4 border-primary/35 bg-primary/15 px-1.5 text-[10px] font-medium text-primary"
                      }
                    >
                      {isGuest ? (
                        <Sparkles className="size-2.5" aria-hidden="true" />
                      ) : (
                        <ShieldCheck className="size-2.5" aria-hidden="true" />
                      )}
                      {isGuest ? "Guest" : "Member"}
                    </Badge>
                  </div>
                  <span className="truncate text-xs text-muted-foreground">
                    {displayEmail}
                  </span>
                </div>
                <ChevronsUpDown
                  className="ml-auto size-4 shrink-0 text-muted-foreground"
                  aria-hidden="true"
                />
              </DropdownMenuTrigger>

              <DropdownMenuContent
                className="min-w-56 rounded-xl border border-border bg-popover p-1.5 shadow-xl"
                side="top"
                align="end"
                sideOffset={8}
              >
                <DropdownMenuLabel className="px-2 py-1.5">
                  <div className="flex flex-col gap-0.5">
                    <span className="text-sm font-semibold text-foreground">
                      {displayName}
                    </span>
                    <span className="truncate text-xs font-normal text-muted-foreground">
                      {displayEmail}
                    </span>
                  </div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  render={
                    <NavLink to="/profile" className="cursor-pointer" />
                  }
                >
                  <User className="size-4" aria-hidden="true" />
                  Profile &amp; Settings
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  variant="destructive"
                  className="cursor-pointer"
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
