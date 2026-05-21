import { useEffect, useState } from "react";
import { useNavigate, NavLink } from "react-router-dom";
import { LayoutDashboard, Dumbbell, User, LogOut } from "lucide-react";

import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

interface NavItem {
  label: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
}

const navItems: NavItem[] = [
  { label: "Dashboard", to: "/dashboard", icon: LayoutDashboard },
  { label: "Workout Logger", to: "/workouttracker", icon: Dumbbell },
  { label: "Profile", to: "/profile", icon: User },
];

export function AppSidebar() {
  const [userEmail, setUserEmail] = useState<string>("");
  const navigate = useNavigate();

  // Fetch user email from auth check on mount (analog: Navbar.tsx auth-check pattern)
  useEffect(() => {
    const fetchUser = async () => {
      try {
        const response = await fetch("/api/auth/check_auth", {
          credentials: "include",
        });
        const data = (await response.json()) as {
          authenticated: boolean;
          email?: string;
        };
        if (data.authenticated && data.email) {
          setUserEmail(data.email);
        } else if (data.authenticated) {
          // Fallback: try profile endpoint for email
          const profileResp = await fetch("/api/auth/profile", {
            credentials: "include",
          });
          const profileData = (await profileResp.json()) as { email?: string };
          setUserEmail(profileData.email ?? "");
        }
      } catch {
        // Show generic state if unauthenticated (T-04-AUTH)
        setUserEmail("");
      }
    };
    void fetchUser();
  }, []);

  const handleLogout = async () => {
    try {
      const response = await fetch("/api/auth/logout", {
        credentials: "include",
      });
      const data = await response.json();
      void data; // awaited before navigate (REF-09 fix — do not reorder)
      navigate("/");
    } catch (error) {
      console.error(error);
    }
  };

  const avatarFallback = userEmail ? userEmail[0].toUpperCase() : "U";

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              asChild
              tooltip="Form Fitness"
              className="font-semibold text-base"
            >
              <NavLink to="/">
                <LayoutDashboard className="size-5" />
                <span>Form Fitness</span>
              </NavLink>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        <SidebarMenu>
          {navItems.map(({ label, to, icon: Icon }) => (
            <SidebarMenuItem key={to}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <SidebarMenuButton asChild tooltip={label}>
                    <NavLink
                      to={to}
                      className={({ isActive }) =>
                        isActive ? "text-primary" : ""
                      }
                    >
                      {/* Minimum 44px touch target via size-11 (UI-SPEC) */}
                      <Icon className="size-5 shrink-0" />
                      <span>{label}</span>
                    </NavLink>
                  </SidebarMenuButton>
                </TooltipTrigger>
                <TooltipContent side="right">{label}</TooltipContent>
              </Tooltip>
            </SidebarMenuItem>
          ))}
        </SidebarMenu>
      </SidebarContent>

      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <SidebarMenuButton
                  size="lg"
                  className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground min-h-[44px]"
                >
                  <Avatar className="size-8 rounded-lg">
                    <AvatarFallback className="rounded-lg bg-primary text-primary-foreground text-sm font-semibold">
                      {avatarFallback}
                    </AvatarFallback>
                  </Avatar>
                  <div className="grid flex-1 text-left text-sm leading-tight">
                    <span className="truncate font-semibold">
                      {userEmail || "User"}
                    </span>
                  </div>
                </SidebarMenuButton>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                className="w-[--radix-dropdown-menu-trigger-width] min-w-56 rounded-lg"
                side="bottom"
                align="end"
                sideOffset={4}
              >
                <DropdownMenuItem asChild>
                  <NavLink to="/profile" className="cursor-pointer">
                    <User className="mr-2 size-4" />
                    Profile
                  </NavLink>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  className="cursor-pointer text-destructive focus:text-destructive"
                  onClick={() => void handleLogout()}
                >
                  <LogOut className="mr-2 size-4" />
                  Log out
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
