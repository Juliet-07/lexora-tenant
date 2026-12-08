import { useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import AvatarUploader from "@/components/AvatarUploader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import {
  Mail,
  Phone,
  MapPin,
  Briefcase,
  CalendarDays,
  Clock,
  CheckCircle2,
  Users,
  FolderKanban,
  Star,
  Target,
  Wallet,
  Shield,
  FileText,
  Download,
  MessageSquare,
  Building2,
  PiggyBank,
  CreditCard,
  Banknote,
  TrendingUp,
  Pencil,
  Save,
  X,
  Loader2,
  Folder,
  GraduationCapIcon,
  HeartPulse,
} from "lucide-react";
import { EmployeeDocumentsPanel } from "@/components/hr/EmployeeDocumentsPanel";
import { useToast } from "@/hooks/use-toast";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  fetchMyProfile,
  updateMyProfile,
  fetchActiveShift,
  fetchAttendanceStats,
  fetchAttendanceHistory,
  fetchMyLeaveBalance,
  fetchMyLeaveRequests,
  type Employee,
  type HrTeam,
  type HrLocation,
  type UpdateMyProfileDto,
  type EducationLevel,
  type OccupationalCategory,
  EDUCATION_LEVELS,
  OCCUPATIONAL_CATEGORIES,
  downloadMyPayslipPdf,
  fetchMyPayrollSummary,
  resolveEmployeeFileUrl,
} from "@/lib/hr/hr-api";
import { fetchMyPerformanceSummary } from "@/lib/hr/hr-performance-api";
import { isHeadOfDepartment } from "@/lib/hr/hierarchy";
import {
  fetchMyAssignedClients,
  type ApiClient,
} from "@/lib/client/clients-api";
import { fetchMyMandates, type Mandate } from "@/lib/crm/mandates-api";

// ─── Dummy data — for modules with no backend yet ──────────────

const DUMMY = {
  performance: {
    overall: 78,
    rating: 4.3,
    cycles: [
      {
        cycle: "H1 2026",
        period: "Jan – Jun 2026",
        completedOn: "2026-06-28",
        reviewer: "Amina Khan",
        kpiScore: 82.4,
        rating: 4.4,
        band: "Exceeds Expectations",
        status: "Completed" as const,
      },
      {
        cycle: "H2 2025",
        period: "Jul – Dec 2025",
        completedOn: "2025-12-20",
        reviewer: "Amina Khan",
        kpiScore: 76.1,
        rating: 4.1,
        band: "Meets Expectations",
        status: "Completed" as const,
      },
      {
        cycle: "H1 2025",
        period: "Jan – Jun 2025",
        completedOn: "2025-06-25",
        reviewer: "David Osei",
        kpiScore: 71.8,
        rating: 3.8,
        band: "Meets Expectations",
        status: "Completed" as const,
      },
      {
        cycle: "H2 2024",
        period: "Jul – Dec 2024",
        completedOn: "2024-12-18",
        reviewer: "David Osei",
        kpiScore: 68.5,
        rating: 3.6,
        band: "Meets Expectations",
        status: "Completed" as const,
      },
    ],
  },

  payroll: {
    ytdGross: 22905,
    nextPayDate: "2026-06-30",
    pensionPot: 14200,
    loans: [{ type: "Salary Advance", balance: 750, installment: 63 }],
    payslips: [
      { period: "May 2026", net: 4585, date: "2026-05-30", gross: 6200 },
      { period: "Apr 2026", net: 4225, date: "2026-04-30", gross: 5705 },
      { period: "Mar 2026", net: 4072, date: "2026-03-30", gross: 5500 },
    ],
  },
  benefits: [
    {
      name: "Pension Plan (Employer 8% + You 6%)",
      value: "Active",
      note: "Vested: £14,200",
    },
    {
      name: "Health Insurance — Family Cover",
      value: "Active",
      note: "Bupa, Tier 2",
    },
    { name: "Life Insurance — 4× Salary", value: "Active", note: "" },
    { name: "Wellness Stipend", value: "£600 / year", note: "£250 used" },
  ],
};

// ─── Helpers ──────────────────────────────────────────────────

const ATTENDANCE_STYLE: Record<string, string> = {
  late: "bg-warning/10 text-warning border-warning/20",
  remote: "bg-info/10 text-info border-info/20",
  present: "bg-success/10 text-success border-success/20",
  absent: "bg-destructive/10 text-destructive border-destructive/20",
  on_leave: "bg-muted text-muted-foreground border-border",
};

const LEAVE_STATUS_STYLE: Record<string, string> = {
  pending: "bg-warning/10 text-warning border-warning/20",
  approved: "bg-success/10 text-success border-success/20",
  rejected: "bg-destructive/10 text-destructive border-destructive/20",
  cancelled: "bg-muted text-muted-foreground border-border",
};

const fmt = (d: string) =>
  new Date(d).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
const fmtShort = (d: string) =>
  new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
const fmtTime = (d: string) =>
  new Date(d).toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
  });

const currency = (n: number) =>
  `£${n.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const fmtSalary = (
  amount: number | null | undefined,
  currencyCode?: string | null,
) => {
  if (amount == null) return "—";
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: currencyCode || "USD",
      maximumFractionDigits: 0,
    }).format(amount);
  } catch {
    return `${currencyCode ?? ""} ${amount.toLocaleString()}`.trim();
  }
};

const teamName = (e: Employee) =>
  typeof e.teamId === "object" && e.teamId !== null
    ? (e.teamId as HrTeam).name
    : "—";
const reportsTo = (e: Employee): string => {
  if (isHeadOfDepartment(e)) {
    // reportsToTenantId — your API likely returns a tenant object or just an ID
    if (
      typeof e.reportsToTenantId === "object" &&
      e.reportsToTenantId !== null
    ) {
      return (e.reportsToTenantId as any).name ?? "Organisation";
    }
    return e.reportsToTenantId ? "Organisation" : "—";
  }

  // Everyone else reports to their manager via reportsToManagerId
  if (
    typeof e.reportsToManagerId === "object" &&
    e.reportsToManagerId !== null
  ) {
    const mgr = e.reportsToManagerId as any;
    return `${mgr.firstName ?? ""} ${mgr.lastName ?? ""}`.trim() || "—";
  }

  return "—";
};
const locName = (e: Employee) =>
  typeof e.locationId === "object" && e.locationId !== null
    ? (e.locationId as HrLocation).name
    : "—";

const fmtAddress = (a: Employee["address"]) => {
  if (!a) return "—";
  const parts = [a.street, a.city, a.state, a.country].filter(Boolean);
  return parts.length ? parts.join(", ") : "—";
};

// ─── Component ────────────────────────────────────────────────

export default function MyProfile() {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [activePayslip, setActivePayslip] = useState<
    (typeof DUMMY.payroll.payslips)[0] | null
  >(null);

  const { data: profile, isLoading: profileLoading } = useQuery({
    queryKey: ["my-profile"],
    queryFn: fetchMyProfile,
    staleTime: 30_000,
  });

  const { data: attStats } = useQuery({
    queryKey: ["attendance-stats"],
    queryFn: fetchAttendanceStats,
    staleTime: 60_000,
  });
  const { data: attHistory = [] } = useQuery({
    queryKey: ["attendance-history"],
    queryFn: () => fetchAttendanceHistory(5),
    staleTime: 60_000,
  });
  const { data: leaveBalanceResp } = useQuery({
    queryKey: ["my-leave-balance"],
    queryFn: fetchMyLeaveBalance,
    staleTime: 60_000,
  });
  const { data: leaveRequests = [] } = useQuery({
    queryKey: ["my-leave-requests"],
    queryFn: fetchMyLeaveRequests,
    staleTime: 60_000,
  });

  const { data: payrollData, isLoading: payrollLoading } = useQuery({
    queryKey: ["my-payroll-summary"],
    queryFn: fetchMyPayrollSummary,
  });

  const { data: performanceData, isLoading: performanceLoading } = useQuery({
    queryKey: ["my-performance-summary"],
    queryFn: fetchMyPerformanceSummary,
  });

  const { data: assignedClients = [] } = useQuery({
    queryKey: ["my-assigned-clients"],
    queryFn: fetchMyAssignedClients,
    staleTime: 60_000,
  });
  const { data: myMandates = [] } = useQuery({
    queryKey: ["myMandates"],
    queryFn: fetchMyMandates,
    staleTime: 60_000,
  });

  const leaveBalances = leaveBalanceResp?.balances ?? [];
  const annualBalance = leaveBalances.find((b) => b.type === "annual");
  const sickBalance = leaveBalances.find((b) => b.type === "sick");
  const upcomingLeave = leaveRequests.filter(
    (r) => r.status === "approved" && new Date(r.startDate) > new Date(),
  );

  const [editingPersonal, setEditingPersonal] = useState(false);
  const [draft, setDraft] = useState<UpdateMyProfileDto>({});

  useEffect(() => {
    if (profile && !editingPersonal) {
      setDraft({
        dateOfBirth: profile.dateOfBirth ?? undefined,
        nationality: profile.nationality ?? undefined,
        address: profile.address ?? {},
        emergencyContactName: profile.emergencyContactName ?? undefined,
        emergencyContactPhone: profile.emergencyContactPhone ?? undefined,
        educationLevel: profile.educationLevel ?? undefined,
        occupationalCategory: profile.occupationalCategory ?? undefined,
        hasDisability: profile.hasDisability ?? false,
        disabilityNote: profile.disabilityNote ?? undefined,
      });
    }
  }, [profile, editingPersonal]);

  const updateMutation = useMutation({
    mutationFn: updateMyProfile,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["my-profile"] });
      setEditingPersonal(false);
      toast({ title: "Profile updated" });
    },
    onError: (err: any) =>
      toast({
        title: "Update failed",
        description: err?.response?.data?.message ?? "Please try again.",
      }),
  });

  const startEdit = () => setEditingPersonal(true);
  const cancelEdit = () => setEditingPersonal(false);
  const saveEdit = () => updateMutation.mutate(draft);

  const download = (label: string) =>
    toast({ title: "Download started", description: label });

  if (profileLoading || !profile) {
    return (
      <div className="flex items-center justify-center h-64 gap-2 text-muted-foreground">
        <Loader2 className="h-5 w-5 animate-spin" />
        <span className="text-sm">Loading profile…</span>
      </div>
    );
  }

  const initials =
    `${profile.firstName[0] ?? ""}${profile.lastName[0] ?? ""}`.toUpperCase();

  return (
    <div className="space-y-6">
      <div className="bg-gradient-to-br from-primary to-secondary text-white rounded-xl p-6">
        <div className="flex items-start gap-4">
          <AvatarUploader
            src={profile.avatarUrl}
            initials={initials}
            className="ring-4 ring-white/20"
            fallbackClassName="bg-white/10 text-white text-2xl font-semibold"
          />
          <div className="flex-1 min-w-0">
            <h1 className="text-2xl font-bold text-white">
              {profile.firstName} {profile.lastName}
            </h1>
            <p className="text-white/80">
              {profile.jobTitle} · {teamName(profile)}
            </p>
            <div className="flex flex-wrap gap-2 mt-3">
              <Badge
                variant="outline"
                className="bg-white/10 text-white border-white/30 capitalize"
              >
                {profile.employmentStatus?.replace("_", " ")}
              </Badge>
              <Badge
                variant="outline"
                className="bg-white/10 text-white border-white/30"
              >
                {profile.employeeNumber}
              </Badge>
              <Badge
                variant="outline"
                className="bg-white/10 text-white border-white/30"
              >
                Reports to {reportsTo(profile)}
              </Badge>
            </div>
          </div>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-5 text-sm">
          <div className="bg-white/10 rounded-lg p-3">
            <p className="text-xs opacity-80">Performance</p>
            <p className="font-bold text-lg">
              {performanceData?.latestReview?.score != null
                ? `${performanceData.latestReview.score}`
                : "—"}
              %
            </p>
          </div>
          <div className="bg-white/10 rounded-lg p-3">
            <p className="text-xs opacity-80">This month</p>
            <p className="font-bold text-lg">{attStats?.monthHours ?? 0}h</p>
          </div>
          <div className="bg-white/10 rounded-lg p-3">
            <p className="text-xs opacity-80">Active Projects</p>
            <p className="font-bold text-lg">{myMandates.length}</p>
          </div>
          <div className="bg-white/10 rounded-lg p-3">
            <p className="text-xs opacity-80">YTD Gross</p>
            <p className="font-bold text-lg">
              {payrollData?.ytdGross != null
                ? `$${payrollData.ytdGross.toLocaleString()}`
                : "—"}
            </p>
          </div>
        </div>
      </div>

      <Tabs defaultValue="overview" className="space-y-4">
        <TabsList className="w-full flex-wrap h-auto gap-1 bg-muted/50 p-1">
          <TabsTrigger value="overview" className="text-xs">
            Overview
          </TabsTrigger>
          <TabsTrigger value="work" className="text-xs">
            Work
          </TabsTrigger>
          <TabsTrigger value="time" className="text-xs">
            Time & Leave
          </TabsTrigger>
          <TabsTrigger value="performance" className="text-xs">
            Performance
          </TabsTrigger>
          <TabsTrigger value="payroll" className="text-xs">
            Payroll
          </TabsTrigger>
          <TabsTrigger value="documents" className="text-xs">
            Documents
          </TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-4">
          <div className="grid md:grid-cols-2 gap-4">
            <Card>
              <CardContent className="p-4 space-y-2 text-sm">
                <h3 className="font-semibold text-base mb-2">
                  Contact Details
                </h3>
                <Row icon={Mail} label="Email" value={profile.email} />
                {profile.phone && (
                  <Row icon={Phone} label="Phone" value={profile.phone} />
                )}
                <Row icon={MapPin} label="Location" value={locName(profile)} />
                <Row
                  icon={Building2}
                  label="Address"
                  value={fmtAddress(profile.address)}
                />
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4 space-y-2 text-sm">
                <h3 className="font-semibold text-base mb-2">Employment</h3>
                <Row
                  icon={Briefcase}
                  label="Reports to"
                  value={reportsTo(profile)}
                />
                <Row
                  icon={CalendarDays}
                  label="Joined"
                  value={fmt(profile.startDate ?? profile.createdAt)}
                />
                <Row
                  icon={Shield}
                  label="Type"
                  value={(profile.employmentType ?? "").replace("_", " ")}
                />
                <Row
                  icon={Wallet}
                  label="Salary"
                  value={fmtSalary(profile.salary, profile.salaryCurrency)}
                />
                {(profile.allowances ?? []).length > 0 && (
                  <div className="flex items-start justify-between gap-3 py-1.5">
                    <span className="text-muted-foreground flex items-center gap-2 text-xs shrink-0">
                      <Wallet className="h-3.5 w-3.5" /> Allowances
                    </span>
                    <div className="text-right space-y-0.5">
                      {profile.allowances.map((a) => (
                        <p key={a.key} className="text-sm font-medium">
                          {a.label}:{" "}
                          {fmtSalary(
                            a.amount,
                            a.currency ?? profile.salaryCurrency,
                          )}
                        </p>
                      ))}
                    </div>
                  </div>
                )}
                <Row
                  icon={FileText}
                  label="Tax ID"
                  value={profile.taxId ?? "—"}
                />
              </CardContent>
            </Card>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <MiniStat
              label="Clients"
              value={assignedClients.length}
              icon={Users}
            />
            <MiniStat
              label="Projects"
              value={myMandates.length}
              icon={FolderKanban}
            />
            <MiniStat
              label="This month"
              value={`${attStats?.monthHours ?? 0}h`}
              icon={Clock}
            />
            <MiniStat
              label="Annual left"
              value={`${annualBalance?.daysLeft ?? 0}d`}
              icon={CalendarDays}
            />
          </div>

          <Card>
            <CardContent className="p-4 space-y-3 text-sm">
              <div className="flex items-center justify-between mb-1">
                <h3 className="font-semibold text-base">
                  Personal & Emergency Contact
                </h3>
                {!editingPersonal ? (
                  <Button size="sm" variant="outline" onClick={startEdit}>
                    <Pencil className="h-3.5 w-3.5 mr-1.5" /> Edit
                  </Button>
                ) : (
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={cancelEdit}
                      disabled={updateMutation.isPending}
                    >
                      <X className="h-3.5 w-3.5 mr-1.5" /> Cancel
                    </Button>
                    <Button
                      size="sm"
                      onClick={saveEdit}
                      disabled={updateMutation.isPending}
                    >
                      {updateMutation.isPending ? (
                        <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                      ) : (
                        <Save className="h-3.5 w-3.5 mr-1.5" />
                      )}
                      Save
                    </Button>
                  </div>
                )}
              </div>

              {!editingPersonal ? (
                <>
                  <Row
                    icon={CalendarDays}
                    label="Date of birth"
                    value={profile.dateOfBirth ? fmt(profile.dateOfBirth) : "—"}
                  />
                  <Row
                    icon={Shield}
                    label="Nationality"
                    value={profile.nationality ?? "—"}
                  />
                  <Row
                    icon={Building2}
                    label="Address"
                    value={fmtAddress(profile.address)}
                  />
                  <Row
                    icon={Phone}
                    label="Emergency contact name"
                    value={profile.emergencyContactName ?? "—"}
                  />
                  <Row
                    icon={Phone}
                    label="Emergency contact phone"
                    value={profile.emergencyContactPhone ?? "—"}
                  />
                  <Row
                    icon={GraduationCapIcon}
                    label="Education level"
                    value={
                      EDUCATION_LEVELS.find(
                        (e) => e.value === profile.educationLevel,
                      )?.label ?? "Not specified"
                    }
                  />
                  <Row
                    icon={Briefcase}
                    label="Occupational category"
                    value={
                      OCCUPATIONAL_CATEGORIES.find(
                        (o) => o.value === profile.occupationalCategory,
                      )?.label ?? "Not specified"
                    }
                  />
                  <Row
                    icon={Shield}
                    label="Disability status"
                    value={profile.hasDisability ? "Yes" : "No"}
                  />
                </>
              ) : (
                <div className="grid sm:grid-cols-2 gap-3 pt-1">
                  <div className="space-y-1.5">
                    <Label htmlFor="dob">Date of birth</Label>
                    <Input
                      id="dob"
                      type="date"
                      value={
                        draft.dateOfBirth ? draft.dateOfBirth.slice(0, 10) : ""
                      }
                      onChange={(e) =>
                        setDraft((p) => ({ ...p, dateOfBirth: e.target.value }))
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="nationality">Nationality</Label>
                    <Input
                      id="nationality"
                      value={draft.nationality ?? ""}
                      onChange={(e) =>
                        setDraft((p) => ({ ...p, nationality: e.target.value }))
                      }
                    />
                  </div>
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="addr-street">Street address</Label>
                    <Input
                      id="addr-street"
                      value={draft.address?.street ?? ""}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          address: { ...p.address, street: e.target.value },
                        }))
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="addr-city">City</Label>
                    <Input
                      id="addr-city"
                      value={draft.address?.city ?? ""}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          address: { ...p.address, city: e.target.value },
                        }))
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="addr-state">State / Region</Label>
                    <Input
                      id="addr-state"
                      value={draft.address?.state ?? ""}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          address: { ...p.address, state: e.target.value },
                        }))
                      }
                    />
                  </div>
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="addr-country">Country</Label>
                    <Input
                      id="addr-country"
                      value={draft.address?.country ?? ""}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          address: { ...p.address, country: e.target.value },
                        }))
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="ec-name">Emergency contact name</Label>
                    <Input
                      id="ec-name"
                      value={draft.emergencyContactName ?? ""}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          emergencyContactName: e.target.value,
                        }))
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="ec-phone">Emergency contact phone</Label>
                    <Input
                      id="ec-phone"
                      value={draft.emergencyContactPhone ?? ""}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          emergencyContactPhone: e.target.value,
                        }))
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Education level</Label>
                    <Select
                      value={draft.educationLevel ?? ""}
                      onValueChange={(v) =>
                        setDraft((p) => ({
                          ...p,
                          educationLevel: v as EducationLevel,
                        }))
                      }
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select…" />
                      </SelectTrigger>
                      <SelectContent>
                        {EDUCATION_LEVELS.map((e) => (
                          <SelectItem key={e.value} value={e.value}>
                            {e.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Occupational category</Label>
                    <Select
                      value={draft.occupationalCategory ?? ""}
                      onValueChange={(v) =>
                        setDraft((p) => ({
                          ...p,
                          occupationalCategory: v as OccupationalCategory,
                        }))
                      }
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select…" />
                      </SelectTrigger>
                      <SelectContent>
                        {OCCUPATIONAL_CATEGORIES.map((o) => (
                          <SelectItem key={o.value} value={o.value}>
                            {o.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5 sm:col-span-2">
                    <label className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={draft.hasDisability ?? false}
                        onChange={(e) =>
                          setDraft((p) => ({
                            ...p,
                            hasDisability: e.target.checked,
                          }))
                        }
                      />
                      I have a disability
                    </label>
                    {draft.hasDisability && (
                      <Textarea
                        rows={2}
                        placeholder="Optional note (kept private, used for reporting only)"
                        value={draft.disabilityNote ?? ""}
                        onChange={(e) =>
                          setDraft((p) => ({
                            ...p,
                            disabilityNote: e.target.value,
                          }))
                        }
                      />
                    )}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Details given during onboarding */}
          <Card>
            <CardContent className="p-4 space-y-1 text-sm">
              <h3 className="font-semibold text-base mb-1">Next of kin</h3>
              <Row
                icon={Users}
                label="Name"
                value={profile.nextOfKin?.name ?? "—"}
              />
              <Row
                icon={Users}
                label="Relationship"
                value={profile.nextOfKin?.relationship ?? "—"}
              />
              <Row
                icon={Phone}
                label="Phone"
                value={profile.nextOfKin?.phone ?? "—"}
              />
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4 space-y-1 text-sm">
              <h3 className="font-semibold text-base mb-1">
                Medical information
              </h3>
              <Row
                icon={HeartPulse}
                label="Blood group"
                value={profile.medicalInfo?.bloodGroup ?? "—"}
              />
              <Row
                icon={HeartPulse}
                label="Allergies"
                value={profile.medicalInfo?.allergies ?? "—"}
              />
              <Row
                icon={HeartPulse}
                label="Conditions"
                value={profile.medicalInfo?.conditions ?? "—"}
              />
              <Row
                icon={HeartPulse}
                label="Medications"
                value={profile.medicalInfo?.medications ?? "—"}
              />
              <Row
                icon={Phone}
                label="Doctor"
                value={
                  [
                    profile.medicalInfo?.doctorName,
                    profile.medicalInfo?.doctorPhone,
                  ]
                    .filter(Boolean)
                    .join(" · ") || "—"
                }
              />
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4 space-y-2 text-sm">
              <h3 className="font-semibold text-base mb-1">
                Certificates ({profile.certificates?.length ?? 0})
              </h3>
              {(profile.certificates?.length ?? 0) === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No certificates uploaded yet.
                </p>
              ) : (
                profile.certificates.map((c) => (
                  <a
                    key={c.fileUrl}
                    href={resolveEmployeeFileUrl(c.fileUrl)}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center justify-between p-2 border rounded-md hover:bg-muted/40 transition"
                  >
                    <span className="flex items-center gap-2 truncate">
                      <FileText className="h-3.5 w-3.5 text-primary shrink-0" />
                      <span className="truncate">{c.name}</span>
                    </span>
                    <Download className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                  </a>
                ))
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="work" className="space-y-4">
          <Card>
            <CardContent className="p-4">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground mb-3">
                Assigned Clients
              </p>
              <div className="space-y-2">
                {assignedClients.length === 0 ? (
                  <p className="text-sm text-muted-foreground py-2">
                    No clients assigned to you yet.
                  </p>
                ) : (
                  assignedClients.map((c: ApiClient) => (
                    <div
                      key={c._id}
                      className="flex items-center justify-between p-3 border rounded-lg hover:bg-muted/30 transition-colors"
                    >
                      <div>
                        <p className="text-sm font-medium">
                          {c.businessName ||
                            `${c.firstName ?? ""} ${c.lastName ?? ""}`.trim()}
                        </p>
                        {c.riskLevel && (
                          <p className="text-xs text-muted-foreground capitalize">
                            Risk: {c.riskLevel}
                          </p>
                        )}
                      </div>
                      <Badge variant="outline" className="capitalize">
                        {c.status.replace(/_/g, " ")}
                      </Badge>
                    </div>
                  ))
                )}
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground mb-3">
                Active Projects
              </p>
              <div className="space-y-3">
                {myMandates.length === 0 ? (
                  <p className="text-sm text-muted-foreground py-2">
                    No projects assigned to you yet.
                  </p>
                ) : (
                  myMandates.map((m: Mandate) => (
                    <div key={m._id} className="space-y-2">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-sm font-medium">{m.name}</p>
                          <p className="text-xs text-muted-foreground capitalize">
                            {m.clientName} · {m.stage?.replace(/_/g, " ")}
                          </p>
                        </div>
                        <span className="text-xs font-medium">
                          {m.progress ?? 0}%
                        </span>
                      </div>
                      <Progress value={m.progress ?? 0} className="h-2" />
                    </div>
                  ))
                )}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="time" className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <MiniStat
              label="Annual Left"
              value={`${annualBalance?.daysLeft ?? 0}d`}
              icon={CalendarDays}
            />
            <MiniStat
              label="Annual Used"
              value={`${annualBalance?.daysUsed ?? 0}d`}
              icon={CalendarDays}
            />
            <MiniStat
              label="Sick Left"
              value={`${sickBalance?.daysLeft ?? 0}d`}
              icon={CalendarDays}
            />
            <MiniStat
              label="Sick Used"
              value={`${sickBalance?.daysUsed ?? 0}d`}
              icon={CalendarDays}
            />
          </div>
          <Card>
            <CardContent className="p-4">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground mb-3">
                Recent Attendance (Last 5)
              </p>
              {attHistory.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-6">
                  No attendance records yet.
                </p>
              ) : (
                <div className="space-y-2">
                  {attHistory.map((a) => (
                    <div
                      key={a._id}
                      className="flex items-center justify-between p-3 border rounded-lg"
                    >
                      <div className="flex items-center gap-3">
                        <Badge
                          variant="outline"
                          className={
                            (ATTENDANCE_STYLE[a.status] ?? "") + " capitalize"
                          }
                        >
                          {a.status.replace("_", " ")}
                        </Badge>
                        <div>
                          <p className="text-sm font-medium">
                            {fmtShort(a.date)}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {fmtTime(a.clockIn)} –{" "}
                            {a.clockOut ? fmtTime(a.clockOut) : "—"}
                          </p>
                        </div>
                      </div>
                      <p className="text-sm font-medium">
                        {a.hoursWorked?.toFixed(1) ?? "—"}h
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground mb-3">
                Upcoming Leave
              </p>
              {upcomingLeave.length === 0 ? (
                <div className="p-4 border rounded-lg text-center">
                  <p className="text-sm text-muted-foreground">
                    No approved upcoming leave.
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {upcomingLeave.map((r) => (
                    <div
                      key={r._id}
                      className="flex items-center justify-between p-3 border rounded-lg"
                    >
                      <div>
                        <p className="text-sm font-medium capitalize">
                          {r.type}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {fmtShort(r.startDate)} → {fmt(r.endDate)} · {r.days}d
                        </p>
                      </div>
                      <Badge
                        variant="outline"
                        className={LEAVE_STATUS_STYLE.approved}
                      >
                        Approved
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="performance" className="space-y-4">
          {performanceLoading ? (
            <div className="flex items-center justify-center py-10 gap-2 text-muted-foreground">
              <Loader2 className="h-5 w-5 animate-spin" />
              <span className="text-sm">Loading performance history…</span>
            </div>
          ) : !performanceData || performanceData.reviews.length === 0 ? (
            <Card>
              <CardContent className="p-8 text-center text-sm text-muted-foreground">
                No completed performance reviews yet.
              </CardContent>
            </Card>
          ) : (
            <>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <MiniStat
                  label="Latest Score"
                  value={
                    performanceData.latestReview?.score != null
                      ? `${performanceData.latestReview.score.toFixed(1)}%`
                      : "—"
                  }
                  icon={TrendingUp}
                />
                <MiniStat
                  label="Latest Rating"
                  value={performanceData.latestReview?.rating ?? "—"}
                  icon={Star}
                />
                <MiniStat
                  label="Cycles Completed"
                  value={`${performanceData.reviews.length}`}
                  icon={CheckCircle2}
                />
                <MiniStat
                  label="Avg Score"
                  value={(() => {
                    const scored = performanceData.reviews.filter(
                      (r) => r.score != null,
                    );
                    if (scored.length === 0) return "—";
                    const avg =
                      scored.reduce((a, r) => a + r.score!, 0) / scored.length;
                    return `${avg.toFixed(1)}%`;
                  })()}
                  icon={Target}
                />
              </div>
              <Card>
                <CardContent className="p-4">
                  <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground mb-3">
                    Review Cycles
                  </p>
                  <div className="space-y-3">
                    {performanceData.reviews.map((r) => (
                      <div
                        key={r._id}
                        className="rounded-lg border p-3 space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2 flex-wrap">
                          <div>
                            <p className="text-sm font-semibold">{r.cycle}</p>
                            <p className="text-xs text-muted-foreground">
                              {r.managerName
                                ? `Reviewed by ${r.managerName}`
                                : "Review completed"}
                              {r.completedAt
                                ? ` · ${new Date(r.completedAt).toLocaleDateString()}`
                                : ""}
                            </p>
                          </div>
                          <Badge
                            variant="outline"
                            className="bg-success/10 text-success border-success/20"
                          >
                            Completed
                          </Badge>
                        </div>
                        <div className="grid grid-cols-2 gap-3 pt-1">
                          <div>
                            <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
                              KPI Score
                            </p>
                            <p className="text-sm font-semibold tabular-nums">
                              {r.score != null
                                ? `${r.score.toFixed(1)}/100`
                                : "—"}
                            </p>
                          </div>
                          <div>
                            <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
                              Rating Band
                            </p>
                            <p className="text-sm font-medium">{r.rating}</p>
                          </div>
                        </div>
                        {r.score != null && (
                          <Progress value={r.score} className="h-1.5" />
                        )}
                        {r.managerConclusions && (
                          <p className="text-xs text-muted-foreground line-clamp-2 pt-1">
                            {r.managerConclusions}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </>
          )}
        </TabsContent>

        <TabsContent value="payroll" className="space-y-4">
          {payrollLoading ? (
            <div className="flex items-center justify-center py-10 gap-2 text-muted-foreground">
              <Loader2 className="h-5 w-5 animate-spin" />
              <span className="text-sm">Loading payroll data…</span>
            </div>
          ) : !payrollData ? (
            <Card>
              <CardContent className="p-8 text-center text-sm text-muted-foreground">
                No payroll data available yet.
              </CardContent>
            </Card>
          ) : (
            <>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <MiniStat
                  label="YTD Gross"
                  value={`$${payrollData.ytdGross.toLocaleString()}`}
                  icon={TrendingUp}
                />
                <MiniStat
                  label="YTD Net"
                  value={`$${payrollData.ytdNet.toLocaleString()}`}
                  icon={CheckCircle2}
                />
                <MiniStat
                  label="YTD Deductions"
                  value={`$${payrollData.ytdDeductions.toLocaleString()}`}
                  icon={Target}
                />
                <MiniStat
                  label="Payslips This Year"
                  value={`${payrollData.months.length}`}
                  icon={Star}
                />
              </div>
              <Card>
                <CardContent className="p-4">
                  <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground mb-3">
                    Payslip History
                  </p>
                  {payrollData.months.length === 0 ? (
                    <p className="text-sm text-muted-foreground text-center py-4">
                      No payslips for this year yet.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {payrollData.months.map((m) => (
                        <div
                          key={m._id}
                          className="rounded-lg border p-3 flex items-center justify-between gap-3 flex-wrap"
                        >
                          <div className="space-y-1">
                            <p className="text-sm font-semibold">
                              {new Date(m.period).toLocaleDateString("en-US", {
                                month: "long",
                                year: "numeric",
                              })}
                            </p>
                            <div className="flex items-center gap-3 text-xs text-muted-foreground">
                              <span>Gross: ${m.grossPay.toLocaleString()}</span>
                              <span>·</span>
                              <span>Net: ${m.netPay.toLocaleString()}</span>
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <Badge
                              variant="outline"
                              className={
                                m.status === "paid"
                                  ? "bg-success/10 text-success border-success/20"
                                  : "bg-warning/10 text-warning border-warning/20"
                              }
                            >
                              {m.status}
                            </Badge>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => downloadMyPayslipPdf(m._id)}
                            >
                              <Download className="h-3.5 w-3.5 mr-1.5" />
                              Download
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </>
          )}
        </TabsContent>

        <TabsContent value="documents" className="space-y-4">
          <EmployeeDocumentsPanel
            uploadedBy="employee"
            uploadedByName={`${profile.firstName} ${profile.lastName}`}
          />
        </TabsContent>
      </Tabs>

      <Sheet
        open={!!activePayslip}
        onOpenChange={(v) => !v && setActivePayslip(null)}
      >
        <SheetContent className="w-full sm:max-w-lg overflow-y-auto">
          {activePayslip && (
            <>
              <SheetHeader>
                <SheetTitle>{activePayslip.period}</SheetTitle>
                <SheetDescription>
                  Paid {fmt(activePayslip.date)}
                </SheetDescription>
              </SheetHeader>
              <div className="mt-6 space-y-5">
                <DummyNotice />
                <div className="bg-gradient-to-br from-primary to-secondary text-white p-5 rounded-xl">
                  <p className="text-xs opacity-80 uppercase tracking-wide">
                    Net Pay
                  </p>
                  <p className="text-3xl font-bold mt-1">
                    {currency(activePayslip.net)}
                  </p>
                  <div className="flex justify-between text-xs opacity-90 mt-3 pt-3 border-t border-white/20">
                    <span>Gross: {currency(activePayslip.gross)}</span>
                    <span>
                      Deductions:{" "}
                      {currency(activePayslip.gross - activePayslip.net)}
                    </span>
                  </div>
                </div>
                <div>
                  <p className="text-xs font-medium text-success uppercase tracking-wide mb-2 flex items-center gap-1">
                    <TrendingUp className="h-3 w-3" /> Earnings
                  </p>
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-sm py-1.5 border-b last:border-b-0">
                      <span>Base salary</span>
                      <span className="font-mono">
                        {currency(activePayslip.gross)}
                      </span>
                    </div>
                    <div className="flex justify-between text-sm font-semibold pt-2">
                      <span>Total Gross</span>
                      <span className="font-mono">
                        {currency(activePayslip.gross)}
                      </span>
                    </div>
                  </div>
                </div>
                <div>
                  <p className="text-xs font-medium text-destructive uppercase tracking-wide mb-2">
                    Deductions
                  </p>
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-sm py-1.5 border-b last:border-b-0">
                      <span>Total Deductions</span>
                      <span className="font-mono">
                        -{currency(activePayslip.gross - activePayslip.net)}
                      </span>
                    </div>
                  </div>
                </div>
                <Button
                  className="w-full bg-gradient-to-r from-primary to-secondary"
                  onClick={() => download(`Payslip ${activePayslip.period}`)}
                >
                  <Download className="h-4 w-4 mr-2" /> Download PDF
                </Button>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}

function Row({
  icon: Icon,
  label,
  value,
}: {
  icon: any;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-center gap-3 py-1.5">
      <Icon className="h-4 w-4 text-muted-foreground shrink-0" />
      <span className="text-muted-foreground w-28 shrink-0">{label}</span>
      <span className="font-medium truncate">{value}</span>
    </div>
  );
}

function MiniStat({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: string | number;
  icon: any;
}) {
  return (
    <Card>
      <CardContent className="p-4 flex items-center justify-between">
        <div>
          <p className="text-xs text-muted-foreground uppercase tracking-wide">
            {label}
          </p>
          <p className="text-xl font-bold mt-1">{value}</p>
        </div>
        <div className="h-9 w-9 rounded-lg bg-gradient-to-br from-primary to-secondary flex items-center justify-center">
          <Icon className="h-4 w-4 text-white" />
        </div>
      </CardContent>
    </Card>
  );
}

function DummyNotice() {
  return (
    <div className="text-xs text-muted-foreground bg-muted/40 border rounded-lg px-3 py-2">
      This section uses placeholder data — the underlying module isn't built
      yet.
    </div>
  );
}
