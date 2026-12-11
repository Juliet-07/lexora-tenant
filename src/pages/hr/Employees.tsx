import { defaultCurrency, withBase } from "@/lib/currency";
import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Users,
  UserPlus,
  Search,
  Briefcase,
  MapPin,
  Mail,
  Phone,
  Plus,
  Globe,
  UsersRound,
  Trash2,
  Loader2,
  Pencil,
  ClipboardCheck,
  Calculator,
  ArrowRightLeft,
  Download,
} from "lucide-react";
import { toast } from "sonner";
import { leadsTeam } from "@/lib/hr/hierarchy";
import {
  fetchEmployees,
  fetchEmployeeStats,
  fetchTeams,
  fetchLocations,
  createEmployee,
  updateEmployee,
  deleteEmployee,
  createTeam,
  createLocation,
  deleteTeam,
  deleteLocation,
  updateTeam,
  updateLocation,
  calculateGrossUp,
  type Employee,
  type HrTeam,
  type HrLocation,
  type CreateEmployeeDto,
  type EmploymentStatus,
  fetchEmployeesByHierarchyRole,
  promoteManagerToHeadOfDepartment,
  fetchDirectReportsOf,
  STAFF_ROLES,
  isStaffRoleSelected,
  toggleStaffRole,
  updateEmployeeStaffRoles,
} from "@/lib/hr/hr-api";
import {
  EMPLOYEE_LIST_COLUMNS,
  DEFAULT_EMPLOYEE_LIST_COLUMN_IDS,
  downloadEmployeeListReport,
} from "@/lib/hr/employeeListReport";
import { EmployeeDetailSheet } from "@/components/hr/EmployeeDetailSheet";
import OnboardingDocumentsTab from "./OnboardingDocuments";
import { useAuth } from "@/contexts/AuthContext";
import { useModule } from "@/contexts/ModuleContext";

// ─── Helpers ──────────────────────────────────────────────────

const STATUS_COLOR: Record<string, string> = {
  active: "bg-success/10 text-success border-success/20",
  probation: "bg-info/10 text-info border-info/20",
  on_leave: "bg-warning/10 text-warning border-warning/20",
  suspended: "bg-orange-100 text-orange-700 border-orange-200",
  terminated: "bg-destructive/10 text-destructive border-destructive/20",
  resigned: "bg-muted text-muted-foreground",
};

const STATUS_LABEL: Record<string, string> = {
  active: "Active",
  probation: "Probation",
  on_leave: "On Leave",
  suspended: "Suspended",
  terminated: "Terminated",
  resigned: "Resigned",
};

const SALARY_CURRENCIES = [
  "USD",
  "EUR",
  "GBP",
  "NGN",
  "RWF",
  "KES",
  "ZAR",
  "GHS",
  "INR",
  "JPY",
];

const initials = (f: string, l: string) =>
  `${f[0] ?? ""}${l[0] ?? ""}`.toUpperCase();

const getTeamName = (e: Employee) =>
  typeof e.teamId === "object" && e.teamId !== null
    ? (e.teamId as HrTeam).name
    : null;

const getLocationName = (e: Employee) =>
  typeof e.locationId === "object" && e.locationId !== null
    ? (e.locationId as HrLocation).name
    : null;

// ─── Component ────────────────────────────────────────────────

export default function HREmployees() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { subscription, refetchDashboard } = useModule();

  // Seat usage against the plan's user limit — mirrors the backend's
  // own EmployeeService#enforceUserLimit so "Add Employee" can be
  // disabled before a doomed request round-trips, rather than only
  // after. `undefined` (dashboard not loaded yet) is treated as "not
  // full" so the button isn't wrongly disabled on first paint; the
  // backend still enforces the real limit either way.
  const seatsUsed = subscription?.seatsUsed;
  const maxSeats = subscription?.maxUsers;
  const seatsFull =
    seatsUsed !== undefined && maxSeats !== undefined && seatsUsed >= maxSeats;

  const [tab, setTab] = useState("employees");
  const [search, setSearch] = useState("");
  const [teamFilter, setTeamFilter] = useState("all");
  const [locFilter, setLocFilter] = useState("all");

  // Dialog state
  const [empOpen, setEmpOpen] = useState(false);
  const [teamOpen, setTeamOpen] = useState(false);
  const [locOpen, setLocOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [exportColumnIds, setExportColumnIds] = useState<string[]>(
    DEFAULT_EMPLOYEE_LIST_COLUMN_IDS,
  );

  // Delete confirmation state
  const [deleteTeamTarget, setDeleteTeamTarget] = useState<HrTeam | null>(null);
  const [deleteLocTarget, setDeleteLocTarget] = useState<HrLocation | null>(
    null,
  );
  const [deleteEmpTarget, setDeleteEmpTarget] = useState<Employee | null>(null);
  const [selectedEmployee, setSelectedEmployee] = useState<Employee | null>(
    null,
  );
  const [editAccessTarget, setEditAccessTarget] = useState<Employee | null>(
    null,
  );

  // Edit-employee state — when set, the Add Employee dialog switches into
  // edit mode for this employee instead of creating a new one.
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingOriginal, setEditingOriginal] =
    useState<CreateEmployeeDto | null>(null);
  const isEditingOwner =
    editingId !== null && editingOriginal?.hierarchyRole === "owner";

  // Forms
  const EMPTY_EMP: CreateEmployeeDto = {
    firstName: "",
    lastName: "",
    email: "",
    phone: "",
    jobTitle: "",
    gender: undefined,
    teamId: "",
    additionalTeamIds: [],
    locationId: "",
    employmentType: "full_time",
    roleLevel: "regular",
    startDate: new Date().toISOString().slice(0, 10),
    salary: undefined,
    salaryCurrency: defaultCurrency(),
    taxId: undefined,
    allowances: [],
    reportsToManagerId: undefined,
    hierarchyRole: "regular",
    actsAsHod: false,
    reportsToOwner: false,
    staffRoles: [],
  };
  const [empForm, setEmpForm] = useState<CreateEmployeeDto>(EMPTY_EMP);
  const [teamForm, setTeamForm] = useState({
    name: "",
    description: "",
  });
  const [locForm, setLocForm] = useState({ name: "", country: "", city: "" });

  const [salaryEntryMode, setSalaryEntryMode] = useState<
    "basic" | "net_target"
  >("basic");
  const [netTargetInput, setNetTargetInput] = useState("");
  const [replacingHodForTeam, setReplacingHodForTeam] = useState<HrTeam | null>(
    null,
  );

  // Populate the Add/Edit dialog from an existing employee and switch it
  // into edit mode. Only fields the admin's "Add Employee" form already
  // exposes are editable here — anything self-reported by the employee
  // (DOB, nationality, address, emergency contact, bank details, etc.)
  // stays off this form, matching the self-service profile endpoint.
  const openEditDialog = (emp: Employee) => {
    const teamId: string =
      typeof emp.teamId === "object" && emp.teamId !== null
        ? emp.teamId._id
        : ((emp.teamId as string | null) ?? "");
    const locationId: string =
      typeof emp.locationId === "object" && emp.locationId !== null
        ? emp.locationId._id
        : ((emp.locationId as string | null) ?? "");
    const reportsToManagerId: string | undefined =
      typeof emp.reportsToManagerId === "object" &&
      emp.reportsToManagerId !== null
        ? emp.reportsToManagerId._id
        : ((emp.reportsToManagerId as string | null) ?? undefined);

    const form: CreateEmployeeDto = {
      firstName: emp.firstName,
      lastName: emp.lastName,
      email: emp.email,
      phone: emp.phone ?? "",
      jobTitle: emp.jobTitle,
      gender: emp.gender ?? undefined,
      teamId,
      additionalTeamIds: (emp.additionalTeamIds ?? []).map((t: any) =>
        typeof t === "object" && t !== null ? t._id : String(t),
      ),
      locationId,
      employmentType: emp.employmentType ?? "full_time",
      hierarchyRole: emp.hierarchyRole ?? "regular",
      actsAsHod: !!emp.actsAsHod,
      reportsToManagerId,
      // A regular employee with no manager who reports to the owner.
      reportsToOwner:
        emp.hierarchyRole === "regular" &&
        !reportsToManagerId &&
        !!emp.reportsToTenantId,
      startDate: emp.startDate
        ? emp.startDate.slice(0, 10)
        : new Date().toISOString().slice(0, 10),
      probationEndDate: emp.probationEndDate
        ? emp.probationEndDate.slice(0, 10)
        : undefined,
      salary: emp.salary ?? undefined,
      salaryCurrency: emp.salaryCurrency ?? "RWF",
      taxId: emp.taxId ?? undefined,
      allowances: emp.allowances ?? [],
      staffRoles: emp.roles ?? [],
    };

    setEditingId(emp._id);
    setEditingOriginal(form);
    setEmpForm(form);
    setSalaryEntryMode("basic");
    setNetTargetInput("");
    setEmpOpen(true);
  };

  // ── Queries ───────────────────────────────────────────────

  const { data: statsData } = useQuery({
    queryKey: ["hr-stats"],
    queryFn: fetchEmployeeStats,
    staleTime: 60_000,
  });

  const { data: empData, isLoading: empLoading } = useQuery({
    queryKey: ["hr-employees", teamFilter, locFilter, search],
    queryFn: () =>
      fetchEmployees({
        limit: 200,
        teamId: teamFilter !== "all" ? teamFilter : undefined,
        locationId: locFilter !== "all" ? locFilter : undefined,
        search: search || undefined,
      }),
    staleTime: 30_000,
  });

  // Terminated/resigned employees — excluded from the regular directory
  // above by default, surfaced here as their own read-only view instead
  // of being deleted or mixed in with active headcount.
  const { data: archivedData, isLoading: archivedLoading } = useQuery({
    queryKey: ["hr-employees-archived"],
    queryFn: () => fetchEmployees({ limit: 200, archived: true }),
    enabled: tab === "archived",
    staleTime: 30_000,
  });
  const archivedEmployees = archivedData?.items ?? [];

  const { data: teams = [], isLoading: teamsLoading } = useQuery({
    queryKey: ["hr-teams"],
    queryFn: fetchTeams,
    staleTime: 60_000,
  });

  const { data: locations = [], isLoading: locsLoading } = useQuery({
    queryKey: ["hr-locations"],
    queryFn: fetchLocations,
    staleTime: 60_000,
  });

  const employees = empData?.items ?? [];

  const pickerTargetRole =
    empForm.hierarchyRole === "manager" ? "head_of_department" : "manager";

  const { data: managerOptions = [], isLoading: managerOptionsLoading } =
    useQuery({
      queryKey: ["hr-employees-by-role", pickerTargetRole],
      queryFn: () => fetchEmployeesByHierarchyRole(pickerTargetRole),
      enabled: empOpen && empForm.hierarchyRole !== "head_of_department",
      staleTime: 30_000,
    });

  // A manager / HoD can be picked for a team they lead — their own team or
  // one of the extra teams they also lead.
  const managerOptionsForSelectedTeam = useMemo(
    () => managerOptions.filter((e) => leadsTeam(e, empForm.teamId)),
    [managerOptions, empForm.teamId],
  );

  const otherTeamsForLeading = useMemo(
    () => teams.filter((t) => t._id !== empForm.teamId),
    [teams, empForm.teamId],
  );

  // Names of the extra teams someone also leads, for the directory.
  const extraTeamNames = (e: Employee): string[] =>
    (e.additionalTeamIds ?? [])
      .map((id) => teams.find((t) => t._id === String(id))?.name)
      .filter((n): n is string => !!n);

  // ── Mutations ─────────────────────────────────────────────
  const createEmpMutation = useMutation({
    mutationFn: createEmployee,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["hr-employees"] });
      queryClient.invalidateQueries({ queryKey: ["hr-stats"] });
      refetchDashboard(); // keep the seat-usage badge current right away
      setEmpOpen(false);
      setEmpForm(EMPTY_EMP);
      setSalaryEntryMode("basic");
      setNetTargetInput("");
      toast.success("Employee added. Login credentials sent to their email.");
    },
    onError: (err: any) =>
      toast.error(err?.response?.data?.message ?? "Failed to add employee"),
  });

  const updateEmpMutation = useMutation({
    mutationFn: ({
      id,
      dto,
    }: {
      id: string;
      dto: Partial<CreateEmployeeDto>;
    }) => updateEmployee(id, dto),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["hr-employees"] });
      queryClient.invalidateQueries({ queryKey: ["hr-stats"] });
      refetchDashboard(); // employmentStatus edits can free or occupy a seat
      setEmpOpen(false);
      setEditingId(null);
      setEditingOriginal(null);
      setEmpForm(EMPTY_EMP);
      setSalaryEntryMode("basic");
      setNetTargetInput("");
      toast.success("Employee updated.");
    },
    onError: (err: any) =>
      toast.error(err?.response?.data?.message ?? "Failed to update employee"),
  });

  const createTeamMutation = useMutation({
    mutationFn: createTeam,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["hr-teams"] });
      queryClient.invalidateQueries({ queryKey: ["hr-stats"] });
      setTeamOpen(false);
      setTeamForm({ name: "", description: "" });
      toast.success("Team created.");
    },
    onError: (err: any) =>
      toast.error(err?.response?.data?.message ?? "Failed to create team"),
  });

  const updateTeamMutation = useMutation({
    mutationFn: ({ id, dto }: { id: string; dto: { isAuditTeam?: boolean } }) =>
      updateTeam(id, dto),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ["hr-teams"] });
      toast.success(
        variables.dto.isAuditTeam ? "Set as the Audit team." : "Team updated.",
      );
    },
    onError: (err: any) =>
      toast.error(err?.response?.data?.message ?? "Failed to update team"),
  });

  const createLocMutation = useMutation({
    mutationFn: createLocation,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["hr-locations"] });
      queryClient.invalidateQueries({ queryKey: ["hr-stats"] });
      setLocOpen(false);
      setLocForm({ name: "", country: "", city: "" });
      toast.success("Location added.");
    },
    onError: (err: any) =>
      toast.error(err?.response?.data?.message ?? "Failed to add location"),
  });

  const deleteTeamMutation = useMutation({
    mutationFn: (id: string) => deleteTeam(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["hr-teams"] });
      queryClient.invalidateQueries({ queryKey: ["hr-stats"] });
      setDeleteTeamTarget(null);
      toast.success("Team removed.");
    },
    onError: (err: any) =>
      toast.error(err?.response?.data?.message ?? "Failed to remove team"),
  });

  const deleteLocMutation = useMutation({
    mutationFn: (id: string) => deleteLocation(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["hr-locations"] });
      queryClient.invalidateQueries({ queryKey: ["hr-stats"] });
      setDeleteLocTarget(null);
      toast.success("Location removed.");
    },
    onError: (err: any) =>
      toast.error(err?.response?.data?.message ?? "Failed to remove location"),
  });

  const deleteEmpMutation = useMutation({
    mutationFn: (id: string) => deleteEmployee(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["hr-employees"] });
      queryClient.invalidateQueries({ queryKey: ["hr-stats"] });
      refetchDashboard(); // deleting frees a seat
      setDeleteEmpTarget(null);
      toast.success("Employee record deleted.");
    },
    // Surfaces the backend's specific guard message (direct reports,
    // payroll history, outstanding loan, Owner record) rather than a
    // generic failure.
    onError: (err: any) =>
      toast.error(err?.response?.data?.message ?? "Failed to delete employee"),
  });

  const grossUpMutation = useMutation({
    mutationFn: calculateGrossUp,
    onSuccess: (result) => {
      setEmpForm((f) => ({
        ...f,
        salary: result.grossSalary,
        salaryCurrency: result.currency,
      }));
      toast.success(
        `Basic salary set to ${result.grossSalary.toLocaleString()} ${result.currency} to achieve that net target.`,
      );
    },
    onError: (err: any) =>
      toast.error(
        err?.response?.data?.message ??
          "Could not calculate gross salary — make sure a payroll policy exists for this location.",
      ),
  });

  const promoteMutation = useMutation({
    mutationFn: promoteManagerToHeadOfDepartment,
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ["hr-teams"] });
      queryClient.invalidateQueries({ queryKey: ["hr-employees"] });
      setReplacingHodForTeam(null);
      toast.success(
        `${result.newHod.firstName} ${result.newHod.lastName} is now Head of Department.` +
          (result.reassignedRegulars > 0
            ? ` ${result.reassignedRegulars} employee(s) reassigned.`
            : ""),
      );
    },
    onError: (err: any) =>
      toast.error(err?.response?.data?.message ?? "Failed to promote"),
  });

  // Diff the edit form against the employee's values when the dialog was
  // opened, so we only PATCH fields that actually changed. This matters
  // most for hierarchyRole/reportsToManagerId/teamId/locationId — sending
  // those unchanged can trip up backend reporting-chain validation or
  // (for an Owner, who has neither) fail casting an empty string.
  const buildUpdateDto = (): Partial<CreateEmployeeDto> => {
    if (!editingOriginal) return empForm;
    const dto: Partial<CreateEmployeeDto> = {};
    (Object.keys(empForm) as (keyof CreateEmployeeDto)[]).forEach((key) => {
      const next = empForm[key];
      const prev = editingOriginal[key];
      if (JSON.stringify(next) !== JSON.stringify(prev)) {
        (dto as any)[key] = next;
      }
    });
    // Never send an empty-string id — it fails ObjectId casting.
    if (!dto.teamId) delete dto.teamId;
    if (!dto.locationId) delete dto.locationId;
    if (!dto.reportsToManagerId) delete dto.reportsToManagerId;
    return dto;
  };

  const closeEmpDialog = () => {
    setEmpOpen(false);
    setEditingId(null);
    setEditingOriginal(null);
    setEmpForm(EMPTY_EMP);
    setSalaryEntryMode("basic");
    setNetTargetInput("");
  };

  // ── Stats ─────────────────────────────────────────────────
  // Headcount = everyone currently on the books (not terminated/
  // resigned) — matches the directory's default exclusion, not the raw
  // total of every employee record that's ever existed.
  const headcount = statsData?.activeHeadcount ?? employees.length;
  const teamCount = statsData?.teamCount ?? teams.length;
  const locationCount = statsData?.locationCount ?? locations.length;
  const archivedStatCount = statsData?.archivedCount ?? 0;

  // ─────────────────────────────────────────────────────────
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Employees</h1>
          <p className="text-sm text-muted-foreground">
            {headcount} people across {teamCount} team
            {teamCount !== 1 ? "s" : ""} and {locationCount} location
            {locationCount !== 1 ? "s" : ""}.
          </p>
        </div>
        {seatsUsed !== undefined && maxSeats !== undefined && (
          <Badge
            variant="outline"
            className={
              seatsFull
                ? "bg-destructive/10 text-destructive border-destructive/20"
                : seatsUsed >= maxSeats - 1
                  ? "bg-amber-50 text-amber-700 border-amber-200"
                  : "bg-muted text-muted-foreground"
            }
          >
            {seatsUsed} / {maxSeats} seats used
          </Badge>
        )}
      </div>

      {seatsFull && (
        <Card className="border-destructive/30 bg-destructive/5">
          <CardContent className="p-4 text-sm text-destructive">
            You've used all {maxSeats} seats on your current plan. Upgrade your
            plan, or offboard someone no longer with the company, to add another
            team member.
          </CardContent>
        </Card>
      )}

      {/* Stat cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            label: "Headcount",
            value: headcount,
            icon: Users,
            tone: "from-primary to-secondary",
          },
          {
            label: "Teams",
            value: teamCount,
            icon: UsersRound,
            tone: "from-violet-500 to-purple-500",
          },
          {
            label: "Locations",
            value: locationCount,
            icon: Globe,
            tone: "from-emerald-500 to-teal-500",
          },
          {
            label: "Archived",
            value: archivedStatCount,
            icon: Briefcase,
            tone: "from-amber-500 to-orange-500",
          },
        ].map((s) => (
          <Card key={s.label}>
            <CardContent className="p-5 flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground uppercase tracking-wide">
                  {s.label}
                </p>
                <p className="text-2xl font-bold mt-1">{s.value}</p>
              </div>
              <div
                className={`h-10 w-10 rounded-lg bg-gradient-to-br ${s.tone} flex items-center justify-center`}
              >
                <s.icon className="h-5 w-5 text-white" />
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="employees">Employees</TabsTrigger>
          <TabsTrigger value="archived">Archived</TabsTrigger>
          <TabsTrigger value="teams">Teams</TabsTrigger>
          <TabsTrigger value="locations">Locations</TabsTrigger>
        </TabsList>

        {/* ── Employees tab ── */}
        <TabsContent value="employees" className="space-y-4 mt-4">
          <Card>
            <CardContent className="p-4 flex flex-wrap gap-3 items-center">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  className="pl-9"
                  placeholder="Search by name, email, role…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              <Select value={teamFilter} onValueChange={setTeamFilter}>
                <SelectTrigger className="w-[180px]">
                  <SelectValue placeholder="All teams" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All teams</SelectItem>
                  {teams.map((t) => (
                    <SelectItem key={t._id} value={t._id}>
                      {t.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={locFilter} onValueChange={setLocFilter}>
                <SelectTrigger className="w-[200px]">
                  <SelectValue placeholder="All locations" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All locations</SelectItem>
                  {locations.map((l) => (
                    <SelectItem key={l._id} value={l._id}>
                      {l.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                variant="outline"
                onClick={() => setExportOpen(true)}
                disabled={employees.length === 0}
              >
                <Download className="h-4 w-4 mr-2" /> Download List
              </Button>
              <Button
                className="bg-gradient-to-r from-primary to-secondary"
                disabled={seatsFull}
                onClick={() => {
                  if (seatsFull)
                    return toast.error(
                      `You've used all ${maxSeats} seats on your current plan. Upgrade your plan to add more team members.`,
                    );
                  if (teams.length === 0)
                    return toast.error("Create a team first.");
                  if (locations.length === 0)
                    return toast.error("Create a location first.");
                  setEmpOpen(true);
                }}
              >
                <UserPlus className="h-4 w-4 mr-2" /> Add Employee
              </Button>
            </CardContent>
          </Card>

          {empLoading ? (
            <div className="flex items-center justify-center h-48 gap-3 text-muted-foreground">
              <Loader2 className="h-5 w-5 animate-spin" />
              <span className="text-sm">Loading employees…</span>
            </div>
          ) : employees.length === 0 ? (
            <Card>
              <CardContent className="p-10 text-center text-sm text-muted-foreground">
                {search || teamFilter !== "all" || locFilter !== "all"
                  ? "No employees match your filters."
                  : "No employees yet. Add your first employee."}
              </CardContent>
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {employees.map((emp) => {
                const teamName = getTeamName(emp);
                const locName = getLocationName(emp);
                return (
                  <Card
                    key={emp._id}
                    onClick={() => setSelectedEmployee(emp)}
                    className="hover:shadow-md transition-shadow border-l-4 border-l-primary/40 cursor-pointer"
                  >
                    <CardContent className="p-5">
                      <div className="flex items-start gap-3">
                        <Avatar className="h-12 w-12 shrink-0">
                          <AvatarFallback className="bg-gradient-to-br from-primary to-secondary text-white font-semibold">
                            {initials(emp.firstName, emp.lastName)}
                          </AvatarFallback>
                        </Avatar>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="font-semibold text-sm truncate">
                              {emp.firstName} {emp.lastName}
                            </h3>
                            <Badge
                              variant="outline"
                              className={`text-[10px] ${STATUS_COLOR[emp.employmentStatus] ?? ""}`}
                            >
                              {STATUS_LABEL[emp.employmentStatus] ??
                                emp.employmentStatus}
                            </Badge>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-sm text-muted-foreground truncate">
                              {emp.jobTitle}
                            </p>
                            <div className="flex items-center gap-1 shrink-0">
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-6 px-2 text-xs"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openEditDialog(emp);
                                }}
                              >
                                <Pencil className="h-3 w-3 mr-1" /> Edit
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-6 px-2 text-xs"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setEditAccessTarget(emp);
                                }}
                              >
                                <Pencil className="h-3 w-3 mr-1" /> Access
                              </Button>
                              {emp.hierarchyRole !== "owner" && (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="h-6 px-2 text-xs text-destructive hover:text-destructive"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setDeleteEmpTarget(emp);
                                  }}
                                >
                                  <Trash2 className="h-3 w-3" />
                                </Button>
                              )}
                            </div>
                          </div>
                          {emp.roles && emp.roles.length > 0 && (
                            <div className="flex flex-wrap gap-1 mt-1.5">
                              {/* Dedupe to one badge per merged role (an
                                  employee with a legacy grc_compliance_officer
                                  value — now folded into risk_officer's
                                  aliases — shows one "Risk/Compliance
                                  Officer" badge, not two). */}
                              {Array.from(
                                new Map(
                                  emp.roles.map((roleValue) => {
                                    const role = STAFF_ROLES.find(
                                      (r) =>
                                        r.value === roleValue ||
                                        r.aliases?.includes(roleValue),
                                    );
                                    const key = role?.value ?? roleValue;
                                    return [key, role?.label ?? roleValue];
                                  }),
                                ).entries(),
                              ).map(([key, label]) => (
                                <Badge
                                  key={key}
                                  variant="outline"
                                  className="text-[10px] bg-primary/5 text-primary border-primary/20"
                                >
                                  {label}
                                </Badge>
                              ))}
                            </div>
                          )}
                          <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
                            {teamName && (
                              <span className="inline-flex items-center gap-1">
                                <UsersRound className="h-3 w-3" /> {teamName}
                                {extraTeamNames(emp).length > 0 && (
                                  <span
                                    className="text-primary"
                                    title={`Also leads: ${extraTeamNames(emp).join(", ")}`}
                                  >
                                    +{extraTeamNames(emp).length}
                                  </span>
                                )}
                              </span>
                            )}
                            {locName && (
                              <span className="inline-flex items-center gap-1">
                                <MapPin className="h-3 w-3" /> {locName}
                              </span>
                            )}
                            <span className="inline-flex items-center gap-1">
                              <Mail className="h-3 w-3" /> {emp.email}
                            </span>
                            {emp.phone && (
                              <span className="inline-flex items-center gap-1">
                                <Phone className="h-3 w-3" /> {emp.phone}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>

        {/* ── Archived tab — terminated / resigned employees ── */}
        <TabsContent value="archived" className="space-y-4 mt-4">
          {archivedLoading ? (
            <div className="flex items-center justify-center h-48 gap-3 text-muted-foreground">
              <Loader2 className="h-5 w-5 animate-spin" />
              <span className="text-sm">Loading archived employees…</span>
            </div>
          ) : archivedEmployees.length === 0 ? (
            <Card>
              <CardContent className="p-10 text-center text-sm text-muted-foreground">
                No terminated or resigned employees yet.
              </CardContent>
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {archivedEmployees.map((emp) => {
                const teamName = getTeamName(emp);
                const locName = getLocationName(emp);
                return (
                  <Card
                    key={emp._id}
                    onClick={() => setSelectedEmployee(emp)}
                    className="hover:shadow-md transition-shadow border-l-4 border-l-muted cursor-pointer opacity-80"
                  >
                    <CardContent className="p-5">
                      <div className="flex items-start gap-3">
                        <Avatar className="h-12 w-12 shrink-0">
                          <AvatarFallback className="bg-muted text-muted-foreground font-semibold">
                            {initials(emp.firstName, emp.lastName)}
                          </AvatarFallback>
                        </Avatar>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="font-semibold text-sm truncate">
                              {emp.firstName} {emp.lastName}
                            </h3>
                            <Badge
                              variant="outline"
                              className={`text-[10px] ${STATUS_COLOR[emp.employmentStatus] ?? ""}`}
                            >
                              {STATUS_LABEL[emp.employmentStatus] ??
                                emp.employmentStatus}
                            </Badge>
                          </div>
                          <p className="text-sm text-muted-foreground truncate">
                            {emp.jobTitle}
                          </p>
                          <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
                            {teamName && (
                              <span className="inline-flex items-center gap-1">
                                <UsersRound className="h-3 w-3" /> {teamName}
                                {extraTeamNames(emp).length > 0 && (
                                  <span
                                    className="text-primary"
                                    title={`Also leads: ${extraTeamNames(emp).join(", ")}`}
                                  >
                                    +{extraTeamNames(emp).length}
                                  </span>
                                )}
                              </span>
                            )}
                            {locName && (
                              <span className="inline-flex items-center gap-1">
                                <MapPin className="h-3 w-3" /> {locName}
                              </span>
                            )}
                            <span className="inline-flex items-center gap-1">
                              <Mail className="h-3 w-3" /> {emp.email}
                            </span>
                            {emp.endDate && (
                              <span className="inline-flex items-center gap-1">
                                Left {emp.endDate.slice(0, 10)}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>

        {/* ── Teams tab ── */}
        <TabsContent value="teams" className="space-y-4 mt-4">
          <div className="flex justify-between items-center">
            <p className="text-sm text-muted-foreground">
              Teams are equivalent to departments. Employees must be assigned to
              a team.
            </p>
            <Button
              className="bg-gradient-to-r from-primary to-secondary"
              onClick={() => setTeamOpen(true)}
            >
              <Plus className="h-4 w-4 mr-2" /> New Team
            </Button>
          </div>

          {teamsLoading ? (
            <div className="flex items-center gap-2 text-muted-foreground text-sm">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading teams…
            </div>
          ) : teams.length === 0 ? (
            <Card>
              <CardContent className="p-10 text-center text-sm text-muted-foreground">
                No teams yet. Create your first team before adding employees.
              </CardContent>
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {teams.map((t) => (
                <Card key={t._id}>
                  <CardContent className="p-5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <UsersRound className="h-4 w-4 text-primary" />
                          <h3 className="font-semibold">{t.name}</h3>
                          <Badge variant="secondary">{t.memberCount}</Badge>
                          {t.isAuditTeam && (
                            <Badge className="bg-primary/10 text-primary border-primary/20">
                              <ClipboardCheck className="h-3 w-3 mr-1" />
                              Audit team
                            </Badge>
                          )}
                        </div>
                        {t.description && (
                          <p className="text-xs text-muted-foreground mt-1">
                            {t.description}
                          </p>
                        )}
                        {t.headOfDepartment ? (
                          <div className="flex items-center justify-between mt-2">
                            <p className="text-xs flex items-center gap-1">
                              <span className="text-muted-foreground">
                                Head of Department:
                              </span>{" "}
                              <span className="font-medium">
                                {t.headOfDepartment.firstName}{" "}
                                {t.headOfDepartment.lastName}
                              </span>
                              {t.headOfDepartment.actsAsHod && (
                                <Badge
                                  variant="outline"
                                  className="ml-1 text-[10px] px-1.5 py-0"
                                  title="A Manager acting as Head of Department — this team has no separate HOD. To change it, edit that manager."
                                >
                                  Manager · acting
                                </Badge>
                              )}
                              {t.headOfDepartment.leadsMultipleTeams && (
                                <Badge
                                  variant="outline"
                                  className="ml-1 text-[10px] px-1.5 py-0"
                                  title="This person leads more than one team."
                                >
                                  Leads several teams
                                </Badge>
                              )}
                            </p>
                            {/* Replacing promotes a Manager over a real HoD;
                                an acting HoD is changed by editing the
                                manager instead. */}
                            {!t.headOfDepartment.actsAsHod && (
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-6 px-2 text-xs"
                                onClick={() => setReplacingHodForTeam(t)}
                              >
                                <ArrowRightLeft className="h-3 w-3 mr-1" />{" "}
                                Replace
                              </Button>
                            )}
                          </div>
                        ) : (
                          <p className="text-xs mt-2 text-warning">
                            No Head of Department assigned yet.
                          </p>
                        )}
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-6 px-2 text-xs mt-2"
                          disabled={updateTeamMutation.isPending}
                          onClick={() =>
                            updateTeamMutation.mutate({
                              id: t._id,
                              dto: { isAuditTeam: !t.isAuditTeam },
                            })
                          }
                        >
                          <ClipboardCheck className="h-3 w-3 mr-1" />
                          {t.isAuditTeam
                            ? "Unset as Audit team"
                            : "Set as Audit team"}
                        </Button>
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 shrink-0"
                        onClick={() => setDeleteTeamTarget(t)}
                      >
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        {/* ── Locations tab ── */}
        <TabsContent value="locations" className="space-y-4 mt-4">
          <div className="flex justify-between items-center">
            <p className="text-sm text-muted-foreground">
              Locations support businesses that operate across multiple
              countries.
            </p>
            <Button
              className="bg-gradient-to-r from-primary to-secondary"
              onClick={() => setLocOpen(true)}
            >
              <Plus className="h-4 w-4 mr-2" /> New Location
            </Button>
          </div>

          {locsLoading ? (
            <div className="flex items-center gap-2 text-muted-foreground text-sm">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading locations…
            </div>
          ) : locations.length === 0 ? (
            <Card>
              <CardContent className="p-10 text-center text-sm text-muted-foreground">
                No locations yet. Create your first location before adding
                employees.
              </CardContent>
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {locations.map((l) => (
                <Card key={l._id}>
                  <CardContent className="p-5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <MapPin className="h-4 w-4 text-primary" />
                          <h3 className="font-semibold">{l.name}</h3>
                          <Badge variant="secondary">{l.memberCount}</Badge>
                        </div>
                        <p className="text-xs text-muted-foreground mt-1">
                          {[l.city, l.country].filter(Boolean).join(", ")}
                        </p>
                        {l.timezone && (
                          <p className="text-xs text-muted-foreground">
                            {l.timezone}
                          </p>
                        )}
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 shrink-0"
                        onClick={() => setDeleteLocTarget(l)}
                      >
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* ── Download Employee List Dialog ── */}
      <Dialog open={exportOpen} onOpenChange={setExportOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Download Employee List</DialogTitle>
            <DialogDescription>
              Choose which details to include. The PDF covers the{" "}
              {employees.length} employee{employees.length !== 1 ? "s" : ""}{" "}
              currently shown (respecting your search and filters above).
            </DialogDescription>
          </DialogHeader>

          <div className="grid grid-cols-2 gap-2 py-2">
            {EMPLOYEE_LIST_COLUMNS.map((col) => {
              const checked = exportColumnIds.includes(col.id);
              return (
                <label
                  key={col.id}
                  className="flex items-center gap-2 text-sm py-1 cursor-pointer"
                >
                  <Checkbox
                    checked={checked}
                    onCheckedChange={(v) =>
                      setExportColumnIds((prev) =>
                        v === true
                          ? [...prev, col.id]
                          : prev.filter((id) => id !== col.id),
                      )
                    }
                  />
                  {col.label}
                </label>
              );
            })}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setExportOpen(false)}>
              Cancel
            </Button>
            <Button
              className="bg-gradient-to-r from-primary to-secondary"
              disabled={exportColumnIds.length === 0}
              onClick={() => {
                downloadEmployeeListReport(
                  employees,
                  exportColumnIds,
                  user?.businessName || "Your Organization",
                );
                setExportOpen(false);
                toast.success("Employee list downloaded.");
              }}
            >
              <Download className="h-4 w-4 mr-2" /> Download PDF
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Add / Edit Employee Dialog ── */}
      <Dialog
        open={empOpen}
        onOpenChange={(o) => {
          if (!o) closeEmpDialog();
          else setEmpOpen(o);
        }}
      >
        <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {editingId ? "Edit Employee" : "Add Employee"}
            </DialogTitle>
            <DialogDescription>
              {editingId
                ? isEditingOwner
                  ? "The Owner account has no team or location — you can still update their job details, salary, and access."
                  : "Update this employee's details."
                : "Assign the employee to a team and location. Login credentials will be emailed."}
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-3 py-2">
            <div className="space-y-1">
              <Label>
                First Name <span className="text-destructive">*</span>
              </Label>
              <Input
                value={empForm.firstName}
                onChange={(e) =>
                  setEmpForm((f) => ({ ...f, firstName: e.target.value }))
                }
              />
            </div>
            <div className="space-y-1">
              <Label>
                Last Name <span className="text-destructive">*</span>
              </Label>
              <Input
                value={empForm.lastName}
                onChange={(e) =>
                  setEmpForm((f) => ({ ...f, lastName: e.target.value }))
                }
              />
            </div>
            <div className="space-y-1 col-span-2">
              <Label>
                Email <span className="text-destructive">*</span>
              </Label>
              <Input
                type="email"
                value={empForm.email}
                onChange={(e) =>
                  setEmpForm((f) => ({ ...f, email: e.target.value }))
                }
              />
            </div>
            <div className="space-y-1">
              <Label>Phone</Label>
              <Input
                value={empForm.phone ?? ""}
                onChange={(e) =>
                  setEmpForm((f) => ({ ...f, phone: e.target.value }))
                }
              />
            </div>
            <div className="space-y-1">
              <Label>
                Job Title <span className="text-destructive">*</span>
              </Label>
              <Input
                value={empForm.jobTitle}
                onChange={(e) =>
                  setEmpForm((f) => ({ ...f, jobTitle: e.target.value }))
                }
              />
            </div>
            <div className="space-y-1">
              <Label>Gender</Label>
              <Select
                value={empForm.gender ?? ""}
                onValueChange={(v: any) =>
                  setEmpForm((f) => ({ ...f, gender: v }))
                }
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select gender" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="male">Male</SelectItem>
                  <SelectItem value="female">Female</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {isEditingOwner && (
              <>
                <div className="col-span-2 text-xs text-muted-foreground bg-muted/40 rounded-md p-2">
                  The Owner's role level can't be changed here, but you can
                  place the Owner in a team and a location. The location's
                  payroll rules then apply to the Owner's pay. Create teams and
                  locations first if the lists below are empty.
                </div>
                <div className="space-y-1">
                  <Label>Team</Label>
                  <Select
                    value={empForm.teamId ?? ""}
                    onValueChange={(v) =>
                      setEmpForm((f) => ({ ...f, teamId: v }))
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select team (optional)" />
                    </SelectTrigger>
                    <SelectContent>
                      {teams.map((t) => (
                        <SelectItem key={t._id} value={t._id}>
                          {t.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label>Location</Label>
                  <Select
                    value={empForm.locationId ?? ""}
                    onValueChange={(v) =>
                      setEmpForm((f) => ({ ...f, locationId: v }))
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select location (optional)" />
                    </SelectTrigger>
                    <SelectContent>
                      {locations.map((l) => (
                        <SelectItem key={l._id} value={l._id}>
                          {l.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </>
            )}
            {!isEditingOwner && (
              <>
                <div className="space-y-1">
                  <Label>
                    Team <span className="text-destructive">*</span>
                  </Label>
                  <Select
                    value={empForm.teamId ?? ""}
                    onValueChange={(v) =>
                      setEmpForm((f) => ({
                        ...f,
                        teamId: v,
                        // their own team can't also be an "extra" team
                        additionalTeamIds: (f.additionalTeamIds ?? []).filter(
                          (id) => id !== v,
                        ),
                      }))
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select team" />
                    </SelectTrigger>
                    <SelectContent>
                      {teams.map((t) => (
                        <SelectItem key={t._id} value={t._id}>
                          {t.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label>
                    Location <span className="text-destructive">*</span>
                  </Label>
                  <Select
                    value={empForm.locationId ?? ""}
                    onValueChange={(v) =>
                      setEmpForm((f) => ({ ...f, locationId: v }))
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select location" />
                    </SelectTrigger>
                    <SelectContent>
                      {locations.map((l) => (
                        <SelectItem key={l._id} value={l._id}>
                          {l.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </>
            )}
            <div className="space-y-1">
              <Label>Employment Type</Label>
              <Select
                value={empForm.employmentType ?? "full_time"}
                onValueChange={(v: any) =>
                  setEmpForm((f) => ({ ...f, employmentType: v }))
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="full_time">Full-time</SelectItem>
                  <SelectItem value="part_time">Part-time</SelectItem>
                  <SelectItem value="contract">Contractor</SelectItem>
                  <SelectItem value="intern">Intern</SelectItem>
                  <SelectItem value="consultant">Consultant</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {empForm.employmentType === "full_time" && !isEditingOwner && (
              <div className="space-y-1">
                <Label>Role Level</Label>
                <Select
                  value={empForm.hierarchyRole ?? "regular"}
                  onValueChange={(v: any) =>
                    setEmpForm((f) => ({
                      ...f,
                      hierarchyRole: v,
                      // Only a Manager can act as HOD.
                      actsAsHod: v === "manager" ? f.actsAsHod : false,
                      // Only a regular employee can report straight to the owner.
                      reportsToOwner:
                        v === "regular" ? f.reportsToOwner : false,
                      // Only a Manager / HOD can lead more than one team.
                      additionalTeamIds:
                        v === "manager" || v === "head_of_department"
                          ? f.additionalTeamIds
                          : [],
                    }))
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="head_of_department">
                      Head of Department
                    </SelectItem>
                    <SelectItem value="manager">
                      Manager / Supervisor
                    </SelectItem>
                    <SelectItem value="regular">Regular</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}
            {empForm.employmentType === "full_time" &&
              !isEditingOwner &&
              empForm.hierarchyRole === "manager" && (
                <div className="flex items-start justify-between gap-3 rounded-lg border bg-muted/30 p-3 sm:col-span-2">
                  <div className="space-y-0.5">
                    <Label htmlFor="acts-as-hod" className="text-sm">
                      Acts as Head of Department
                    </Label>
                    <p className="text-xs text-muted-foreground">
                      Turn on when this team has no separate Head of Department.
                      This manager then heads the team, reports straight to the
                      organisation, and is treated as the HOD in disputes,
                      reviews, projects and approvals.
                    </p>
                  </div>
                  <Switch
                    id="acts-as-hod"
                    checked={!!empForm.actsAsHod}
                    onCheckedChange={(on) =>
                      setEmpForm((f) => ({
                        ...f,
                        actsAsHod: on,
                        // An acting HOD reports to no one.
                        reportsToManagerId: on
                          ? undefined
                          : f.reportsToManagerId,
                      }))
                    }
                  />
                </div>
              )}
            {empForm.employmentType === "full_time" &&
              !isEditingOwner &&
              (empForm.hierarchyRole === "manager" ||
                empForm.hierarchyRole === "head_of_department") && (
                <div className="space-y-2 rounded-lg border bg-muted/30 p-3 sm:col-span-2">
                  <div className="space-y-0.5">
                    <Label className="text-sm">Also leads these teams</Label>
                    <p className="text-xs text-muted-foreground">
                      Optional. For organisations where one person looks after
                      several teams: tick the other teams they{" "}
                      {empForm.actsAsHod ||
                      empForm.hierarchyRole === "head_of_department"
                        ? "head"
                        : "manage"}
                      . People in those teams can then report to them. Their own
                      team is the one selected above.
                    </p>
                  </div>
                  {!empForm.teamId ? (
                    <p className="text-xs text-muted-foreground">
                      Select this person's own team first.
                    </p>
                  ) : otherTeamsForLeading.length === 0 ? (
                    <p className="text-xs text-muted-foreground">
                      There are no other teams yet.
                    </p>
                  ) : (
                    <div className="grid max-h-40 gap-2 overflow-y-auto sm:grid-cols-2">
                      {otherTeamsForLeading.map((t) => {
                        const checked = (
                          empForm.additionalTeamIds ?? []
                        ).includes(t._id);
                        return (
                          <label
                            key={t._id}
                            className="flex cursor-pointer items-center gap-2 text-sm"
                          >
                            <Checkbox
                              checked={checked}
                              onCheckedChange={(on) =>
                                setEmpForm((f) => {
                                  const current = f.additionalTeamIds ?? [];
                                  return {
                                    ...f,
                                    additionalTeamIds: on
                                      ? [...new Set([...current, t._id])]
                                      : current.filter((id) => id !== t._id),
                                  };
                                })
                              }
                            />
                            {t.name}
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            {empForm.employmentType === "full_time" &&
              !isEditingOwner &&
              empForm.hierarchyRole === "regular" && (
                <div className="flex items-start justify-between gap-3 rounded-lg border bg-muted/30 p-3 sm:col-span-2">
                  <div className="space-y-0.5">
                    <Label htmlFor="reports-to-owner" className="text-sm">
                      Reports directly to the owner
                    </Label>
                    <p className="text-xs text-muted-foreground">
                      Turn on if your organisation has no managers. This person
                      has no manager in between: leave requests, reviews,
                      probation and disputes go straight to you.
                    </p>
                  </div>
                  <Switch
                    id="reports-to-owner"
                    checked={!!empForm.reportsToOwner}
                    onCheckedChange={(on) =>
                      setEmpForm((f) => ({
                        ...f,
                        reportsToOwner: on,
                        // No manager when reporting to the owner.
                        reportsToManagerId: on
                          ? undefined
                          : f.reportsToManagerId,
                      }))
                    }
                  />
                </div>
              )}
            {empForm.employmentType === "full_time" &&
              !isEditingOwner &&
              !empForm.actsAsHod &&
              !empForm.reportsToOwner &&
              (empForm.hierarchyRole === "regular" ||
                empForm.hierarchyRole === "manager") && (
                <div className="space-y-1">
                  <Label>
                    Reports To <span className="text-destructive">*</span>
                  </Label>
                  <Select
                    value={empForm.reportsToManagerId ?? ""}
                    onValueChange={(v) =>
                      setEmpForm((f) => ({ ...f, reportsToManagerId: v }))
                    }
                    disabled={!empForm.teamId || managerOptionsLoading}
                  >
                    <SelectTrigger>
                      <SelectValue
                        placeholder={
                          !empForm.teamId
                            ? "Select a team first"
                            : empForm.hierarchyRole === "manager"
                              ? "Select Head of Department..."
                              : "Select Manager..."
                        }
                      />
                    </SelectTrigger>
                    <SelectContent>
                      {managerOptionsForSelectedTeam.length === 0 ? (
                        <div className="px-2 py-1.5 text-xs text-muted-foreground">
                          {empForm.hierarchyRole === "manager"
                            ? "No Head of Department in this team yet — turn on “Acts as Head of Department” above if this manager heads the team."
                            : "No Managers in this team yet — turn on “Reports directly to the owner” above if your organisation has none."}
                        </div>
                      ) : (
                        managerOptionsForSelectedTeam.map((e) => (
                          <SelectItem key={e._id} value={e._id}>
                            {e.firstName} {e.lastName}
                            {e.hierarchyRole === "manager" && e.actsAsHod
                              ? " (acting HOD)"
                              : ""}
                          </SelectItem>
                        ))
                      )}
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground">
                    Only showing{" "}
                    {empForm.hierarchyRole === "manager"
                      ? "Heads of Department"
                      : "Managers"}{" "}
                    in the selected team.
                  </p>
                </div>
              )}
            <div className="space-y-1">
              <Label>Start Date</Label>
              <Input
                type="date"
                value={empForm.startDate}
                onChange={(e) =>
                  setEmpForm((f) => ({ ...f, startDate: e.target.value }))
                }
              />
            </div>
            <div className="space-y-1">
              <Label>Probation End Date</Label>
              <Input
                type="date"
                value={empForm.probationEndDate ?? ""}
                onChange={(e) =>
                  setEmpForm((f) => ({
                    ...f,
                    probationEndDate: e.target.value,
                  }))
                }
              />
            </div>

            {/* ── Pay entry mode toggle ── */}
            <div className="space-y-1 col-span-2">
              <div className="flex items-center gap-4">
                <Label className="shrink-0">Pay entry mode</Label>
                <div className="flex gap-1 bg-muted rounded-md p-0.5">
                  <button
                    type="button"
                    onClick={() => setSalaryEntryMode("basic")}
                    className={`px-3 py-1 text-xs rounded-sm transition ${
                      salaryEntryMode === "basic"
                        ? "bg-background shadow-sm font-medium"
                        : "text-muted-foreground"
                    }`}
                  >
                    Enter basic salary
                  </button>
                  <button
                    type="button"
                    onClick={() => setSalaryEntryMode("net_target")}
                    className={`px-3 py-1 text-xs rounded-sm transition ${
                      salaryEntryMode === "net_target"
                        ? "bg-background shadow-sm font-medium"
                        : "text-muted-foreground"
                    }`}
                  >
                    Enter target net pay
                  </button>
                </div>
              </div>
              <p className="text-xs text-muted-foreground">
                {salaryEntryMode === "basic"
                  ? "The basic salary before any deductions."
                  : "What you want this person to actually receive after deductions — we'll calculate the basic salary needed, using the policy for their selected location."}
              </p>
            </div>

            {salaryEntryMode === "basic" ? (
              <>
                <div className="space-y-1">
                  <Label>Salary Amount</Label>
                  <Input
                    type="number"
                    min={0}
                    placeholder="0"
                    value={empForm.salary ?? ""}
                    onChange={(e) =>
                      setEmpForm((f) => ({
                        ...f,
                        salary:
                          e.target.value === ""
                            ? undefined
                            : Number(e.target.value),
                      }))
                    }
                  />
                </div>
                <div className="space-y-1">
                  <Label>Currency</Label>
                  <Select
                    value={empForm.salaryCurrency ?? defaultCurrency()}
                    onValueChange={(v) =>
                      setEmpForm((f) => ({ ...f, salaryCurrency: v }))
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {withBase(SALARY_CURRENCIES).map((c) => (
                        <SelectItem key={c} value={c}>
                          {c}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </>
            ) : (
              <>
                <div className="space-y-1">
                  <Label>Target net pay</Label>
                  <Input
                    type="number"
                    min={0}
                    placeholder="e.g. 1600"
                    value={netTargetInput}
                    onChange={(e) => setNetTargetInput(e.target.value)}
                  />
                </div>
                <div className="space-y-1 flex flex-col justify-end">
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full"
                    disabled={
                      !netTargetInput ||
                      !empForm.locationId ||
                      grossUpMutation.isPending
                    }
                    onClick={() =>
                      grossUpMutation.mutate({
                        targetNet: Number(netTargetInput),
                        locationId: empForm.locationId,
                      })
                    }
                  >
                    {grossUpMutation.isPending ? (
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    ) : (
                      <Calculator className="h-4 w-4 mr-2" />
                    )}
                    Calculate basic salary
                  </Button>
                </div>

                {!empForm.locationId && (
                  <p className="col-span-2 text-xs text-warning">
                    Select a location first — the gross-up calculation needs
                    that location's payroll policy.
                  </p>
                )}

                {empForm.salary != null && (
                  <>
                    <div className="col-span-2 text-xs text-muted-foreground bg-muted/40 rounded-md p-2">
                      Basic salary set to{" "}
                      <span className="font-medium">
                        {empForm.salary.toLocaleString()}{" "}
                        {empForm.salaryCurrency}
                      </span>{" "}
                      — you can still adjust it manually below if needed.
                    </div>
                    <div className="space-y-1">
                      <Label>Basic Salary (calculated, editable)</Label>
                      <Input
                        type="number"
                        value={empForm.salary}
                        onChange={(e) =>
                          setEmpForm((f) => ({
                            ...f,
                            salary: Number(e.target.value) || undefined,
                          }))
                        }
                      />
                    </div>
                    <div className="space-y-1">
                      <Label>Currency</Label>
                      <Select
                        value={empForm.salaryCurrency ?? defaultCurrency()}
                        onValueChange={(v) =>
                          setEmpForm((f) => ({ ...f, salaryCurrency: v }))
                        }
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {withBase(SALARY_CURRENCIES).map((c) => (
                            <SelectItem key={c} value={c}>
                              {c}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </>
                )}
              </>
            )}

            <div className="space-y-1">
              <Label>Tax ID</Label>
              <Input
                value={empForm.taxId ?? ""}
                onChange={(e) =>
                  setEmpForm((f) => ({ ...f, taxId: e.target.value }))
                }
              />
            </div>
            <fieldset className="col-span-2 min-w-0 space-y-3 border-t pt-4 mt-1">
              <legend className="sr-only">Platform access (optional)</legend>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium">Platform access</span>
                  <span className="text-xs text-muted-foreground">
                    Optional
                  </span>
                </div>
                <span
                  className="text-xs text-muted-foreground"
                  aria-live="polite"
                >
                  {empForm.staffRoles?.length ?? 0} selected
                </span>
              </div>
              <div className="grid grid-cols-1 min-[480px]:grid-cols-2 gap-2">
                {STAFF_ROLES.map((r) => {
                  const selected = isStaffRoleSelected(empForm.staffRoles, r);
                  return (
                    <label
                      key={r.value}
                      className={`flex min-w-0 cursor-pointer items-center gap-3 rounded-md border px-3 py-3 transition-colors focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2 ${selected ? "border-primary/50 bg-accent" : "border-border bg-background hover:bg-muted/50"}`}
                    >
                      <Checkbox
                        checked={selected}
                        className="shrink-0"
                        onCheckedChange={(checked) => {
                          setEmpForm((f) => ({
                            ...f,
                            staffRoles: toggleStaffRole(
                              f.staffRoles ?? [],
                              r,
                              checked === true,
                            ),
                          }));
                        }}
                      />
                      <span className="min-w-0 space-y-1">
                        <span className="block text-sm font-medium leading-snug">
                          {r.label}
                        </span>
                        <span className="block text-xs text-muted-foreground leading-snug">
                          {r.description}
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>
            </fieldset>

            <div className="space-y-1 col-span-2">
              <div className="flex items-center justify-between">
                <Label>
                  Allowances (optional){" "}
                  <span className="text-xs font-normal text-muted-foreground">
                    — paid in {empForm.salaryCurrency || "RWF"}, same as salary
                  </span>
                </Label>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setEmpForm((f) => ({
                      ...f,
                      allowances: [
                        ...(f.allowances ?? []),
                        {
                          key: `allowance_${Date.now()}`,
                          label: "",
                          amount: 0,
                        },
                      ],
                    }))
                  }
                >
                  <Plus className="h-3.5 w-3.5 mr-1" /> Add Allowance
                </Button>
              </div>
              {(empForm.allowances ?? []).map((a, i) => (
                <div
                  key={a.key}
                  className="grid grid-cols-[1fr_auto_auto_auto] gap-2 items-center"
                >
                  <Input
                    placeholder="e.g. Transport Allowance"
                    value={a.label}
                    onChange={(e) =>
                      setEmpForm((f) => ({
                        ...f,
                        allowances: f.allowances!.map((x, idx) =>
                          idx === i ? { ...x, label: e.target.value } : x,
                        ),
                      }))
                    }
                  />
                  <Input
                    type="number"
                    placeholder="Amount"
                    className="w-28"
                    value={a.amount}
                    onChange={(e) =>
                      setEmpForm((f) => ({
                        ...f,
                        allowances: f.allowances!.map((x, idx) =>
                          idx === i
                            ? { ...x, amount: Number(e.target.value) || 0 }
                            : x,
                        ),
                      }))
                    }
                  />
                  <span className="text-xs text-muted-foreground w-10">
                    {empForm.salaryCurrency || "RWF"}
                  </span>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    onClick={() =>
                      setEmpForm((f) => ({
                        ...f,
                        allowances: f.allowances!.filter((_, idx) => idx !== i),
                      }))
                    }
                  >
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </div>
              ))}
              {(empForm.allowances ?? []).length === 0 && (
                <p className="text-xs text-muted-foreground">
                  Not standard practice in Rwanda — leave empty unless this
                  employee receives a fixed allowance (transport, housing, etc).
                </p>
              )}
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={closeEmpDialog}>
              Cancel
            </Button>
            <Button
              className="bg-gradient-to-r from-primary to-secondary"
              disabled={
                !empForm.firstName ||
                !empForm.lastName ||
                !empForm.email ||
                !empForm.jobTitle ||
                (!isEditingOwner && !empForm.teamId) ||
                (!isEditingOwner && !empForm.locationId) ||
                (!isEditingOwner &&
                  !empForm.actsAsHod &&
                  !empForm.reportsToOwner &&
                  (empForm.hierarchyRole === "regular" ||
                    empForm.hierarchyRole === "manager") &&
                  !empForm.reportsToManagerId) ||
                createEmpMutation.isPending ||
                updateEmpMutation.isPending
              }
              onClick={() =>
                editingId
                  ? updateEmpMutation.mutate({
                      id: editingId,
                      dto: buildUpdateDto(),
                    })
                  : createEmpMutation.mutate(empForm)
              }
            >
              {createEmpMutation.isPending || updateEmpMutation.isPending ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />{" "}
                  {editingId ? "Saving…" : "Adding…"}
                </>
              ) : editingId ? (
                "Save Changes"
              ) : (
                "Add Employee"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── New Team Dialog ── */}
      <Dialog open={teamOpen} onOpenChange={setTeamOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>New Team</DialogTitle>
            <DialogDescription>
              Teams are equivalent to departments.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="space-y-1">
              <Label>
                Name <span className="text-destructive">*</span>
              </Label>
              <Input
                value={teamForm.name}
                onChange={(e) =>
                  setTeamForm((f) => ({ ...f, name: e.target.value }))
                }
              />
            </div>
            <div className="space-y-1">
              <Label>Description</Label>
              <Input
                value={teamForm.description}
                onChange={(e) =>
                  setTeamForm((f) => ({ ...f, description: e.target.value }))
                }
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setTeamOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={!teamForm.name || createTeamMutation.isPending}
              onClick={() => createTeamMutation.mutate(teamForm)}
            >
              {createTeamMutation.isPending ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" /> Creating…
                </>
              ) : (
                "Create Team"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── New Location Dialog ── */}
      <Dialog open={locOpen} onOpenChange={setLocOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>New Location</DialogTitle>
            <DialogDescription>
              Add an office or country where your business operates.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="space-y-1">
              <Label>
                Name <span className="text-destructive">*</span>
              </Label>
              <Input
                placeholder="e.g. Lagos HQ"
                value={locForm.name}
                onChange={(e) =>
                  setLocForm((f) => ({ ...f, name: e.target.value }))
                }
              />
            </div>
            <div className="space-y-1">
              <Label>
                Country <span className="text-destructive">*</span>
              </Label>
              <Input
                value={locForm.country}
                onChange={(e) =>
                  setLocForm((f) => ({ ...f, country: e.target.value }))
                }
              />
            </div>
            <div className="space-y-1">
              <Label>City</Label>
              <Input
                value={locForm.city}
                onChange={(e) =>
                  setLocForm((f) => ({ ...f, city: e.target.value }))
                }
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setLocOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={
                !locForm.name || !locForm.country || createLocMutation.isPending
              }
              onClick={() => createLocMutation.mutate(locForm)}
            >
              {createLocMutation.isPending ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" /> Adding…
                </>
              ) : (
                "Add Location"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Delete Team confirm ── */}
      <AlertDialog
        open={!!deleteTeamTarget}
        onOpenChange={(v) => !v && setDeleteTeamTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Remove team "{deleteTeamTarget?.name}"?
            </AlertDialogTitle>
            <AlertDialogDescription>
              {deleteTeamTarget?.memberCount
                ? `This team has ${deleteTeamTarget.memberCount} active employee(s). Reassign them before deleting.`
                : "This will permanently remove the team."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive hover:bg-destructive/90"
              disabled={
                (deleteTeamTarget?.memberCount ?? 0) > 0 ||
                deleteTeamMutation.isPending
              }
              onClick={() =>
                deleteTeamTarget &&
                deleteTeamMutation.mutate(deleteTeamTarget._id)
              }
            >
              {deleteTeamMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                "Remove"
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* ── Delete Location confirm ── */}
      <AlertDialog
        open={!!deleteLocTarget}
        onOpenChange={(v) => !v && setDeleteLocTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Remove location "{deleteLocTarget?.name}"?
            </AlertDialogTitle>
            <AlertDialogDescription>
              {deleteLocTarget?.memberCount
                ? `This location has ${deleteLocTarget.memberCount} active employee(s). Reassign them before deleting.`
                : "This will permanently remove the location."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive hover:bg-destructive/90"
              disabled={
                (deleteLocTarget?.memberCount ?? 0) > 0 ||
                deleteLocMutation.isPending
              }
              onClick={() =>
                deleteLocTarget && deleteLocMutation.mutate(deleteLocTarget._id)
              }
            >
              {deleteLocMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                "Remove"
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* ── Delete Employee confirm ── */}
      <AlertDialog
        open={!!deleteEmpTarget}
        onOpenChange={(v) => !v && setDeleteEmpTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Delete {deleteEmpTarget?.firstName} {deleteEmpTarget?.lastName}
              's record?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This permanently removes their employee record, login, and
              uploaded documents — it can't be undone. It's blocked if they have
              direct reports, payroll history, or an outstanding loan balance;
              use "Terminate" instead for anyone who's actually worked here and
              been paid.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive hover:bg-destructive/90"
              disabled={deleteEmpMutation.isPending}
              onClick={() =>
                deleteEmpTarget && deleteEmpMutation.mutate(deleteEmpTarget._id)
              }
            >
              {deleteEmpMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                "Delete"
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {replacingHodForTeam && (
        <ReplaceHodDialog
          team={replacingHodForTeam}
          onClose={() => setReplacingHodForTeam(null)}
          onPromote={(dto) => promoteMutation.mutate(dto)}
          promoting={promoteMutation.isPending}
        />
      )}

      <EmployeeDetailSheet
        employee={selectedEmployee}
        onClose={() => setSelectedEmployee(null)}
      />

      {editAccessTarget && (
        <EditAccessDialog
          employee={editAccessTarget}
          onClose={() => setEditAccessTarget(null)}
        />
      )}
    </div>
  );
}

function ReplaceHodDialog({
  team,
  onClose,
  onPromote,
  promoting,
}: {
  team: HrTeam;
  onClose: () => void;
  onPromote: (dto: {
    teamId: string;
    promotedManagerId: string;
    regularsReassignToManagerId?: string;
  }) => void;
  promoting: boolean;
}) {
  const [selectedManagerId, setSelectedManagerId] = useState("");
  const [regularsTarget, setRegularsTarget] = useState("");

  // All Managers in THIS team — the only valid promotion candidates.
  const { data: allManagers = [], isLoading: managersLoading } = useQuery({
    queryKey: ["hr-employees-by-role", "manager"],
    queryFn: () => fetchEmployeesByHierarchyRole("manager"),
  });
  const managersInTeam = useMemo(
    () =>
      allManagers.filter((m) => {
        const mTeamId =
          typeof m.teamId === "object" && m.teamId !== null
            ? m.teamId._id
            : m.teamId;
        return mTeamId === team._id;
      }),
    [allManagers, team._id],
  );

  // Once a Manager is selected, check if THEY have Regular reports
  // that need reassigning as part of this same promotion.
  const { data: theirReports = [] } = useQuery({
    queryKey: ["employee-direct-reports", selectedManagerId],
    queryFn: () => fetchDirectReportsOf(selectedManagerId),
    enabled: !!selectedManagerId,
  });

  // Valid targets for the Regular reassignment: any OTHER Manager
  // in this same team (not the one being promoted).
  const otherManagersInTeam = useMemo(
    () => managersInTeam.filter((m) => m._id !== selectedManagerId),
    [managersInTeam, selectedManagerId],
  );

  const needsRegularsTarget = theirReports.length > 0;
  const canSubmit =
    !!selectedManagerId && (!needsRegularsTarget || !!regularsTarget);

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Replace Head of Department</DialogTitle>
          <DialogDescription>
            Promote a Manager in {team.name} to Head of Department. The current
            HoD steps down to Manager, reporting to the new HoD.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3 py-2">
          <div className="space-y-1">
            <Label>Promote which Manager?</Label>
            <Select
              value={selectedManagerId}
              onValueChange={(v) => {
                setSelectedManagerId(v);
                setRegularsTarget("");
              }}
              disabled={managersLoading}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select a Manager…" />
              </SelectTrigger>
              <SelectContent>
                {managersInTeam.length === 0 ? (
                  <div className="px-2 py-1.5 text-xs text-muted-foreground">
                    No other Managers in this team yet.
                  </div>
                ) : (
                  managersInTeam.map((m) => (
                    <SelectItem key={m._id} value={m._id}>
                      {m.firstName} {m.lastName}
                    </SelectItem>
                  ))
                )}
              </SelectContent>
            </Select>
          </div>

          {selectedManagerId && needsRegularsTarget && (
            <div className="space-y-1">
              <Label>
                {theirReports.length} employee(s) report to this Manager. Move
                them to <span className="text-destructive">*</span>
              </Label>
              <Select value={regularsTarget} onValueChange={setRegularsTarget}>
                <SelectTrigger>
                  <SelectValue placeholder="Select another Manager…" />
                </SelectTrigger>
                <SelectContent>
                  {otherManagersInTeam.length === 0 ? (
                    <div className="px-2 py-1.5 text-xs text-muted-foreground">
                      No other Manager available — promote/add one first.
                    </div>
                  ) : (
                    otherManagersInTeam.map((m) => (
                      <SelectItem key={m._id} value={m._id}>
                        {m.firstName} {m.lastName}
                      </SelectItem>
                    ))
                  )}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                {theirReports
                  .map((r) => `${r.firstName} ${r.lastName}`)
                  .join(", ")}
              </p>
            </div>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={!canSubmit || promoting}
            onClick={() =>
              onPromote({
                teamId: team._id,
                promotedManagerId: selectedManagerId,
                regularsReassignToManagerId: regularsTarget || undefined,
              })
            }
          >
            {promoting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              "Confirm Promotion"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function EditAccessDialog({
  employee,
  onClose,
}: {
  employee: Employee;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [selected, setSelected] = useState<string[]>(employee.roles ?? []);

  const mutation = useMutation({
    mutationFn: () => updateEmployeeStaffRoles(employee._id, selected),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["hr-employees"] });
      toast.success("Access updated.");
      onClose();
    },
    onError: (err: any) =>
      toast.error(err?.response?.data?.message ?? "Failed to update access"),
  });

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            Edit access — {employee.firstName} {employee.lastName}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-2 border rounded-md p-3">
          {STAFF_ROLES.map((r) => (
            <label key={r.value} className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                checked={isStaffRoleSelected(selected, r)}
                onChange={(e) =>
                  setSelected((cur) =>
                    toggleStaffRole(cur, r, e.target.checked),
                  )
                }
              />
              <span>
                <span className="font-medium">{r.label}</span>
                <span className="text-muted-foreground">
                  {" "}
                  — {r.description}
                </span>
              </span>
            </label>
          ))}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={mutation.isPending}
            onClick={() => mutation.mutate()}
          >
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
