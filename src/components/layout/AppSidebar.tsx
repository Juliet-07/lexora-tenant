import {
  LayoutDashboard,
  Users,
  FolderKanban,
  UserCog,
  Receipt,
  ShieldCheck,
  BarChart3,
  Settings,
  LogOut,
  ClipboardCheck,
  ScanSearch,
  FileWarning,
  Activity,
  BookOpen,
  ListChecks,
  AlertTriangle,
  FileText,
  ShieldAlert,
  CalendarDays,
  Wallet,
  GraduationCap,
  Briefcase,
  ClipboardList,
  Loader2,
  Clock,
  TrendingUp,
  Contact,
  UsersRound,
  FileSignature,
  FolderOpen,
  Globe,
  Gavel,
  ChevronDown,
  Landmark,
  Cog,
  Handshake,
  Scale,
  FileStack,
  Leaf,
  FileBarChart,
  Bell,
  LifeBuoy,
  Megaphone,
} from "lucide-react";
import { NavLink } from "@/components/NavLink";
import { useLocation } from "react-router-dom";
import { isHeadOfDepartment } from "@/lib/hr/hierarchy";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarFooter,
  useSidebar,
} from "@/components/ui/sidebar";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { useAuth } from "@/contexts/AuthContext";
import { useModule } from "@/contexts/ModuleContext";

// ─────────────────────────────────────────────────────────────
// Nav items keyed by backend module id.
//
// IMPORTANT: keys here must exactly match what the backend returns
// in TenantSubscription.activeModules (PlatformModuleKey enum values).
//
// Backend enum → key used here:
//   kyc_aml   → "kyc_aml"   (was "kyc/aml" — mismatch fixed)
//   grc       → "grc"
//   crm       → "crm"
//   hr_pm     → "hr_pm"     (was "hr" — mismatch fixed)
// ─────────────────────────────────────────────────────────────

type NavChild = {
  title: string;
  url: string;
  adminOnly?: boolean;
  employeeOnly?: boolean;
};
type NavItem = {
  title: string;
  url?: string;
  icon: any;
  adminOnly?: boolean;
  // Hidden from staff accounts — only the account owner sees it.
  ownerOnly?: boolean;
  requiresRole?: string | string[];
  children?: NavChild[];
};

const NAV_BY_MODULE: Record<string, NavItem[]> = {
  // ── AML / KYC ──────────────────────────────────────────────
  kyc_aml: [
    { title: "Dashboard", url: "/dashboard", icon: LayoutDashboard },
    {
      title: "Onboarding & CDD",
      url: "/clients/onboarding",
      icon: ClipboardCheck,
      adminOnly: true,
    },
    { title: "Clients", url: "/clients", icon: Users, adminOnly: true },
    {
      title: "Risk Engine",
      url: "/aml/risk",
      icon: ShieldAlert,
      adminOnly: true,
    },
    {
      title: "Transaction Monitoring",
      url: "/aml/transactions",
      icon: Activity,
      adminOnly: true,
    },
    {
      title: "SAR / STR",
      url: "/aml/sar",
      icon: FileWarning,
      adminOnly: true,
    },
    {
      title: "Watchlist Management",
      url: "/aml/watchlist",
      icon: ScanSearch,
      adminOnly: true,
    },
    {
      title: "Compliance Alerts",
      url: "/aml/compliance",
      icon: ShieldCheck,
      adminOnly: true,
    },
    {
      title: "Reporting & Analytics",
      url: "/aml/reports",
      icon: BarChart3,
      adminOnly: true,
    },
  ],

  // ── GRC ────────────────────────────────────────────────────
  grc: [
    { title: "Dashboard", url: "/dashboard", icon: LayoutDashboard },
    {
      title: "GRC Overview",
      url: "/grc/overview",
      icon: BarChart3,
      adminOnly: true,
    },
    {
      title: "Compliance",
      icon: ShieldCheck,
      adminOnly: true,
      children: [
        { title: "Regulatory Obligations", url: "/grc/compliance/obligations" },
        { title: "Compliance Calendar", url: "/grc/compliance/calendar" },
        { title: "Certifications", url: "/grc/compliance/certifications" },
        { title: "Policies & Procedures", url: "/grc/compliance/policies" },
        { title: "Audit Management", url: "/grc/compliance/audits" },
        { title: "Incidents & Breaches", url: "/grc/compliance/incidents" },
        {
          title: "Regulatory Change",
          url: "/grc/compliance/regulatory-change",
        },
      ],
    },
    {
      title: "Governance",
      icon: Landmark,
      adminOnly: true,
      children: [
        { title: "Company Records", url: "/grc/governance/structure" },
        { title: "Governance Codes", url: "/grc/governance/codes" },
        {
          title: "Board Onboarding",
          url: "/grc/governance/board-onboarding",
        },
        { title: "Board Management", url: "/grc/governance/board" },
        { title: "Board Training", url: "/grc/governance/board-training" },
        { title: "Board Messaging", url: "/grc/governance/board-messaging" },
        { title: "Committees", url: "/grc/governance/committees" },
        { title: "Meetings", url: "/grc/governance/meetings" },
        { title: "Resolutions", url: "/grc/governance/resolutions" },
        {
          title: "Board Evaluations",
          url: "/grc/governance/board-evaluations",
        },
      ],
    },
    {
      title: "Risk",
      icon: AlertTriangle,
      adminOnly: true,
      children: [
        { title: "Risk Register", url: "/grc/risk/register" },
        { title: "Risk Heatmap", url: "/grc/risk/heatmap" },
        { title: "Risk Appetite", url: "/grc/risk/appetite" },
        { title: "Emerging Risks", url: "/grc/risk/emerging" },
        { title: "Controls & Testing", url: "/grc/risk/controls" },
        { title: "Treatment Plans", url: "/grc/risk/treatment" },
        // { title: "Incidents", url: "/grc/risk/incidents" },
        { title: "BCP / DR", url: "/grc/risk/bcp" },
      ],
    },
    {
      title: "Deals & Transactions",
      icon: Handshake,
      adminOnly: true,
      children: [
        { title: "Deal Pipeline", url: "/grc/deals/pipeline" },
        { title: "Portfolio Analysis", url: "/grc/intelligence/portfolio" },
      ],
    },
    {
      title: "Deal Intelligence",
      icon: TrendingUp,
      adminOnly: true,
      children: [
        { title: "Company Valuation", url: "/grc/intelligence/valuation" },
        {
          title: "Investor Readiness",
          url: "/grc/intelligence/investor-readiness",
        },
      ],
    },
    {
      title: "ESG",
      icon: Leaf,
      adminOnly: true,
      children: [
        { title: "ESG Dashboard", url: "/grc/esg/dashboard" },
        { title: "Environmental", url: "/grc/esg/environmental" },
        { title: "Social", url: "/grc/esg/social" },
        { title: "Materiality", url: "/grc/esg/materiality" },
        { title: "ESG Reporting", url: "/grc/esg/reporting" },
      ],
    },
    {
      title: "Reporting & Analytics",
      url: "/grc/reporting",
      icon: FileBarChart,
      adminOnly: true,
    },
    {
      title: "Legal Knowledge Base",
      url: "/grc/legal-knowledge",
      icon: Scale,
      adminOnly: true,
    },
  ],

  // ── CRM & Project Management ──────────────────────────────
  crm: [
    { title: "Dashboard", url: "/dashboard", icon: LayoutDashboard },
    { title: "CRM Overview", url: "/crm/overview", icon: BarChart3 },
    {
      title: "CRM",
      icon: TrendingUp,
      adminOnly: true,
      children: [
        { title: "Contacts", url: "/crm/contacts" },
        { title: "Pipeline", url: "/crm/pipeline" },
        { title: "Client Management", url: "/crm/clients" },
        { title: "SLA Management", url: "/crm/sla" },
        { title: "Vendor Management", url: "/crm/vendors" },
      ],
    },
    { title: "Clients", url: "/clients", icon: Users, adminOnly: true },
    {
      title: "Projects",
      icon: FolderKanban,
      children: [
        { title: "Mandates", url: "/crm/mandates" },
        { title: "Tasks", url: "/crm/tasks" },
        { title: "Gantt & Planning", url: "/crm/gantt" },
        { title: "Timesheets", url: "/crm/time" },
        { title: "Service Desk", url: "/crm/service-desk" },
        { title: "ADR", url: "/crm/adr" },
        { title: "My Cases", url: "/crm/my-cases", employeeOnly: true },
        { title: "Litigation", url: "/crm/litigation" },
        { title: "PMO", url: "/crm/pmo" },
      ],
    },
    {
      title: "Tools",
      icon: Cog,
      adminOnly: true,
      children: [
        { title: "Contracts", url: "/crm/contracts" },
        { title: "Calendar", url: "/crm/calendar" },
        { title: "Newsletter", url: "/crm/newsletter" },
        { title: "Event Management", url: "/crm/events" },
      ],
    },
    {
      title: "Reports",
      url: "/crm/reports",
      icon: FileBarChart,
      adminOnly: true,
    },
  ],

  // ── Finance ────────────────────────────────────────────────
  finance: [
    { title: "Dashboard", url: "/dashboard", icon: LayoutDashboard },
    {
      title: "Sales & Billing",
      icon: TrendingUp,
      adminOnly: true,
      children: [
        { title: "Sales", url: "/finance/sales" },
        { title: "Billing & Invoicing", url: "/finance/invoicing" },
      ],
    },
    {
      title: "Purchases",
      url: "/finance/purchases",
      icon: Receipt,
      adminOnly: true,
    },
    {
      title: "Banking & Tax",
      icon: Landmark,
      adminOnly: true,
      children: [
        { title: "Banking", url: "/finance/banking" },
        { title: "Tax", url: "/finance/tax" },
      ],
    },
    {
      title: "Accounting",
      icon: BarChart3,
      adminOnly: true,
      children: [
        { title: "Accounting", url: "/finance/accounting" },
        { title: "Asset Register", url: "/finance/assets" },
      ],
    },
    {
      title: "Client & Fund Money",
      icon: Wallet,
      adminOnly: true,
      children: [
        { title: "Trust Accounting", url: "/finance/trust" },
        { title: "Fund Accounting", url: "/finance/funds" },
      ],
    },
    {
      title: "Reporting",
      url: "/finance/report",
      icon: FileBarChart,
      adminOnly: true,
    },
    {
      title: "Finance Settings",
      url: "/finance/settings",
      icon: Settings,
      adminOnly: true,
      ownerOnly: true,
    },
  ],

  // ── HR & People Management ─────────────────────────────────
  hr_pm: [
    { title: "Dashboard", url: "/dashboard", icon: LayoutDashboard },
    {
      title: "HR Overview",
      url: "/hr/overview",
      icon: BarChart3,
      adminOnly: true,
    },
    {
      title: "Recruitment",
      url: "/hr/recruitment",
      icon: ClipboardList,
      adminOnly: true,
    },
    {
      title: "Contracts",
      url: "/hr/contracts",
      icon: FileText,
      adminOnly: true,
    },
    {
      title: "Employees",
      url: "/hr/employees",
      icon: Users,
      adminOnly: true,
    },
    {
      title: "Time & Attendance",
      url: "/hr/attendance",
      icon: CalendarDays,
    },
    {
      title: "Probation",
      url: "/hr/probation",
      icon: ClipboardCheck,
      adminOnly: true,
    },
    {
      title: "Performance",
      url: "/hr/performance",
      icon: BarChart3,
      adminOnly: true,
    },
    { title: "Leave", url: "/hr/leave", icon: CalendarDays },
    {
      title: "Payroll",
      url: "/hr/payroll",
      icon: Wallet,
      adminOnly: true,
    },
    {
      title: "Learning & Dev",
      url: "/hr/learning",
      icon: GraduationCap,
    },
    {
      title: "Disputes",
      url: "/hr/disputes",
      icon: ShieldAlert,
      adminOnly: true,
    },
    {
      title: "Requisitions",
      url: "/hr/requisitions",
      icon: ClipboardList,
      adminOnly: true,
    },
    {
      title: "Notices & Comms",
      url: "/hr/notices",
      icon: Megaphone,
      adminOnly: true,
    },
    {
      title: "Reports",
      url: "/hr/reports",
      icon: BarChart3,
      adminOnly: true,
    },
  ],

  // ── Legacy key aliases — kept so any old data still resolves ──
  // If the DB ever returns "kyc/aml" or "hr" these still work.
  "kyc/aml": [], // populated below after definition
  hr: [], // populated below after definition
};

// Point legacy keys at the same arrays (no duplication)
NAV_BY_MODULE["kyc/aml"] = NAV_BY_MODULE["kyc_aml"];
NAV_BY_MODULE["hr"] = NAV_BY_MODULE["hr_pm"];

// Page name for the browser tab: the sidebar label of the route being viewed
// (exact match first, else the longest matching parent), falling back to a
// readable version of the last path segment.
const NAV_TITLES: { url: string; title: string }[] = [];
for (const items of Object.values(NAV_BY_MODULE))
  for (const it of items) {
    if (it.url) NAV_TITLES.push({ url: it.url, title: it.title });
    for (const c of it.children ?? [])
      NAV_TITLES.push({ url: c.url, title: c.title });
  }
export function navTitleForPath(pathname: string): string {
  const path = pathname.replace(/\/+$/, "") || "/";
  const exact = NAV_TITLES.find((n) => n.url === path);
  if (exact) return exact.title;
  const parent = NAV_TITLES.filter(
    (n) => n.url !== "/" && path.startsWith(n.url + "/"),
  ).sort((a, b) => b.url.length - a.url.length)[0];
  if (parent) return parent.title;
  const seg = path
    .split("/")
    .filter((s) => s && !/^[0-9a-f]{24}$/i.test(s) && !/^\d+$/.test(s))
    .pop();
  return seg
    ? seg.replace(/[-_]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())
    : "Dashboard";
}

export function AppSidebar() {
  const { state } = useSidebar();
  const { pathname } = useLocation();
  const collapsed = state === "collapsed";
  const { isAdmin, logout, user } = useAuth();
  const { currentModule, isLoadingDashboard } = useModule();

  // ── Team members get a fixed, minimal sidebar — no module switching,
  //    no HR/admin areas. Just their workspace essentials, grouped
  //    into CRM / HR / GRC dropdowns per the PO's requested layout.
  const TEAM_MEMBER_NAV: NavItem[] = [
    { title: "Dashboard", url: "/dashboard", icon: LayoutDashboard },
    { title: "My Profile", url: "/my/profile", icon: UserCog },
    { title: "Time Manager", url: "/my/time", icon: Clock },
    {
      title: "My Team",
      url: "/my/team",
      icon: UsersRound,
      requiresRole: "manager",
    },
    {
      title: "CRM",
      icon: TrendingUp,
      children: [
        { title: "Clients", url: "/clients" },
        { title: "Projects", url: "/projects" },
        { title: "Cases", url: "/my/cases" },
        { title: "Service Desk", url: "/my/service-desk" },
        { title: "Events", url: "/my/events" },
      ],
    },
    {
      title: "HR",
      icon: Briefcase,
      children: [
        { title: "Leave", url: "/my/leave" },
        { title: "Performance", url: "/my/performance" },
        { title: "Payslips", url: "/my/payslips" },
        { title: "Learning", url: "/my/learning" },
        { title: "Dispute", url: "/my/disputes" },
        { title: "Requisition", url: "/my/requisitions" },
        { title: "Announcements", url: "/my/announcements" },
        { title: "Notices", url: "/my/notices" },
      ],
    },
    // Any employee can submit a bill or prepare a quote here; it goes to
    // the finance managers and the owner for approval.
    { title: "Finance", url: "/my/finance", icon: Receipt },
    {
      title: "GRC",
      icon: ShieldCheck,
      children: [
        { title: "Policies", url: "/my/policies" },
        { title: "Audit", url: "/my/audit-requests" },
        { title: "Board Pack", url: "/my/board-pack-requests" },
      ],
    },
    {
      title: "Team Disputes",
      url: "/my/team-disputes",
      icon: Gavel,
      // HoDs are the line manager for anyone reporting straight to them,
      // so they resolve those cases here too.
      requiresRole: ["manager", "head_of_department"],
    },
    {
      title: "My Department",
      url: "/my/department",
      icon: UsersRound,
      requiresRole: "head_of_department",
    },
  ];

  if (!isAdmin) {
    return (
      <Sidebar collapsible="icon">
        <div className="p-4 border-b border-sidebar-border">
          {!collapsed ? (
            <div className="flex items-center gap-3">
              <img
                src="/favicon.png"
                alt=""
                className="h-10 w-10 rounded-lg object-contain"
              />
              <div className="min-w-0">
                <h1 className="text-sm font-bold text-sidebar-accent-foreground tracking-tight truncate">
                  Lexora
                </h1>
                <p className="text-[10px] text-sidebar-foreground/60 truncate">
                  Workspace
                </p>
              </div>
            </div>
          ) : (
            <img
              src="/lexora-logo.png"
              alt="Lexora"
              className="mx-auto h-12 w-12 rounded-lg object-contain"
            />
          )}
        </div>

        <SidebarContent className="pt-2">
          <SidebarGroup>
            {!collapsed && <SidebarGroupLabel>Workspace</SidebarGroupLabel>}
            <SidebarGroupContent>
              <SidebarMenu>
                {TEAM_MEMBER_NAV.filter(
                  (item) =>
                    !item.requiresRole ||
                    (Array.isArray(item.requiresRole)
                      ? item.requiresRole
                      : [item.requiresRole]
                    ).some(
                      (r) =>
                        r === user?.hierarchyRole ||
                        // A Manager acting as Head of Department sees
                        // everything a Head of Department does.
                        (r === "head_of_department" &&
                          isHeadOfDepartment(user)),
                    ),
                ).map((item) => {
                  if (item.children && item.children.length > 0) {
                    const isBranchActive = item.children.some((c) =>
                      pathname.startsWith(c.url),
                    );
                    return (
                      <Collapsible
                        key={item.title}
                        defaultOpen={isBranchActive}
                        className="group/collapsible"
                      >
                        <SidebarMenuItem>
                          <CollapsibleTrigger asChild>
                            <SidebarMenuButton className="hover:bg-sidebar-accent/50 text-sidebar-foreground">
                              <item.icon className="mr-2 h-4 w-4" />
                              {!collapsed && (
                                <>
                                  <span className="flex-1 text-left">
                                    {item.title}
                                  </span>
                                  <ChevronDown className="h-4 w-4 transition-transform group-data-[state=open]/collapsible:rotate-180" />
                                </>
                              )}
                            </SidebarMenuButton>
                          </CollapsibleTrigger>
                          {!collapsed && (
                            <CollapsibleContent>
                              <SidebarMenuSub>
                                {item.children.map((c) => (
                                  <SidebarMenuSubItem key={c.url}>
                                    <SidebarMenuSubButton asChild>
                                      <NavLink
                                        to={c.url}
                                        className="hover:bg-sidebar-accent/50 text-sidebar-foreground"
                                        activeClassName="bg-sidebar-accent text-sidebar-accent-foreground font-medium"
                                      >
                                        <span>{c.title}</span>
                                      </NavLink>
                                    </SidebarMenuSubButton>
                                  </SidebarMenuSubItem>
                                ))}
                              </SidebarMenuSub>
                            </CollapsibleContent>
                          )}
                        </SidebarMenuItem>
                      </Collapsible>
                    );
                  }
                  return (
                    <SidebarMenuItem key={item.title + item.url}>
                      <SidebarMenuButton asChild>
                        <NavLink
                          to={item.url!}
                          end={item.url === "/"}
                          className="hover:bg-sidebar-accent/50 text-sidebar-foreground"
                          activeClassName="bg-sidebar-accent text-sidebar-accent-foreground font-medium"
                        >
                          <item.icon className="mr-2 h-4 w-4" />
                          {!collapsed && <span>{item.title}</span>}
                        </NavLink>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>

        <SidebarFooter className="border-t border-sidebar-border">
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton asChild>
                <NavLink
                  to="/notifications"
                  className="hover:bg-sidebar-accent/50 text-sidebar-foreground"
                  activeClassName="bg-sidebar-accent text-sidebar-accent-foreground"
                >
                  <Bell className="mr-2 h-4 w-4" />
                  {!collapsed && <span>Notifications</span>}
                </NavLink>
              </SidebarMenuButton>
            </SidebarMenuItem>
            <SidebarMenuItem>
              <SidebarMenuButton asChild>
                <NavLink
                  to="/settings"
                  className="hover:bg-sidebar-accent/50 text-sidebar-foreground"
                  activeClassName="bg-sidebar-accent text-sidebar-accent-foreground"
                >
                  <Settings className="mr-2 h-4 w-4" />
                  {!collapsed && <span>Settings</span>}
                </NavLink>
              </SidebarMenuButton>
            </SidebarMenuItem>
            <SidebarMenuItem>
              <SidebarMenuButton
                className="hover:bg-sidebar-accent/50 text-sidebar-foreground cursor-pointer"
                onClick={logout}
              >
                <LogOut className="mr-2 h-4 w-4" />
                {!collapsed && <span>Sign Out</span>}
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarFooter>
      </Sidebar>
    );
  }

  if (!currentModule) {
    return (
      <Sidebar collapsible="icon">
        <div className="p-4 border-b border-sidebar-border">
          <div className="w-9 h-9 rounded-lg bg-muted animate-pulse mx-auto" />
        </div>
        <SidebarContent className="pt-2" />
        <SidebarFooter className="border-t border-sidebar-border">
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton
                className="hover:bg-sidebar-accent/50 text-sidebar-foreground cursor-pointer"
                onClick={logout}
              >
                <LogOut className="mr-2 h-4 w-4" />
                {!collapsed && <span>Sign Out</span>}
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarFooter>
      </Sidebar>
    );
  }

  const Icon = currentModule.icon;

  const navItems = (
    NAV_BY_MODULE[currentModule.id] ?? [
      { title: "Dashboard", url: "/dashboard", icon: LayoutDashboard },
    ]
  ).filter(
    (n) =>
      (!n.adminOnly || isAdmin) &&
      (!n.ownerOnly || user?.userType === "tenant"),
  );

  return (
    <Sidebar collapsible="icon">
      {/* Brand */}
      <div className="p-4 border-b border-sidebar-border">
        {!collapsed ? (
          <div className="flex items-center gap-3">
            <div className="relative h-9 w-9 shrink-0">
              {isLoadingDashboard ? (
                <Loader2 className="absolute inset-0 m-auto h-4 w-4 animate-spin text-sidebar-foreground" />
              ) : (
                <img
                  src="/favicon.png"
                  alt=""
                  className="h-10 w-10 rounded-lg object-contain"
                />
              )}
            </div>
            <div className="min-w-0">
              <h1 className="text-sm font-bold text-sidebar-accent-foreground tracking-tight truncate">
                Lexora
              </h1>
              <p className="text-[10px] text-sidebar-foreground/60 truncate">
                {currentModule.shortName}
              </p>
            </div>
          </div>
        ) : (
          <img
            src="/favicon.png"
            alt="Lexora"
            className="mx-auto h-10 w-10 rounded-lg object-contain"
          />
        )}
      </div>

      <SidebarContent className="pt-2">
        <SidebarGroup>
          {!collapsed && (
            <SidebarGroupLabel>{currentModule.shortName}</SidebarGroupLabel>
          )}
          <SidebarGroupContent>
            <SidebarMenu>
              {navItems.map((item) => {
                if (item.children && item.children.length > 0) {
                  const kids = item.children.filter(
                    (c) =>
                      (!c.adminOnly || isAdmin) &&
                      (!c.employeeOnly || !isAdmin),
                  );
                  const isBranchActive = kids.some((c) =>
                    pathname.startsWith(c.url),
                  );
                  return (
                    <Collapsible
                      key={item.title}
                      defaultOpen={isBranchActive}
                      className="group/collapsible"
                    >
                      <SidebarMenuItem>
                        <CollapsibleTrigger asChild>
                          <SidebarMenuButton className="hover:bg-sidebar-accent/50 text-sidebar-foreground">
                            <item.icon className="mr-2 h-4 w-4" />
                            {!collapsed && (
                              <>
                                <span className="flex-1 text-left">
                                  {item.title}
                                </span>
                                <ChevronDown className="h-4 w-4 transition-transform group-data-[state=open]/collapsible:rotate-180" />
                              </>
                            )}
                          </SidebarMenuButton>
                        </CollapsibleTrigger>
                        {!collapsed && (
                          <CollapsibleContent>
                            <SidebarMenuSub>
                              {kids.map((c) => (
                                <SidebarMenuSubItem key={c.url}>
                                  <SidebarMenuSubButton asChild>
                                    <NavLink
                                      to={c.url}
                                      className="hover:bg-sidebar-accent/50 text-sidebar-foreground"
                                      activeClassName="bg-sidebar-accent text-sidebar-accent-foreground font-medium"
                                    >
                                      <span>{c.title}</span>
                                    </NavLink>
                                  </SidebarMenuSubButton>
                                </SidebarMenuSubItem>
                              ))}
                            </SidebarMenuSub>
                          </CollapsibleContent>
                        )}
                      </SidebarMenuItem>
                    </Collapsible>
                  );
                }
                return (
                  <SidebarMenuItem key={item.title + item.url}>
                    <SidebarMenuButton asChild>
                      <NavLink
                        to={item.url!}
                        end={item.url === "/"}
                        className="hover:bg-sidebar-accent/50 text-sidebar-foreground"
                        activeClassName="bg-sidebar-accent text-sidebar-accent-foreground font-medium"
                      >
                        <item.icon className="mr-2 h-4 w-4" />
                        {!collapsed && <span>{item.title}</span>}
                      </NavLink>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="border-t border-sidebar-border">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton asChild>
              <NavLink
                to="/support"
                className="hover:bg-sidebar-accent/50 text-sidebar-foreground"
                activeClassName="bg-sidebar-accent text-sidebar-accent-foreground"
              >
                <LifeBuoy className="mr-2 h-4 w-4" />
                {!collapsed && <span>Platform Support</span>}
              </NavLink>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton asChild>
              <NavLink
                to="/notifications"
                className="hover:bg-sidebar-accent/50 text-sidebar-foreground"
                activeClassName="bg-sidebar-accent text-sidebar-accent-foreground"
              >
                <Bell className="mr-2 h-4 w-4" />
                {!collapsed && <span>Notifications</span>}
              </NavLink>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton asChild>
              <NavLink
                to="/settings"
                className="hover:bg-sidebar-accent/50 text-sidebar-foreground"
                activeClassName="bg-sidebar-accent text-sidebar-accent-foreground"
              >
                <Settings className="mr-2 h-4 w-4" />
                {!collapsed && <span>Settings</span>}
              </NavLink>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton
              className="hover:bg-sidebar-accent/50 text-sidebar-foreground cursor-pointer"
              onClick={logout}
            >
              <LogOut className="mr-2 h-4 w-4" />
              {!collapsed && <span>Sign Out</span>}
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}
