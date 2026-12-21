import { NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  Activity,
  ChevronsUpDown,
  Dumbbell,
  LogOut,
  User,
} from "lucide-react";

import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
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
      <rect
        x="2"
        y="2"
        width="60"
        height="60"
        rx="14"
        fill="#0B0B0C"
        stroke="#242428"
        strokeWidth="2"
      />
      <rect x="18" y="16" width="7" height="32" rx="1.5" fill="#F4F4F2" />
      <rect x="18" y="16" width="28" height="7" rx="1.5" fill="#F4F4F2" />
      <rect x="18" y="29" width="21" height="7" rx="1.5" fill="#F4F4F2" />
      <circle cx="44" cy="44" r="4" fill="#B8E600" />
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
  const displayEmail = user?.email || "Guest session";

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
      <SidebarHeader className="h-14 justify-center border-b border-sidebar-border px-2.5 py-0">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              size="lg"
              render={<NavLink to="/" />}
              tooltip="Form Fitness"
              className="h-9 rounded-lg px-2 hover:bg-white/[0.04]"
            >
              <FormFitnessMark className="size-6 shrink-0" />
              <span className="truncate text-sm font-semibold tracking-tight text-foreground">
                Form Fitness
              </span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent className="py-3">
        <SidebarGroup className="px-2.5">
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
                      className="h-9 rounded-lg px-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-white/[0.04] hover:text-foreground data-active:bg-white/[0.07] data-active:font-medium data-active:text-foreground"
                    >
                      <Icon
                        className={
                          isActive
                            ? "size-4 shrink-0 text-foreground"
                            : "size-4 shrink-0 text-muted-foreground"
                        }
                      />
                      <span className="flex-1 truncate">{label}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="border-t border-sidebar-border p-2.5">
        <SidebarMenu>
          <SidebarMenuItem>
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <SidebarMenuButton
                    size="lg"
                    className="min-h-11 rounded-lg px-2 hover:bg-white/[0.04] data-[state=open]:bg-white/[0.07]"
                  />
                }
              >
                <Avatar className="size-7 shrink-0 rounded-md border border-border">
                  <AvatarFallback className="rounded-md bg-secondary text-xs font-medium text-foreground">
                    {initials}
                  </AvatarFallback>
                </Avatar>
                <div className="grid flex-1 text-left leading-tight">
                  <span className="truncate text-sm font-medium text-foreground">
                    {displayName}
                  </span>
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
                className="min-w-52 rounded-lg border border-border bg-popover p-1 shadow-xl"
                side="top"
                align="end"
                sideOffset={8}
              >
                <DropdownMenuLabel className="px-2 py-1.5">
                  <div className="flex flex-col gap-0.5">
                    <span className="text-sm font-medium text-foreground">
                      {displayName}
                    </span>
                    <span className="truncate text-xs font-normal text-muted-foreground">
                      {displayEmail}
                    </span>
                  </div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator className="bg-border" />
                <DropdownMenuItem
                  render={
                    <NavLink
                      to="/profile"
                      className="cursor-pointer rounded-md"
                    />
                  }
                >
                  <User className="size-4" aria-hidden="true" />
                  Profile &amp; Settings
                </DropdownMenuItem>
                <DropdownMenuSeparator className="bg-border" />
                <DropdownMenuItem
                  variant="destructive"
                  className="cursor-pointer rounded-md"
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
