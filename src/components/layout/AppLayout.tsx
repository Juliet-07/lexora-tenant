import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { AppSidebar } from "./AppSidebar";
import { Search, LogOut } from "lucide-react";
import { NotificationBell } from "@/components/notifications/NotificationBell";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { resolveFileUrl } from "@/lib/files";
import { Badge } from "@/components/ui/badge";
import { useAuth } from "@/contexts/AuthContext";
import { ModuleSwitcher } from "./ModuleSwitcher";
import {
  OnboardingReminder,
  OnboardingProgressPill,
} from "@/components/onboarding/OnboardingReminder";
import { ViewSwitcher } from "./ViewSwitcher";
import { WorkTimer } from "@/components/crm/WorkTimer";
import { useBaseCurrency } from "@/hooks/use-base-currency";
import { useModule } from "@/contexts/ModuleContext";
import { navTitleForPath } from "./AppSidebar";
import { useEffect } from "react";
import { useLocation } from "react-router-dom";

interface AppLayoutProps {
  children: React.ReactNode;
}

export function AppLayout({ children }: AppLayoutProps) {
  const { user, logout, isAdmin, viewMode } = useAuth();
  const { currentModule } = useModule();
  const { pathname } = useLocation();

  // Browser tab: the module (or Employee Workspace) and the page — otherwise
  // the tab keeps whatever title the sign-in page set.
  useEffect(() => {
    const where =
      viewMode === "employee"
        ? "Employee Workspace"
        : (currentModule?.shortName ?? "Lexora");
    document.title = `${where} \u00b7 ${navTitleForPath(pathname)} | Lexora Africa`;
  }, [viewMode, currentModule?.shortName, pathname]);

  const hierarchyRole = user?.hierarchyRole ?? null;
  // Load the account's base currency before any page renders, so every form
  // and list starts from it instead of assuming USD. If it cannot be loaded
  // the pages still open (USD fallback).
  const { isLoading: currencyLoading } = useBaseCurrency();

  return (
    <SidebarProvider>
      <div className="min-h-screen flex w-full">
        <AppSidebar />
        <div className="flex-1 flex flex-col min-w-0">
          <header className="h-14 flex items-center justify-between border-b bg-card px-4 shrink-0">
            <div className="flex items-center gap-3">
              <SidebarTrigger />
              {isAdmin && <ModuleSwitcher />}
              {/* <div className="relative hidden lg:block">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search..."
                  className="pl-9 w-56 h-9 bg-muted/50 border-0"
                />
              </div> */}
            </div>
            <div className="flex items-center gap-3">
              <WorkTimer />
              <ViewSwitcher />
              {!isAdmin && <OnboardingProgressPill />}
              <Badge variant="outline" className="text-xs">
                {isAdmin
                  ? "Admin"
                  : hierarchyRole === "head_of_department"
                    ? "HOD"
                    : hierarchyRole === "manager"
                      ? "Manager"
                      : "Team Member"}
              </Badge>
              <NotificationBell />
              <div className="flex items-center gap-2">
                <Avatar className="h-8 w-8">
                  <AvatarImage
                    src={resolveFileUrl(user?.avatarUrl)}
                    alt=""
                    className="object-cover"
                  />
                  <AvatarFallback className="bg-gradient-to-br from-primary to-secondary text-white text-xs font-semibold">
                    {user
                      ? `${user.firstName?.[0] ?? ""}${user.lastName?.[0] ?? ""}`
                      : "?"}
                  </AvatarFallback>
                </Avatar>
                <span className="text-sm font-medium hidden md:block">
                  {user ? `${user.firstName} ${user.lastName}` : ""}
                </span>
              </div>
              <Button
                variant="ghost"
                size="icon"
                onClick={logout}
                title="Sign Out"
              >
                <LogOut className="h-4 w-4" />
              </Button>
            </div>
          </header>
          <main className="flex-1 overflow-auto p-6">
            {currencyLoading ? null : children}
          </main>
        </div>
        {!isAdmin && <OnboardingReminder />}
      </div>
    </SidebarProvider>
  );
}
