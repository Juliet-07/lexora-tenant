import { api } from "../api";
import type { OffboardingFinalPay } from "./hr-recruitment-api";

// Unwraps the backend's { success, message, data } envelope. Plain
// `res.data?.data ?? res.data` breaks whenever `data` is legitimately
// `null` (e.g. "no policy configured for this location") — nullish
// coalescing treats that null as "nothing to unwrap" and falls through
// to the whole envelope object, which is truthy and silently wrong.
// This checks for the envelope shape explicitly instead.
function unwrapNullable<T>(res: { data: any }): T | null {
  const body = res.data;
  if (body && typeof body === "object" && "data" in body) {
    return (body.data ?? null) as T | null;
  }
  return (body ?? null) as T | null;
}

// ─────────────────────────────────────────────────────────────
// SHARED TYPES
// ─────────────────────────────────────────────────────────────

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface HrOverviewDepartment {
  teamId: string;
  name: string;
  head: string | null;
  headcount: number;
  managers: number;
  openRoles: number;
  avgPerformance: number | null;
  reviewsCompleted: number;
  reviewsTotal: number;
  attendanceRate: number | null;
}

export interface HrOverviewTotals {
  headcount: number;
  departmentCount: number;
  openRoles: number;
  avgPerformance: number | null;
  reviewsCompleted: number;
  reviewsTotal: number;
  avgAttendance: number | null;
}

export interface HrOverviewResponse {
  departments: HrOverviewDepartment[];
  totals: HrOverviewTotals;
  topPerformingDepartment: { name: string; avgPerformance: number } | null;
}

// ─────────────────────────────────────────────────────────────
// HR OVERVIEW ENDPOINT API
// ─────────────────────────────────────────────────────────────

export const fetchHrOverview = async (): Promise<HrOverviewResponse> => {
  const res = await api.get("/hr/overview");
  return res.data?.data ?? res.data;
};

// ─────────────────────────────────────────────────────────────
// TEAM (DEPARTMENT) — Types & API
// ─────────────────────────────────────────────────────────────

export interface HrTeam {
  _id: string;
  tenantId: string;
  name: string;
  description: string | null;
  lead?: string | null;
  headOfDepartment: {
    _id: string;
    firstName: string;
    lastName: string;
    jobTitle: string;
    /** True when this is a Manager standing in as the Head of Department. */
    actsAsHod?: boolean;
    /** True when this person heads more than one team. */
    leadsMultipleTeams?: boolean;
  } | null;
  memberCount: number;
  isActive: boolean;
  createdAt: string;
  /** The tenant's designated Audit team — at most one team can have
   * this set at a time. GRC's Audit Management module auto-assigns
   * this team (its Head of Department as lead auditor) to every
   * Internal audit engagement. */
  isAuditTeam?: boolean;
}

export const fetchTeams = async (): Promise<HrTeam[]> => {
  const res = await api.get("/hr/teams");
  const d = res.data?.data ?? res.data;
  return Array.isArray(d) ? d : [];
};

export const createTeam = async (dto: {
  name: string;
  description?: string;
  lead?: string;
}): Promise<HrTeam> => {
  const res = await api.post("/hr/teams", dto);
  return res.data?.data ?? res.data;
};

export const updateTeam = async (
  id: string,
  dto: {
    name?: string;
    description?: string;
    lead?: string;
    isAuditTeam?: boolean;
  },
): Promise<HrTeam> => {
  const res = await api.patch(`/hr/teams/${id}`, dto);
  return res.data?.data ?? res.data;
};

export const deleteTeam = async (id: string): Promise<void> => {
  await api.delete(`/hr/teams/${id}`);
};

// ─────────────────────────────────────────────────────────────
// LOCATION (BRANCH) — Types & API
// ─────────────────────────────────────────────────────────────

export interface HrLocation {
  _id: string;
  tenantId: string;
  name: string;
  country: string;
  city: string | null;
  address: string | null;
  timezone: string | null;
  memberCount: number;
  isActive: boolean;
  createdAt: string;
}

export const fetchLocations = async (): Promise<HrLocation[]> => {
  const res = await api.get("/hr/locations");
  const d = res.data?.data ?? res.data;
  return Array.isArray(d) ? d : [];
};

export const createLocation = async (dto: {
  name: string;
  country: string;
  city?: string;
  address?: string;
  timezone?: string;
}): Promise<HrLocation> => {
  const res = await api.post("/hr/locations", dto);
  return res.data?.data ?? res.data;
};

export const updateLocation = async (
  id: string,
  dto: {
    name?: string;
    country?: string;
    city?: string;
    address?: string;
    timezone?: string;
  },
): Promise<HrLocation> => {
  const res = await api.patch(`/hr/locations/${id}`, dto);
  return res.data?.data ?? res.data;
};

export const deleteLocation = async (id: string): Promise<void> => {
  await api.delete(`/hr/locations/${id}`);
};

// ─────────────────────────────────────────────────────────────
// EMPLOYEES — Types
// ─────────────────────────────────────────────────────────────

export type EmploymentStatus =
  | "active"
  | "on_leave"
  | "probation"
  | "suspended"
  | "terminated"
  | "resigned";

export type EmploymentType =
  | "full_time"
  | "part_time"
  | "contract"
  | "intern"
  | "consultant";

export type WorkerCategory = "employee" | "consultant";

export type RoleLevel = "head_of_department" | "manager" | "regular";

export type EducationLevel =
  | "secondary"
  | "tvet_diploma"
  | "bachelors"
  | "masters"
  | "phd";

export type OccupationalCategory =
  | "managers"
  | "professionals"
  | "technicians"
  | "clerical"
  | "service_sales"
  | "elementary";

export const EDUCATION_LEVELS: { value: EducationLevel; label: string }[] = [
  { value: "secondary", label: "Secondary" },
  { value: "tvet_diploma", label: "TVET / Diploma" },
  { value: "bachelors", label: "Bachelor's" },
  { value: "masters", label: "Master's" },
  { value: "phd", label: "PhD" },
];

export const OCCUPATIONAL_CATEGORIES: {
  value: OccupationalCategory;
  label: string;
}[] = [
  { value: "managers", label: "Managers" },
  { value: "professionals", label: "Professionals" },
  { value: "technicians", label: "Technicians" },
  { value: "clerical", label: "Clerical" },
  { value: "service_sales", label: "Service / Sales" },
  { value: "elementary", label: "Elementary" },
];

export interface Employee {
  _id: string;
  tenantId: string;
  teamId: HrTeam | string | null;
  /** Other teams this Manager / Head of Department also leads. */
  additionalTeamIds?: string[];
  locationId: HrLocation | string | null;
  userId: string | null;
  firstName: string;
  lastName: string;
  email: string;
  phone: string | null;
  gender: string | null;
  dateOfBirth: string | null;
  nationality: string | null;
  nationalId: string | null;
  address: {
    street?: string;
    city?: string;
    state?: string;
    country?: string;
  } | null;
  emergencyContactName: string | null;
  emergencyContactPhone: string | null;
  employeeNumber: string;
  jobTitle: string;
  hierarchyRole: "regular" | "manager" | "head_of_department" | "owner";
  /** A Manager who also acts as their team's Head of Department. */
  actsAsHod?: boolean;
  reportsToManagerId:
    | string
    | { _id: string; firstName: string; lastName: string }
    | null;
  reportsToTenantId: string | null;
  roles?: string[];
  employmentType: EmploymentType;
  employmentStatus: EmploymentStatus;
  startDate: string;
  endDate: string | null;
  probationEndDate: string | null;
  salary: number | null;
  salaryCurrency: string;
  salaryFrequency: string;
  bankName: string | null;
  bankAccountNumber: string | null;
  taxId: string | null;
  annualLeaveBalance: number;
  annualLeaveUsed: number;
  sickLeaveBalance: number;
  sickLeaveUsed: number;
  avatarUrl: string | null;
  documents: { name: string; url: string; uploadedAt: string }[];
  createdAt: string;
  nextOfKin: NextOfKin | null;
  medicalInfo: MedicalInfo | null;
  certificates: EmployeeCertificate[];
  references: EmployeeReference[];
  onboardingStep: number; // 0-4
  onboardingCompleted: boolean;
  suspensionReason?: string | null;
  suspensionStartDate?: string | null;
  suspensionEndDate?: string | null;
  allowances: EmployeeAllowanceInput[];
  workerCategory: WorkerCategory;
  roleLevel?: RoleLevel | null;
  educationLevel?: EducationLevel | null;
  occupationalCategory?: OccupationalCategory | null;
  hasDisability?: boolean;
  disabilityNote?: string | null;
}

export interface EmployeeStats {
  total: number;
  active: number;
  onLeave: number;
  probation: number;
  terminated: number;
  resigned: number;
  // Everyone currently on the books (not terminated/resigned) — this is
  // the number the Employees page shows as "Headcount".
  activeHeadcount: number;
  // Terminated + resigned — the Archived view's count.
  archivedCount: number;
  teamCount: number;
  locationCount: number;
  byTeam: { _id: string; count: number }[];
  byLocation: { _id: string; count: number }[];
  recentJoins: Partial<Employee>[];
}

export interface EmployeeAllowanceInput {
  key: string;
  label: string;
  amount: number;
  currency?: string;
}

export interface CreateEmployeeDto {
  firstName: string;
  lastName: string;
  email: string;
  jobTitle: string;
  startDate: string;
  teamId?: string;
  /** Manager / Head of Department only: other teams this person also leads. */
  additionalTeamIds?: string[];
  locationId?: string;
  phone?: string;
  gender?: string;
  dateOfBirth?: string;
  nationality?: string;
  nationalId?: string;
  address?: {
    street?: string;
    city?: string;
    state?: string;
    country?: string;
  };
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  employmentType?: EmploymentType;
  probationEndDate?: string;
  salary?: number;
  salaryCurrency?: string;
  salaryFrequency?: string;
  bankName?: string;
  bankAccountNumber?: string;
  taxId?: string;
  annualLeaveBalance?: number;
  sickLeaveBalance?: number;
  allowances?: EmployeeAllowanceInput[];
  roleLevel?: RoleLevel;
  hierarchyRole: string;
  /** Manager only: also acts as the team's Head of Department. */
  actsAsHod?: boolean;
  reportsToManagerId?: string | null;
  /**
   * Regular employee only: reports straight to the account owner, with no
   * Manager or Head of Department in between (lean organisations).
   */
  reportsToOwner?: boolean;
  staffRoles: string[];
}

export interface TerminateEmployeeDto {
  endDate: string;
  reason: string;
  status: "terminated" | "resigned";
}

export interface SuspendEmployeeDto {
  reason: string;
  endDate: string;
  contractId?: string;
}

export interface EmployeeAttendanceRecord {
  _id: string;
  date: string;
  clockIn: string;
  clockOut: string | null;
  breakMinutes: number;
  hoursWorked: number | null;
  location: string;
  status: string;
}

export interface EmployeeAttendanceStats {
  weekHours: number;
  monthHours: number;
  daysPresent: number;
  punctuality: number;
}

export interface EmployeeLeaveHistoryEntry {
  _id: string;
  type: string;
  startDate: string;
  endDate: string;
  days: number;
  status: string;
  reason: string;
}

export interface EmployeeDetailResponse {
  employee: Employee;
  leave: {
    balances: LeaveBalance[];
    history: EmployeeLeaveHistoryEntry[];
  };
  attendance: {
    recent: EmployeeAttendanceRecord[];
    stats: EmployeeAttendanceStats;
  };
}

export type EmployeeRecordType =
  | "note"
  | "first_warning"
  | "second_warning"
  | "final_warning"
  | "suspension"
  | "termination";

export interface EmployeeRecord {
  _id: string;
  type: EmployeeRecordType;
  description: string;
  recordedBy: string;
  recordedAt: string;
  emailSentAt: string | null;
  terminationTriggerError: string | null;
}

export interface DepartmentTreeReport {
  _id: string;
  firstName: string;
  lastName: string;
  jobTitle: string;
  teamId?: { _id: string; name: string } | string | null;
  employmentStatus?: EmploymentStatus;
  probationEndDate?: string | null;
  hierarchyRole?: "regular" | "manager" | "head_of_department" | "owner";
  actsAsHod?: boolean;
}

export interface DepartmentTreeManager extends DepartmentTreeReport {
  directReports: DepartmentTreeReport[];
}

export interface DepartmentTree {
  managers: DepartmentTreeManager[];
}

// ─────────────────────────────────────────────────────────────
// EMPLOYEES — API calls
// ─────────────────────────────────────────────────────────────

export const fetchEmployeeStats = async (): Promise<EmployeeStats> => {
  const res = await api.get("/hr/stats");
  return res.data?.data ?? res.data;
};

export const fetchEmployees = async (params?: {
  page?: number;
  limit?: number;
  search?: string;
  teamId?: string;
  locationId?: string;
  employmentStatus?: EmploymentStatus;
  employmentType?: EmploymentType;
  // Regular calls exclude terminated/resigned employees by default on
  // the backend — pass archived: true to see that excluded set instead.
  archived?: boolean;
}): Promise<Paginated<Employee>> => {
  const res = await api.get("/hr/employees", { params });
  return res.data?.data ?? res.data;
};

export const fetchEmployeeById = async (id: string): Promise<Employee> => {
  const res = await api.get(`/hr/employees/${id}`);
  return res.data?.data ?? res.data;
};

export const createEmployee = async (
  dto: CreateEmployeeDto,
): Promise<Employee> => {
  const res = await api.post("/hr/employees", dto);
  return res.data?.data ?? res.data;
};

export const updateEmployee = async (
  id: string,
  dto: Partial<CreateEmployeeDto>,
): Promise<Employee> => {
  const res = await api.patch(`/hr/employees/${id}`, dto);
  return res.data?.data ?? res.data;
};

export const updateEmployeeStaffRoles = async (
  employeeId: string,
  staffRoles: string[],
): Promise<{ employeeId: string; staffRoles: string[] }> => {
  const res = await api.patch(`/hr/employees/${employeeId}/staff-roles`, {
    staffRoles,
  });
  return res.data?.data ?? res.data;
};

// Permanent delete — distinct from terminateEmployee below, which is
// a status change that preserves the record. The backend blocks this
// outright for the Owner, anyone with direct reports, payroll
// history, or an outstanding loan balance, and throws a descriptive
// message for each.
export const deleteEmployee = async (id: string): Promise<void> => {
  await api.delete(`/hr/employees/${id}`);
};

// Risk Officer and GRC Compliance Officer used to be two separate
// checkboxes even though they grant the exact same access (GRC module —
// see STAFF_ROLE_MODULE_ACCESS on the backend, lexora-engine). PO, Oct
// 2026: "instead of having risk officer and compliance officer as 2
// different things when the access is the same, let that read
// Risk/Compliance Officer in one check box with the access to GRC
// module." Collapsed to one entry; `aliases` lets an employee who
// already has the old `grc_compliance_officer` value stored still show
// as checked, and un-checking clears both values so stale data doesn't
// linger. The backend still accepts `grc_compliance_officer` as a valid
// role (nothing writes it going forward, but nothing breaks if it's
// still on an existing record).
export const STAFF_ROLES: {
  value: string;
  label: string;
  description: string;
  aliases?: string[];
}[] = [
  {
    value: "risk_officer",
    label: "Risk/Compliance Officer",
    description: "GRC module access",
    aliases: ["grc_compliance_officer"],
  },
  {
    value: "aml_compliance_officer",
    label: "AML Compliance Officer",
    description: "AML/KYC module access",
  },
  { value: "hr_manager", label: "HR Manager", description: "HR module access" },
  {
    value: "crm_manager",
    label: "CRM Manager",
    description: "CRM module access",
  },
  {
    value: "finance_manager",
    label: "Finance Manager",
    description: "Finance module access",
  },
];

// Shared helpers so every checkbox UI driven by STAFF_ROLES treats a
// role's aliases as interchangeable with its canonical value — a role
// reads as "selected" if either is present, and toggling it off clears
// both so no stale alias value is left behind.
export const isStaffRoleSelected = (
  selected: string[] | undefined,
  role: (typeof STAFF_ROLES)[number],
): boolean =>
  !!selected &&
  (selected.includes(role.value) ||
    !!role.aliases?.some((a) => selected.includes(a)));

export const toggleStaffRole = (
  selected: string[],
  role: (typeof STAFF_ROLES)[number],
  checked: boolean,
): string[] => {
  const withoutRole = selected.filter(
    (v) => v !== role.value && !role.aliases?.includes(v),
  );
  return checked ? [...withoutRole, role.value] : withoutRole;
};

export const terminateEmployee = async (
  id: string,
  dto: TerminateEmployeeDto,
): Promise<Employee> => {
  const res = await api.patch(`/hr/employees/${id}/terminate`, dto);
  return res.data?.data ?? res.data;
};

export const suspendEmployee = async (
  id: string,
  dto: SuspendEmployeeDto,
): Promise<Employee> => {
  const res = await api.patch(`/hr/employees/${id}/suspend`, dto);
  return res.data?.data ?? res.data;
};

export const reinstateEmployee = async (id: string): Promise<Employee> => {
  const res = await api.patch(`/hr/employees/${id}/reinstate`, {});
  return res.data?.data ?? res.data;
};

export const resendWelcomeEmail = async (employeeId: string): Promise<void> => {
  await api.post(`/hr/employees/${employeeId}/resend-welcome`);
};

export const fetchEmployeeDetail = async (
  id: string,
): Promise<EmployeeDetailResponse> => {
  const res = await api.get(`/hr/employees/${id}/detail`);
  return res.data?.data ?? res.data;
};

export const fetchConsultants = async (): Promise<Employee[]> => {
  const res = await api.get("/hr/employees/consultants");
  const d = res.data?.data ?? res.data;
  return Array.isArray(d) ? d : [];
};

export const fetchEmployeesByHierarchyRole = async (
  role: "manager" | "head_of_department",
): Promise<Employee[]> => {
  const res = await api.get(`/hr/employees/by-role/${role}`);
  const d = res.data?.data ?? res.data;
  return Array.isArray(d) ? d : [];
};

export const fetchDepartmentTree = async (): Promise<DepartmentTree> => {
  const res = await api.get("/employee/department/tree");
  return res.data?.data ?? res.data;
};

// ─────────────────────────────────────────────────────────────
// LEAVE — Types & API (keep as-is, clientId removed internally)
// ─────────────────────────────────────────────────────────────

export type LeaveStatus = "pending" | "approved" | "rejected" | "cancelled";
export type LeaveType =
  | "annual"
  | "sick"
  | "maternity"
  | "paternity"
  | "compassionate"
  | "study"
  | "unpaid";

export interface LeaveBalance {
  // A built-in LeaveType, or the key of a tenant-defined custom leave type.
  type: string;
  label: string;
  daysAllowed: number;
  daysUsed: number;
  daysLeft: number;
  carryOver?: boolean;
}

export interface LeaveDocument {
  name: string;
  url: string;
  mimeType: string;
  size: number;
  uploadedAt: string;
}

export interface LeaveRequest {
  _id: string;
  employeeId: {
    _id: string;
    firstName: string;
    lastName: string;
    jobTitle: string;
  } | null;
  tenantId: string;
  // A built-in LeaveType, or the key of a tenant-defined custom leave type.
  type: string;
  startDate: string;
  endDate: string;
  days: number;
  reason: string;
  status: LeaveStatus;
  reviewNote: string | null;
  reviewedAt: string | null;
  createdAt: string;
  documents: LeaveDocument[];
}

export interface LeaveStats {
  pending: number;
  byStatus: { _id: string; count: number }[];
  byType: { _id: string; count: number }[];
  recentApproved: LeaveRequest[];
}

// ── Leave Policy — Types ──────────────────────────────────────

export interface LeavePolicyEntry {
  type: string;
  daysAllowed: number;
  carryOver: boolean;
  maxCarryOverDays: number;
}

export interface LeavePolicy {
  _id: string;
  tenantId: string;
  locationId: {
    _id: string;
    name: string;
    country: string;
    city: string | null;
  } | null;
  policies: LeavePolicyEntry[];
  memberCount: number;
  effectiveFrom: string;
  createdAt: string;
}

export interface MyLeaveBalanceResponse {
  balances: LeaveBalance[];
  locationId: string | null;
  policyId: string | null;
}

export const fetchLeaveStats = async (): Promise<LeaveStats> => {
  const res = await api.get("/hr/leave/stats");
  return res.data?.data ?? res.data;
};

export const fetchTenantLeaveRequests = async (params?: {
  page?: number;
  limit?: number;
  status?: string;
  employeeId?: string;
  type?: string;
}): Promise<Paginated<LeaveRequest>> => {
  const res = await api.get("/hr/leave/requests", { params });
  return res.data?.data ?? res.data;
};

export const reviewLeaveRequest = async (
  id: string,
  dto: { status: "approved" | "rejected"; reviewNote?: string },
): Promise<LeaveRequest> => {
  const res = await api.patch(`/hr/leave/requests/${id}/review`, dto);
  return res.data?.data ?? res.data;
};

// ── Leave Policy — API calls ──────────────────────────────────

export const fetchAllLeavePolicies = async (): Promise<LeavePolicy[]> => {
  const res = await api.get("/hr/leave/policy");
  const d = res.data?.data ?? res.data;
  return Array.isArray(d) ? d : [];
};

export const fetchLeavePolicy = async (
  locationId: string | "default",
): Promise<LeavePolicy | null> => {
  const res = await api.get(`/hr/leave/policy/${locationId}`);
  return unwrapNullable(res);
};

export const fetchUncoveredLocations = async (): Promise<HrLocation[]> => {
  const res = await api.get("/hr/leave/policy/uncovered");
  const d = res.data?.data ?? res.data;
  return Array.isArray(d) ? d : [];
};

export const upsertLeavePolicy = async (dto: {
  locationId: string | null;
  policies: { type: string; daysAllowed: number; carryOver?: boolean }[];
}): Promise<LeavePolicy> => {
  const res = await api.post("/hr/leave/policy", dto);
  return res.data?.data ?? res.data;
};

// ── Custom leave types (beyond the built-in static ones) ──────

export interface CustomLeaveType {
  _id: string;
  tenantId: string;
  key: string;
  label: string;
  createdAt: string;
}

export const fetchCustomLeaveTypes = async (): Promise<CustomLeaveType[]> => {
  const res = await api.get("/hr/leave/custom-types");
  const d = res.data?.data ?? res.data;
  return Array.isArray(d) ? d : [];
};

export const createCustomLeaveType = async (
  label: string,
): Promise<CustomLeaveType> => {
  const res = await api.post("/hr/leave/custom-types", { label });
  return res.data?.data ?? res.data;
};

export const updateCustomLeaveType = async (
  id: string,
  label: string,
): Promise<CustomLeaveType> => {
  const res = await api.patch(`/hr/leave/custom-types/${id}`, { label });
  return res.data?.data ?? res.data;
};

export const deleteCustomLeaveType = async (id: string): Promise<void> => {
  await api.delete(`/hr/leave/custom-types/${id}`);
};

// ── Employee leave balance ─────────────────────────────────────

export const fetchMyLeaveBalance =
  async (): Promise<MyLeaveBalanceResponse> => {
    const res = await api.get("/employee/leave/balance");
    return res.data?.data ?? res.data;
  };

export const fetchMyLeaveRequests = async (): Promise<LeaveRequest[]> => {
  const res = await api.get("/employee/leave");
  const d = res.data?.data ?? res.data;
  return Array.isArray(d) ? d : [];
};

export const submitLeaveRequest = async (dto: {
  type: string;
  startDate: string;
  endDate: string;
  reason: string;
}): Promise<LeaveRequest> => {
  const res = await api.post("/employee/leave", dto);
  return res.data?.data ?? res.data;
};

export const cancelLeaveRequest = async (id: string): Promise<void> => {
  await api.patch(`/employee/leave/${id}/cancel`, {});
};

const HR_API_BASE = (api.defaults as any)?.baseURL ?? "/api";
export const resolveLeaveFileUrl = (url: string): string => {
  if (!url) return url;
  if (url.startsWith("http")) return url;
  const origin = new URL(HR_API_BASE).origin;
  return `${origin}${url}`;
};

// Same resolution, for employee-record file fields that aren't leave
// documents (certificates, etc.) — a relative /uploads/... path needs
// resolving against the API's own origin, same as every other module.
export const resolveEmployeeFileUrl = (url: string): string => {
  if (!url) return url;
  if (url.startsWith("http")) return url;
  const origin = new URL(HR_API_BASE).origin;
  return `${origin}${url}`;
};

export const uploadLeaveDocument = async (
  requestId: string,
  file: File,
): Promise<LeaveRequest> => {
  const form = new FormData();
  form.append("file", file);
  const res = await api.post(`/employee/leave/${requestId}/documents`, form);
  return res.data?.data ?? res.data;
};

export const removeLeaveDocument = async (
  requestId: string,
  fileUrl: string,
): Promise<LeaveRequest> => {
  const res = await api.delete(`/employee/leave/${requestId}/documents`, {
    data: { fileUrl },
  });
  return res.data?.data ?? res.data;
};

// ── Attendance — Types ────────────────────────────────────────

export type AttendanceStatus =
  | "present"
  | "late"
  | "remote"
  | "absent"
  | "on_leave";

export interface AttendanceRecord {
  _id: string;
  employeeId: string;
  tenantId: string;
  date: string;
  clockIn: string;
  clockOut: string | null;
  breakMinutes: number;
  breakStartedAt: string | null;
  hoursWorked: number | null;
  location: string;
  status: AttendanceStatus;
  note: string | null;
}

export interface AttendanceStats {
  weekHours: number;
  monthHours: number;
  daysPresent: number;
}

// ── Attendance — API calls ────────────────────────────────────

export const fetchActiveShift = async (): Promise<AttendanceRecord | null> => {
  const res = await api.get("/employee/attendance/active");
  const body = res.data;
  if (body && typeof body === "object" && "data" in body) {
    return body.data; // correctly returns null when there's no active shift
  }
  return body ?? null;
};

export const fetchAttendanceStats = async (): Promise<AttendanceStats> => {
  const res = await api.get("/employee/attendance/stats");
  return res.data?.data ?? res.data;
};

export const fetchAttendanceHistory = async (
  limit = 30,
): Promise<AttendanceRecord[]> => {
  const res = await api.get("/employee/attendance", { params: { limit } });
  const d = res.data?.data ?? res.data;
  return Array.isArray(d) ? d : [];
};

export const clockIn = async (dto: {
  location?: string;
}): Promise<AttendanceRecord> => {
  const res = await api.post("/employee/attendance/clock-in", dto);
  return res.data?.data ?? res.data;
};

export const startBreak = async (): Promise<AttendanceRecord> => {
  const res = await api.post("/employee/attendance/break/start", {});
  return res.data?.data ?? res.data;
};

export const endBreak = async (): Promise<AttendanceRecord> => {
  const res = await api.post("/employee/attendance/break/end", {});
  return res.data?.data ?? res.data;
};

export const clockOut = async (): Promise<AttendanceRecord> => {
  const res = await api.post("/employee/attendance/clock-out", {});
  return res.data?.data ?? res.data;
};

// ── Onboarding — Types ────────────────────────────────────────

export type OnboardingDocType = "text" | "pdf";

export interface OnboardingDocument {
  _id: string;
  tenantId: string;
  title: string;
  type: OnboardingDocType;
  content: string | null; // populated when type === "text"
  fileUrl: string | null; // populated when type === "pdf"
  originalFileName: string | null;
  order: number;
  isActive: boolean;
  createdAt: string;
}

export interface OnboardingAcknowledgement {
  documentId: string;
  documentTitle: string;
  acknowledged: boolean;
}

export interface EmployeeOnboardingRecord {
  _id: string;
  employeeId: string;
  tenantId: string;
  signatureName: string;
  signedAt: string;
  ipAddress: string | null;
  acknowledgements: OnboardingAcknowledgement[];
  completedAt: string;
}

export interface OnboardingStatusResponse {
  completed: boolean;
  documents: OnboardingDocument[]; // empty when completed === true
}

export interface EmployeeOnboardingTabResponse {
  completed: boolean;
  record: EmployeeOnboardingRecord | null;
}

export interface NextOfKin {
  name: string;
  relationship: string | null;
  phone: string;
}

export interface MedicalInfo {
  bloodGroup: string;
  allergies: string | null;
  conditions: string | null;
  medications: string | null;
  doctorName: string | null;
  doctorPhone: string | null;
}

export interface EmployeeReference {
  name: string;
  relationship: string | null;
  email: string | null;
  phone: string | null;
}

export interface EmployeeCertificate {
  name: string;
  fileUrl: string;
  originalFileName: string;
  uploadedAt: string;
}

export interface OnboardingSavedState {
  dateOfBirth: string | null;
  nationality: string | null;
  address: {
    street?: string;
    city?: string;
    state?: string;
    country?: string;
  } | null;
  nextOfKin: NextOfKin | null;
  emergencyContactName: string | null;
  emergencyContactPhone: string | null;
  medicalInfo: MedicalInfo | null;
  certificates: EmployeeCertificate[];
  references: EmployeeReference[];
}

export interface OnboardingStatusResponse {
  completed: boolean;
  step: number; // 0-4
  documents: OnboardingDocument[];
  saved: OnboardingSavedState | null;
}

// ── Onboarding — Tenant admin API ───────────────────────────────

export const fetchOnboardingDocuments = async (
  includeInactive = false,
): Promise<OnboardingDocument[]> => {
  const res = await api.get("/hr/onboarding-documents", {
    params: includeInactive ? { includeInactive: "true" } : undefined,
  });
  const d = res.data?.data ?? res.data;
  return Array.isArray(d) ? d : [];
};

export const createOnboardingDocument = async (dto: {
  title: string;
  type: OnboardingDocType;
  content?: string;
  order?: number;
  file?: File;
}): Promise<OnboardingDocument> => {
  const form = new FormData();
  form.append("title", dto.title);
  form.append("type", dto.type);
  if (dto.content) form.append("content", dto.content);
  if (dto.order !== undefined) form.append("order", String(dto.order));
  if (dto.file) form.append("file", dto.file);

  const res = await api.post("/hr/onboarding-documents", form, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return res.data?.data ?? res.data;
};

export const updateOnboardingDocument = async (
  id: string,
  dto: {
    title?: string;
    content?: string;
    order?: number;
    isActive?: boolean;
    file?: File;
  },
): Promise<OnboardingDocument> => {
  const form = new FormData();
  if (dto.title !== undefined) form.append("title", dto.title);
  if (dto.content !== undefined) form.append("content", dto.content);
  if (dto.order !== undefined) form.append("order", String(dto.order));
  if (dto.isActive !== undefined) form.append("isActive", String(dto.isActive));
  if (dto.file) form.append("file", dto.file);

  const res = await api.patch(`/hr/onboarding-documents/${id}`, form, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return res.data?.data ?? res.data;
};

export const deleteOnboardingDocument = async (id: string): Promise<void> => {
  await api.delete(`/hr/onboarding-documents/${id}`);
};

export const fetchEmployeeOnboardingRecord = async (
  employeeId: string,
): Promise<EmployeeOnboardingTabResponse> => {
  const res = await api.get(`/hr/onboarding-documents/employee/${employeeId}`);
  return res.data?.data ?? res.data;
};

// ── Onboarding — Employee self-service API ──────────────────────

export const fetchMyOnboardingStatus =
  async (): Promise<OnboardingStatusResponse> => {
    const res = await api.get("/employee/onboarding/status");
    return res.data?.data ?? res.data;
  };

export const completeMyOnboarding = async (dto: {
  signatureName: string;
  acknowledgedDocumentIds: string[];
}): Promise<EmployeeOnboardingRecord> => {
  const res = await api.post("/employee/onboarding/complete", dto);
  return res.data?.data ?? res.data;
};
// ── My Profile — self-service employee profile ─────────────────

export interface UpdateMyProfileDto {
  phone?: string;
  dateOfBirth?: string;
  address?: {
    street?: string;
    city?: string;
    state?: string;
    country?: string;
  };
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  bankName?: string;
  bankAccountNumber?: string;
  nationality?: string;
  nationalId?: string;
  educationLevel?: EducationLevel;
  occupationalCategory?: OccupationalCategory;
  hasDisability?: boolean;
  disabilityNote?: string;
}

export const fetchMyProfile = async (): Promise<Employee> => {
  const res = await api.get("/employee/profile");
  return res.data?.data ?? res.data;
};

export const updateMyProfile = async (
  dto: UpdateMyProfileDto,
): Promise<Employee> => {
  const res = await api.patch("/employee/profile", dto);
  return res.data?.data ?? res.data;
};

export interface SaveOnboardingPersonalDto {
  dateOfBirth: string;
  nationality?: string;
  address: string;
  nextOfKin: { name: string; relationship?: string; phone: string };
  emergencyContactName: string;
  emergencyContactRelationship?: string;
  emergencyContactPhone: string;
}

export const saveOnboardingPersonal = async (
  dto: SaveOnboardingPersonalDto,
): Promise<OnboardingStatusResponse> => {
  const res = await api.patch("/employee/onboarding/personal", dto);
  return res.data?.data ?? res.data;
};

export interface SaveOnboardingMedicalDto {
  bloodGroup: string;
  allergies?: string;
  conditions?: string;
  medications?: string;
  doctorName?: string;
  doctorPhone?: string;
}

export const saveOnboardingMedical = async (
  dto: SaveOnboardingMedicalDto,
): Promise<OnboardingStatusResponse> => {
  const res = await api.patch("/employee/onboarding/medical", dto);
  return res.data?.data ?? res.data;
};

export const uploadOnboardingCertificate = async (
  file: File,
  name?: string,
): Promise<EmployeeCertificate> => {
  const form = new FormData();
  form.append("file", file);
  if (name) form.append("name", name);
  const res = await api.post("/employee/onboarding/certificates", form, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return res.data?.data ?? res.data;
};

export const deleteOnboardingCertificate = async (
  fileUrl: string,
): Promise<void> => {
  await api.delete("/employee/onboarding/certificates", { data: { fileUrl } });
};

export interface SaveOnboardingReferencesDto {
  references: {
    name: string;
    relationship?: string;
    email?: string;
    phone?: string;
  }[];
}

export const saveOnboardingReferences = async (
  dto: SaveOnboardingReferencesDto,
): Promise<OnboardingStatusResponse> => {
  const res = await api.patch("/employee/onboarding/references", dto);
  return res.data?.data ?? res.data;
};

// ── Payroll Policy — Types ──────────────────────────────────────

export type DeductionCalculationBase =
  | "gross"
  | "gross_minus_transport"
  | "net"
  | "taxable_income"
  | "basic";

export type DeductionKind = "percentage" | "flat" | "progressive_brackets";

export interface TaxBracket {
  minAmount: number;
  maxAmount: number | null;
  rate: number;
}

export interface PayrollDeductionRule {
  key: string;
  label: string;
  kind: DeductionKind;
  calculationBase: DeductionCalculationBase;
  employeeRate: number;
  employerRate: number;
  employeeFlatAmount: number;
  employerFlatAmount: number;
  brackets: TaxBracket[];
  visibleToEmployee: boolean;
  isActive: boolean;
  isStatutoryPreset: boolean;
  /** Keys of other deduction lines taken off this line's base first (e.g. PAYE after NSSF). */
  baseReducedBy?: string[];
  /** 'selected' charges only the employees in `employeeIds`. Default 'all'. */
  appliesTo?: "all" | "selected";
  employeeIds?: string[];
}

export interface AllowanceType {
  key: string;
  label: string;
  isTransportAllowance: boolean;
  isTaxable: boolean;
}

export interface PayrollPolicy {
  _id: string;
  tenantId: string;
  locationId: {
    _id: string;
    name: string;
    country: string;
    city: string | null;
  } | null;
  currency: string;
  payFrequency: string;
  allowanceTypes: AllowanceType[];
  deductions: PayrollDeductionRule[];
  effectiveFrom: string;
  createdAt: string;
}

export interface UpsertPayrollPolicyDto {
  locationId?: string;
  currency: string;
  payFrequency?: string;
  allowanceTypes?: AllowanceType[];
  deductions?: PayrollDeductionRule[];
  effectiveFrom?: string;
}

// ── Payroll Policy — API calls ──────────────────────────────────

export const fetchAllPayrollPolicies = async (): Promise<PayrollPolicy[]> => {
  const res = await api.get("/hr/payroll/policy");
  const d = res.data?.data ?? res.data;
  return Array.isArray(d) ? d : [];
};

export const fetchPayrollPolicyForLocation = async (
  locationId: string,
): Promise<PayrollPolicy | null> => {
  const res = await api.get(`/hr/payroll/policy/for-location/${locationId}`);
  return unwrapNullable(res);
};

export const fetchDefaultPayrollPolicy =
  async (): Promise<PayrollPolicy | null> => {
    const res = await api.get("/hr/payroll/policy/default");
    return unwrapNullable(res);
  };

export const upsertPayrollPolicy = async (
  dto: UpsertPayrollPolicyDto,
): Promise<PayrollPolicy> => {
  const res = await api.post("/hr/payroll/policy", dto);
  return res.data?.data ?? res.data;
};

export const applyRwandaPayrollPreset = async (dto: {
  locationId?: string;
  overwrite?: boolean;
}): Promise<PayrollPolicy> => {
  const res = await api.post("/hr/payroll/policy/apply-rwanda-preset", dto);
  return res.data?.data ?? res.data;
};

// Optional payroll templates (starting points for any country) that can be
// loaded into a policy. By default loading one only adds the lines the policy
// doesn't have yet.
export interface PayrollTemplate {
  id: string;
  label: string;
  country: string;
  currency: string;
  payFrequency: "monthly";
  note: string;
  deductions: { key: string; label: string }[];
}

export const fetchPayrollTemplates = async (): Promise<PayrollTemplate[]> => {
  const res = await api.get("/hr/payroll/policy/templates");
  const d = res.data?.data ?? res.data;
  return Array.isArray(d) ? d : [];
};

export const applyPayrollTemplate = async (dto: {
  templateId: string;
  locationId?: string;
  replaceExisting?: boolean;
}): Promise<{
  policy: PayrollPolicy;
  added: string[];
  replaced: string[];
  kept: string[];
}> => {
  const res = await api.post("/hr/payroll/policy/apply-template", dto);
  return res.data?.data ?? res.data;
};

export const deletePayrollPolicy = async (policyId: string): Promise<void> => {
  await api.delete(`/hr/payroll/policy/${policyId}`);
};

// ── Employee Loans — Types ──────────────────────────────────────

export type LoanStatus =
  | "pending"
  | "active"
  | "rejected"
  | "paid_off"
  | "cancelled"
  | "paused";

export interface EmployeeLoan {
  _id: string;
  employeeId:
    | string
    | {
        _id: string;
        firstName: string;
        lastName: string;
        jobTitle?: string;
        employeeNumber?: string;
      };
  tenantId: string;
  label: string;
  principalAmount: number;
  currency: string;
  monthlyInstallment: number;
  outstandingBalance: number;
  status: LoanStatus;
  startDate: string;
  endDate: string | null;
  note: string | null;
  createdBy: "employee" | "tenant";
  requestedReason: string | null;
  decidedBy: string | null;
  decidedAt: string | null;
  rejectionReason: string | null;
  deductionHistory: {
    payrollRunId: string;
    amount: number;
    deductedAt: string;
  }[];
}

// ── Employee Loans — Tenant Side API calls ──────────────────────────────────

export const fetchAllLoans = async (
  status?: LoanStatus,
): Promise<EmployeeLoan[]> => {
  const res = await api.get("/hr/payroll/loans", {
    params: status ? { status } : undefined,
  });
  const d = res.data?.data ?? res.data;
  return Array.isArray(d) ? d : [];
};

export const fetchLoansForEmployee = async (
  employeeId: string,
): Promise<EmployeeLoan[]> => {
  const res = await api.get(`/hr/payroll/loans/employee/${employeeId}`);
  const d = res.data?.data ?? res.data;
  return Array.isArray(d) ? d : [];
};

export const fetchPendingLoans = async (): Promise<EmployeeLoan[]> => {
  const res = await api.get("/hr/payroll/loans/pending");
  const d = res.data?.data ?? res.data;
  return Array.isArray(d) ? d : [];
};

export const decideLoanRequest = async (
  loanId: string,
  dto: {
    decision: "approved" | "rejected";
    monthlyInstallment?: number;
    rejectionReason?: string;
    startDate?: string;
    endDate?: string;
  },
): Promise<EmployeeLoan> => {
  const res = await api.patch(`/hr/payroll/loans/${loanId}/decide`, dto);
  return res.data?.data ?? res.data;
};

export const deleteLoan = async (loanId: string): Promise<void> => {
  await api.delete(`/hr/payroll/loans/${loanId}`);
};

// ── Employee Loans — Employee Side API calls ──────────────────────────────────
export const fetchMyLoans = async (): Promise<EmployeeLoan[]> => {
  const res = await api.get("/employee/loans");
  const d = res.data?.data ?? res.data;
  return Array.isArray(d) ? d : [];
};

export const requestLoan = async (dto: {
  label: string;
  amountRequested: number;
  currency?: string;
  reason: string;
}): Promise<EmployeeLoan> => {
  const res = await api.post("/employee/loans", dto);
  return res.data?.data ?? res.data;
};

// ── Overtime — Types ─────────────────────────────────────────────

export type OvertimeStatus = "pending" | "approved" | "rejected";

// Which kind of day the overtime was worked on — drives the pay rate
// (Oct 2026 PO note: rules differ for ordinary weekdays vs. weekends
// vs. public holidays). "public_holiday" is self-reported by the
// employee at logging time, there's no holiday calendar; "weekend" vs
// "ordinary" is derived from workDate's day of week.
export type OvertimeDayType = "ordinary" | "weekend" | "public_holiday";

export interface EmployeeOvertimeLog {
  _id: string;
  employeeId:
    | string
    | {
        _id: string;
        firstName: string;
        lastName: string;
        employeeNumber?: string;
      };
  tenantId: string;
  workDate: string;
  isPublicHoliday: boolean;
  dayType: OvertimeDayType;
  periodLabel: string;
  periodStart: string;
  periodEnd: string;
  hoursLogged: number;
  hourlyRate: number;
  multiplier: number;
  amount: number;
  currency: string;
  note: string | null;
  status: OvertimeStatus;
  decidedBy: string | null;
  decidedAt: string | null;
  rejectionReason: string | null;
  createdAt: string;
}

// ── Overtime — Employee Side API calls ───────────────────────────

export const fetchMyOvertime = async (): Promise<EmployeeOvertimeLog[]> => {
  const res = await api.get("/employee/overtime");
  const d = res.data?.data ?? res.data;
  return Array.isArray(d) ? d : [];
};

export const logOvertime = async (dto: {
  workDate: string;
  hoursLogged: number;
  isPublicHoliday?: boolean;
  note?: string;
}): Promise<EmployeeOvertimeLog> => {
  const res = await api.post("/employee/overtime", dto);
  return res.data?.data ?? res.data;
};

export const deleteMyOvertime = async (logId: string): Promise<void> => {
  await api.delete(`/employee/overtime/${logId}`);
};

// The overtime policy that applies to me (my location, falling back
// to the tenant default) — null means my employer hasn't set one up,
// so the "Log Overtime" button should be disabled rather than letting
// the submit fail.
export const fetchMyOvertimePolicy =
  async (): Promise<OvertimePolicy | null> => {
    const res = await api.get("/employee/overtime/policy");
    return unwrapNullable(res);
  };

// ── Overtime — Tenant Side API calls ─────────────────────────────

export const fetchAllOvertime = async (
  status?: OvertimeStatus,
): Promise<EmployeeOvertimeLog[]> => {
  const res = await api.get("/hr/payroll/overtime", {
    params: status ? { status } : undefined,
  });
  const d = res.data?.data ?? res.data;
  return Array.isArray(d) ? d : [];
};

export const fetchPendingOvertime = async (): Promise<
  EmployeeOvertimeLog[]
> => {
  const res = await api.get("/hr/payroll/overtime/pending");
  const d = res.data?.data ?? res.data;
  return Array.isArray(d) ? d : [];
};

export const decideOvertimeRequest = async (
  logId: string,
  dto: { decision: "approved" | "rejected"; rejectionReason?: string },
): Promise<EmployeeOvertimeLog> => {
  const res = await api.patch(`/hr/payroll/overtime/${logId}/decide`, dto);
  return res.data?.data ?? res.data;
};

export const deleteOvertimeLog = async (logId: string): Promise<void> => {
  await api.delete(`/hr/payroll/overtime/${logId}`);
};

// ── Overtime Policy — Types ──────────────────────────────────────
// Tenant-configurable overtime rule, per location or tenant-wide
// default (mirrors PayrollPolicy). Overtime rules differ by the
// country a tenant operates from, so this replaces the old hardcoded
// 40hr/1.5x behavior — if no policy is configured for an employee's
// location (or the tenant default), overtime is not calculated for
// them at all. PO's Oct 2026 note.

export interface OvertimePolicyRates {
  ordinary: number; // Monday–Friday
  weekend: number; // Saturday/Sunday
  publicHoliday: number; // flagged as a public holiday
}

export interface OvertimePolicy {
  _id: string;
  tenantId: string;
  locationId: {
    _id: string;
    name: string;
    country: string;
    city: string | null;
  } | null;
  name: string;
  standardWeeklyHours: number;
  rates: OvertimePolicyRates;
  createdAt: string;
}

export interface UpsertOvertimePolicyDto {
  locationId?: string;
  name?: string;
  standardWeeklyHours: number;
  rates: OvertimePolicyRates;
}

// ── Overtime Policy — API calls ──────────────────────────────────

export const fetchAllOvertimePolicies = async (): Promise<OvertimePolicy[]> => {
  const res = await api.get("/hr/payroll/overtime-policy");
  const d = res.data?.data ?? res.data;
  return Array.isArray(d) ? d : [];
};

export const fetchOvertimePolicyForLocation = async (
  locationId: string,
): Promise<OvertimePolicy | null> => {
  const res = await api.get(
    `/hr/payroll/overtime-policy/for-location/${locationId}`,
  );
  return unwrapNullable(res);
};

export const fetchDefaultOvertimePolicy =
  async (): Promise<OvertimePolicy | null> => {
    const res = await api.get("/hr/payroll/overtime-policy/default");
    return unwrapNullable(res);
  };

export const upsertOvertimePolicy = async (
  dto: UpsertOvertimePolicyDto,
): Promise<OvertimePolicy> => {
  const res = await api.post("/hr/payroll/overtime-policy", dto);
  return res.data?.data ?? res.data;
};

export const deleteOvertimePolicy = async (policyId: string): Promise<void> => {
  await api.delete(`/hr/payroll/overtime-policy/${policyId}`);
};

// ── Payroll Runs — Types ────────────────────────────────────────

export type PayrollRunStatus = "draft" | "processed" | "paid";

export interface PayrollRun {
  _id: string;
  tenantId: string;
  locationId: { _id: string; name: string; country: string } | null;
  periodLabel: string;
  periodStart: string;
  periodEnd: string;
  runCurrency: string;
  status: PayrollRunStatus;
  employeeCount: number;
  totalGross: number;
  totalDeductions: number;
  totalNet: number;
  totalEmployerContributions: number;
  processedBy: string | null;
  processedAt: string | null;
  paidAt: string | null;
  createdAt: string;
}

export interface PayslipAllowanceLine {
  key: string;
  label: string;
  amount: number;
}

export interface PayslipDeductionLine {
  key: string;
  label: string;
  employeeAmount: number;
  employerAmount: number;
  visibleToEmployee: boolean;
}

export interface PayslipLoanLine {
  loanId: string;
  label: string;
  amountDeducted: number;
  remainingBalance: number;
}

export interface Payslip {
  _id: string;
  payrollRunId: string;
  employeeId: string;
  tenantId: string;
  employeeName: string;
  jobTitle: string | null;
  employeeNumber: string | null;
  periodLabel: string;
  periodStart: string;
  periodEnd: string;
  payCurrency: string;
  sourceCurrency: string | null;
  exchangeRateApplied: number | null;
  exchangeRateDate: string | null;
  basicSalary: number;
  allowances: PayslipAllowanceLine[];
  grossSalary: number;
  deductions: PayslipDeductionLine[];
  loanDeductions: PayslipLoanLine[];
  totalEmployeeDeductions: number;
  totalEmployerContributions: number;
  netSalary: number;
  notes: string | null;
  createdAt: string;
}

export interface CreatePayrollRunDto {
  periodLabel: string;
  periodStart: string;
  periodEnd: string;
  locationId?: string;
  runCurrency: string;
}

// ── Payroll Runs — API calls ────────────────────────────────────

export interface ManualExchangeRate {
  fromCurrency: string;
  rate: number;
}

export const fetchAllPayrollRuns = async (): Promise<PayrollRun[]> => {
  const res = await api.get("/hr/payroll/runs");
  const d = res.data?.data ?? res.data;
  return Array.isArray(d) ? d : [];
};

export const fetchPayrollRunDetail = async (
  runId: string,
): Promise<{ run: PayrollRun; payslips: Payslip[] }> => {
  const res = await api.get(`/hr/payroll/runs/${runId}`);
  return res.data?.data ?? res.data;
};

export const createPayrollRun = async (dto: {
  periodLabel: string;
  periodStart: string;
  periodEnd: string;
  locationId?: string;
  employeeId?: string;
  runCurrency: string;
  manualRates?: ManualExchangeRate[]; // ← new
}): Promise<PayrollRun> => {
  const res = await api.post("/hr/payroll/runs", dto);
  return res.data?.data ?? res.data;
};

export const recalculatePayrollRun = async (
  runId: string,
): Promise<PayrollRun> => {
  const res = await api.post(`/hr/payroll/runs/${runId}/recalculate`, {});
  return res.data?.data ?? res.data;
};

export const processPayrollRun = async (runId: string): Promise<PayrollRun> => {
  const res = await api.post(`/hr/payroll/runs/${runId}/process`, {});
  return res.data?.data ?? res.data;
};

export const markPayrollRunPaid = async (
  runId: string,
): Promise<PayrollRun> => {
  const res = await api.post(`/hr/payroll/runs/${runId}/mark-paid`, {});
  return res.data?.data ?? res.data;
};

export const discardPayrollRun = async (runId: string): Promise<void> => {
  await api.delete(`/hr/payroll/runs/${runId}`);
};

// ── Offboarding payroll — employees whose final pay has been
// approved and who've therefore dropped out of the normal payroll
// run (they're no longer active). Settled separately here. ──
export interface OffboardingPayable {
  _id: string;
  employeeId: string;
  employeeName: string;
  jobTitle: string;
  type: "termination" | "resignation";
  category: string | null;
  endDate: string;
  netFinalPay: number;
  grossFinalPay: number;
  currency: string;
  approvedAt: string | null;
  paid: boolean;
  paidAt: string | null;
  // Full frozen final-pay breakdown, as approved — drives "View more".
  breakdown: OffboardingFinalPay;
}

export const fetchOffboardingPayable = async (): Promise<
  OffboardingPayable[]
> => {
  const res = await api.get("/hr/payroll/runs/offboarding");
  return res.data?.data ?? res.data ?? [];
};

export const markOffboardingFinalPayPaid = async (
  recordId: string,
): Promise<void> => {
  await api.post(`/hr/payroll/runs/offboarding/${recordId}/mark-paid`, {});
};

export const fetchPayslipById = async (payslipId: string): Promise<Payslip> => {
  const res = await api.get(`/hr/payroll/runs/payslip/${payslipId}`);
  return res.data?.data ?? res.data;
};

export const fetchPayslipHtml = async (payslipId: string): Promise<string> => {
  const res = await api.get(`/hr/payroll/runs/payslip/${payslipId}/render`);
  return typeof res.data === "string" ? res.data : (res.data?.data ?? res.data);
};

// ── Payslip Template — Types & API ──────────────────────────────

export interface PayslipTemplate {
  _id: string;
  tenantId: string;
  logoUrl: string | null;
  accentColor: string;
  companyName: string | null;
  companyAddress: string | null;
  footerNote: string | null;
  showEmployerContributions: boolean;
  showLoanDeductions: boolean;
  showYearToDateSummary: boolean;
}

export interface UpdatePayslipTemplateDto {
  accentColor?: string;
  companyName?: string;
  companyAddress?: string;
  footerNote?: string;
  showEmployerContributions?: boolean;
  showLoanDeductions?: boolean;
  showYearToDateSummary?: boolean;
}

export const fetchPayslipTemplate = async (): Promise<PayslipTemplate> => {
  const res = await api.get("/hr/payroll/template");
  return res.data?.data ?? res.data;
};

export const updatePayslipTemplate = async (
  dto: Partial<Omit<PayslipTemplate, "_id" | "logoUrl">>,
): Promise<PayslipTemplate> => {
  const res = await api.patch("/hr/payroll/template", dto);
  return res.data?.data ?? res.data;
};

export const downloadPayslipPdf = async (
  payslipId: string,
  filename?: string,
): Promise<void> => {
  const res = await api.get(`/hr/payroll/runs/payslip/${payslipId}/pdf`, {
    responseType: "blob",
  });
  const blob = new Blob([res.data], { type: "application/pdf" });
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename ?? `payslip-${payslipId}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.URL.revokeObjectURL(url);
};

// The bulk bank payment file (CSV) for a processed or paid run. Returns
// how many lines it holds and how many employees have no bank details on
// file (they are marked MISSING in the file rather than left out).
export const downloadPayrollBankFile = async (
  runId: string,
): Promise<{ lines: number; missing: number }> => {
  const res = await api.get(`/hr/payroll/runs/${runId}/bank-file`, {
    responseType: "blob",
  });
  const disposition: string = res.headers?.["content-disposition"] ?? "";
  const filename =
    /filename="?([^";]+)"?/.exec(disposition)?.[1] ?? `payroll-bank-file.csv`;
  const blob = new Blob([res.data], { type: "text/csv;charset=utf-8" });
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.URL.revokeObjectURL(url);
  return {
    lines: Number(res.headers?.["x-payment-lines"] ?? 0),
    missing: Number(res.headers?.["x-missing-bank-details"] ?? 0),
  };
};

// Tenant-composed subject/body (PO, Oct 2026: "give the tenant the
// ability to type the body of the email themselves"). `body` may
// contain the literal token `{{employeeName}}`, substituted server-side
// with each recipient's own name — the "space to carry the employee
// name after the greeting" the PO asked for. Both optional: omitting
// either keeps the original fixed default for that part.
export interface PayslipEmailMessage {
  subject?: string;
  body?: string;
}

export const emailPayslip = async (
  payslipId: string,
  message?: PayslipEmailMessage,
): Promise<{ sentTo: string; sentAt: string }> => {
  const res = await api.post(
    `/hr/payroll/runs/payslip/${payslipId}/email`,
    message ?? {},
  );
  return res.data?.data ?? res.data;
};

export const emailAllPayslipsInRun = async (
  runId: string,
  message?: PayslipEmailMessage,
): Promise<{
  sent: number;
  failed: { employeeName: string; reason: string }[];
}> => {
  const res = await api.post(
    `/hr/payroll/runs/${runId}/email-all`,
    message ?? {},
  );
  return res.data?.data ?? res.data;
};

export interface PayslipTemplate {
  _id: string;
  logoUrl: string | null;
  accentColor: string;
  companyName: string | null;
  companyAddress: string | null;
  footerNote: string | null;
  showEmployerContributions: boolean;
  showLoanDeductions: boolean;
  showYearToDateSummary: boolean;
}

export interface MyPayslipSummary {
  _id: string;
  periodLabel: string;
  periodStart: string;
  periodEnd: string;
  payCurrency: string;
  grossSalary: number;
  netSalary: number;
  totalEmployeeDeductions: number;
  basicSalary: number;
  allowances: { key: string; label: string; amount: number }[];
  deductions: {
    key: string;
    label: string;
    employeeAmount: number;
    employerAmount: number;
    visibleToEmployee: boolean;
  }[];
  loanDeductions: {
    loanId: string;
    label: string;
    amountDeducted: number;
    remainingBalance: number;
  }[];
  totalEmployerContributions: number;
  emailedAt: string | null;
}

export interface PayslipMonthSummary {
  period: string;
  grossPay: number;
  netPay: number;
  status: string;
  _id: string;
}

export interface PayrollSummary {
  ytdGross: number;
  ytdNet: number;
  ytdDeductions: number;
  months: PayslipMonthSummary[];
}

export const uploadPayslipLogo = async (
  file: File,
): Promise<PayslipTemplate> => {
  const formData = new FormData();
  formData.append("file", file);
  const res = await api.post("/hr/payroll/template/logo", formData, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return res.data?.data ?? res.data;
};
// ── Employee self-service — My Payslips ─────────────────────────

export const fetchMyPayslips = async (): Promise<MyPayslipSummary[]> => {
  const res = await api.get("/employee/payslips");
  const d = res.data?.data ?? res.data;
  return Array.isArray(d) ? d : [];
};

export const fetchMyPayslipHtml = async (
  payslipId: string,
): Promise<string> => {
  const res = await api.get(`/employee/payslips/${payslipId}/render`);
  return typeof res.data === "string" ? res.data : (res.data?.data ?? res.data);
};

export interface EmployeePeriodStatus {
  status: "draft" | "processed" | "paid";
  payslipId: string;
  runId: string;
  netSalary: number;
  payCurrency: string;
}

export const fetchMyPayrollSummary = async (): Promise<PayrollSummary> => {
  const res = await api.get("/employee/payroll/my-summary");
  return res.data?.data ?? res.data;
};

// NEW — returns a map keyed by employeeId. Employees with no entry
// simply haven't been calculated for this period yet ("not_started").
export const fetchAllEmployeesPeriodStatus = async (
  periodLabel: string,
): Promise<Record<string, EmployeePeriodStatus>> => {
  const res = await api.get("/hr/payroll/runs/period-status", {
    params: { periodLabel },
  });
  return res.data?.data ?? res.data ?? {};
};

export const fetchLiveFxRate = async (
  from: string,
  to: string,
): Promise<{ rate: number; fetchedAt: string; stale: boolean }> => {
  const res = await api.get("/hr/payroll/runs/fx-preview", {
    params: { from, to },
  });
  return res.data?.data ?? res.data;
};

export const downloadMyPayslipPdf = async (
  payslipId: string,
): Promise<void> => {
  const res = await api.get(`/employee/payslips/${payslipId}/pdf`, {
    responseType: "blob",
  });
  const blob = new Blob([res.data], { type: "application/pdf" });
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `payslip-${payslipId}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.URL.revokeObjectURL(url);
};

export interface EmployeePayrollSnapshot {
  latestPayslip: MyPayslipSummary | null;
  ytdGross: number;
  ytdNet: number;
  loans: EmployeeLoan[];
}

export const fetchEmployeePayrollSnapshot = async (
  employeeId: string,
): Promise<EmployeePayrollSnapshot> => {
  // Uses GET /hr/payroll/loans/employee/:employeeId (confirmed
  // real on EmployeeLoanController) plus ONE new backend route for
  // an employee's payslip history from the TENANT's perspective —
  // getMyPayslips() only works for the employee's OWN token.
  const [loansRes, payslipsRes] = await Promise.all([
    api.get(`/hr/payroll/loans/employee/${employeeId}`),
    api.get(`/hr/payroll/runs/employee/${employeeId}/payslips`),
  ]);
  const loans: EmployeeLoan[] = loansRes.data?.data ?? loansRes.data ?? [];
  const payslips: MyPayslipSummary[] =
    payslipsRes.data?.data ?? payslipsRes.data ?? [];

  const sorted = [...payslips].sort(
    (a, b) => new Date(b.periodEnd).getTime() - new Date(a.periodEnd).getTime(),
  );
  const latestPayslip = sorted[0] ?? null;
  const ytdGross = payslips.reduce((s, p) => s + p.grossSalary, 0);
  const ytdNet = payslips.reduce((s, p) => s + p.netSalary, 0);

  return { latestPayslip, ytdGross, ytdNet, loans };
};
// ═══════════════════════════════════════════════════════════════
// ADD — gross-up calculator
// ═══════════════════════════════════════════════════════════════

export interface GrossUpResult {
  targetNet: number;
  grossSalary: number;
  currency: string;
}

export const calculateGrossUp = async (dto: {
  targetNet: number;
  locationId?: string;
}): Promise<GrossUpResult> => {
  const res = await api.post("/hr/payroll/policy/gross-up", dto);
  return res.data?.data ?? res.data;
};

export interface DirectReport {
  _id: string;
  firstName: string;
  lastName: string;
  jobTitle: string;
  email?: string;
  teamId: HrTeam | string | null;
  locationId: HrLocation | string | null;
  employmentType?: EmploymentType;
  employmentStatus?: EmploymentStatus;
  startDate?: string;
  probationEndDate?: string | null;
}

export interface TerminateEmployeeDto {
  endDate: string;
  reason: string;
  status: "terminated" | "resigned";
  reassignDirectReportsTo?: string;
  // Termination category drives the offboarding fairness-checklist
  // defaults and statutory guidance. Only meaningful when status is
  // "terminated".
  category?: string;
  // How the notice period is being handled.
  noticeType?: string;
}

export const fetchMyDirectReports = async (): Promise<DirectReport[]> => {
  const res = await api.get("/employee/my-team");
  const d = res.data?.data ?? res.data;
  return Array.isArray(d) ? d : [];
};

export const fetchDirectReportsOf = async (
  employeeId: string,
): Promise<DirectReport[]> => {
  const res = await api.get(`/hr/employees/${employeeId}/direct-reports`);
  const d = res.data?.data ?? res.data;
  return Array.isArray(d) ? d : [];
};

export const promoteManagerToHeadOfDepartment = async (dto: {
  teamId: string;
  promotedManagerId: string;
  regularsReassignToManagerId?: string;
}): Promise<{
  newHod: Employee;
  reassignedManagers: number;
  reassignedRegulars: number;
}> => {
  const res = await api.post("/hr/employees/promote-to-hod", dto);
  return res.data?.data ?? res.data;
};

// ─────────────────────────────────────────────────────────────
// My Department — Head of Department view
// ─────────────────────────────────────────────────────────────
export interface DepartmentManager {
  _id: string;
  firstName: string;
  lastName: string;
  jobTitle: string;
  avatarUrl?: string | null;
  reports: DirectReport[];
}

export interface MyDepartmentResponse {
  managers: DepartmentManager[];
  totalEmployees: number;
}

export const fetchMyDepartment = async (): Promise<MyDepartmentResponse> => {
  try {
    const res = await api.get("/employee/my-department");
    const d = res.data?.data ?? res.data;
    if (d && Array.isArray(d.managers)) return d;
    if (Array.isArray(d)) {
      const managers = d as DepartmentManager[];
      return {
        managers,
        totalEmployees: managers.reduce(
          (s, m) => s + (m.reports?.length ?? 0),
          0,
        ),
      };
    }
  } catch {
    // fall through to empty
  }
  return { managers: [], totalEmployees: 0 };
};

export const fetchEmployeeRecords = async (
  employeeId: string,
): Promise<EmployeeRecord[]> => {
  const res = await api.get(`/hr/employees/${employeeId}/records`);
  const d = res.data?.data ?? res.data;
  return Array.isArray(d) ? d : [];
};

export const addEmployeeRecord = async (
  employeeId: string,
  dto: { type: EmployeeRecordType; description: string },
): Promise<EmployeeRecord> => {
  const res = await api.post(`/hr/employees/${employeeId}/records`, dto);
  return res.data?.data ?? res.data;
};
