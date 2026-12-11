// Generates the downloadable PDF report for a single employee, branded
// with the TENANT's own company name (never the platform's) in the
// header — matches the convention used for contracts/certificates
// elsewhere in HR (see contract-pdf.service.ts / certificate.ts).
//
// The report is meant to carry EVERYTHING the employee details sheet shows,
// tab for tab and in the same order, so a tenant who downloads it has the
// whole file:
//   Overview · Work · Time & leave · Performance · Payroll ·
//   Disputes & HR records · Documents · Onboarding · Activity
// A field with no value prints "—", an empty list prints "None", and a
// section whose data could not be loaded says so rather than pretending to be
// empty. Documents are listed by name only (the files themselves are not
// embedded).

import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { defaultCurrency } from "@/lib/currency";
import {
  REPORT_COLORS,
  REPORT_MARGIN,
  REPORT_TOP,
  drawReportFooters,
  drawReportHeader,
} from "@/lib/reportPdf";
import { EDUCATION_LEVELS, OCCUPATIONAL_CATEGORIES } from "./hr-api";
import type {
  Employee,
  HrTeam,
  HrLocation,
  EmployeeDetailResponse,
  EmployeeOnboardingTabResponse,
  EmployeePayrollSnapshot,
  EmployeeRecord,
} from "./hr-api";
import type { fetchEmployeeReviewHistory } from "./hr-performance-api";
import type { DisputeCase } from "./hr-dispute-api";
import type { EmployeeDocumentFile } from "./hr-employee-documents-api";

type ReviewHistory = Awaited<ReturnType<typeof fetchEmployeeReviewHistory>>;

/** Sections that can fail to load independently of each other. */
export type ReportSection =
  | "detail"
  | "onboarding"
  | "payroll"
  | "directReports"
  | "performance"
  | "disputes"
  | "records"
  | "documents"
  | "clients"
  | "projects"
  | "tasks";

export interface EmployeeReportData {
  employee: Employee;
  /** leave, attendance — GET /hr/employees/:id/detail */
  detail?: EmployeeDetailResponse;
  onboarding?: EmployeeOnboardingTabResponse;
  payroll?: EmployeePayrollSnapshot;
  /** Name of the person this employee reports to, as the sheet shows it. */
  reportsTo: string;
  directReports: { firstName: string; lastName: string; jobTitle?: string }[];
  reviewHistory: ReviewHistory;
  disputes: DisputeCase[];
  records: EmployeeRecord[];
  documents: EmployeeDocumentFile[];
  /** Work tab */
  clients: { name: string; status: string }[];
  projects: { name: string; done: number; total: number }[];
  tasks: { title: string; project: string; status: string }[];
  /** Activity tab: the feed exactly as the sheet builds it (newest first). */
  activity: { date: string; title: string; meta: string }[];
  /** Sections whose data could not be loaded (shown as such, not as empty). */
  unavailable?: Partial<Record<ReportSection, boolean>>;
}

const ONBOARDING_STEP_LABELS = [
  "Not started",
  "Personal & Emergency",
  "Medical Information",
  "Certificates & References",
  "Fully onboarded",
];

const RECORD_TYPE_LABELS: Record<string, string> = {
  note: "Note",
  first_warning: "First Warning",
  second_warning: "Second Warning",
  final_warning: "Final Warning",
  suspension: "Suspension",
  termination: "Termination",
};

const DASH = "—";

const teamName = (e: Employee) =>
  typeof e.teamId === "object" && e.teamId !== null
    ? ((e.teamId as HrTeam).name ?? DASH)
    : DASH;

const locName = (e: Employee) =>
  typeof e.locationId === "object" && e.locationId !== null
    ? ((e.locationId as HrLocation).name ?? DASH)
    : DASH;

const valid = (d?: string | null) =>
  !!d && !Number.isNaN(new Date(d).getTime());

const fmtDate = (d?: string | null) =>
  valid(d)
    ? new Date(d as string).toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : DASH;

const fmtShortDate = (d?: string | null) =>
  valid(d)
    ? new Date(d as string).toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
      })
    : DASH;

const fmtTime = (d?: string | null) =>
  valid(d)
    ? new Date(d as string).toLocaleTimeString("en-GB", {
        hour: "2-digit",
        minute: "2-digit",
      })
    : DASH;

const fmtDateTime = (d?: string | null) =>
  valid(d)
    ? new Date(d as string).toLocaleString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : DASH;

const fmtMoney = (
  amount: number | null | undefined,
  currencyCode?: string | null,
) => {
  if (amount == null) return DASH;
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: currencyCode || defaultCurrency(),
      maximumFractionDigits: 0,
    }).format(amount);
  } catch {
    return `${currencyCode ?? ""} ${amount.toLocaleString()}`.trim();
  }
};

const fmtAddress = (a: Employee["address"]) => {
  if (!a) return DASH;
  const parts = [a.street, a.city, a.state, a.country].filter(Boolean);
  return parts.length ? parts.join(", ") : DASH;
};

const words = (s?: string | null) => (s ? s.replace(/_/g, " ") : "");
const cap = (s?: string | null) => {
  const w = words(s);
  return w ? w.charAt(0).toUpperCase() + w.slice(1) : DASH;
};
const hierarchyLabel = (e: Employee) => {
  const base =
    e.hierarchyRole === "head_of_department"
      ? "Head of Department"
      : e.hierarchyRole === "manager"
        ? "Manager"
        : e.hierarchyRole === "owner"
          ? "Owner"
          : "Regular";
  return e.actsAsHod && e.hierarchyRole === "manager"
    ? `${base} (also acts as Head of Department)`
    : base;
};

const orDash = (v?: string | number | null) =>
  v === null || v === undefined || v === "" ? DASH : String(v);

export function downloadEmployeeReport(
  data: EmployeeReportData,
  tenantName: string,
) {
  const e = data.employee;
  const unavailable = data.unavailable ?? {};
  const fullName = `${e.firstName} ${e.lastName}`.trim();
  const generatedAt = new Date().toLocaleString("en-GB");

  const balances = data.detail?.leave.balances ?? [];
  const leaveHistory = data.detail?.leave.history ?? [];
  const attRecent = data.detail?.attendance.recent ?? [];
  const attStats = data.detail?.attendance.stats;
  const upcoming = leaveHistory.filter(
    (r) => r.status === "approved" && new Date(r.startDate) > new Date(),
  );
  const annualLeft = balances.find((b) => b.type === "annual")?.daysLeft ?? 0;
  const sickLeft = balances.find((b) => b.type === "sick")?.daysLeft ?? 0;
  const openDisputes = data.disputes.filter((d) => d.status !== "closed");
  const latestReview = data.reviewHistory[0];
  const onboardingStep = e.onboardingStep ?? 0;
  const onboardingCompleted = e.onboardingCompleted ?? false;
  const signature = data.onboarding?.record ?? null;

  const doc = new jsPDF({ orientation: "portrait", unit: "pt", format: "a4" });
  const pageHeight = doc.internal.pageSize.getHeight();

  // The shared report look: the tenant's company name on a navy band at
  // the top of every page, "Generated by Lexora" at the foot.
  const header = () =>
    drawReportHeader(doc, {
      company: tenantName,
      title: `${fullName} — Employee Report`,
      subtitle: "Confidential, for internal HR use only",
      generatedAt,
    });
  header();

  let cursor = REPORT_TOP;
  doc.setTextColor(15, 23, 42);

  const ensureRoom = (needed = 110) => {
    if (cursor > pageHeight - needed) {
      doc.addPage();
      header();
      cursor = REPORT_TOP;
    }
  };

  // A big banner for each of the sheet's tabs.
  const tab = (title: string) => {
    ensureRoom(150);
    doc.setFillColor(...REPORT_COLORS.summaryHead);
    doc.roundedRect(
      REPORT_MARGIN,
      cursor - 12,
      doc.internal.pageSize.getWidth() - REPORT_MARGIN * 2,
      22,
      3,
      3,
      "F",
    );
    doc
      .setFontSize(12)
      .setFont("helvetica", "bold")
      .setTextColor(255, 255, 255);
    doc.text(title.toUpperCase(), REPORT_MARGIN + 10, cursor + 3);
    doc.setTextColor(15, 23, 42);
    cursor += 28;
  };

  const heading = (text: string) => {
    ensureRoom();
    doc.setFontSize(10.5).setFont("helvetica", "bold").setTextColor(15, 23, 42);
    doc.text(text, REPORT_MARGIN, cursor);
  };

  const note = (text: string) => {
    ensureRoom(70);
    doc.setFontSize(9).setFont("helvetica", "italic");
    doc.setTextColor(...REPORT_COLORS.muted);
    doc.text(text, REPORT_MARGIN, cursor);
    doc.setTextColor(15, 23, 42).setFont("helvetica", "normal");
    cursor += 18;
  };

  const run = (opts: Parameters<typeof autoTable>[1]) => {
    autoTable(doc, {
      startY: cursor + 8,
      theme: "grid",
      styles: { fontSize: 9, cellPadding: 5, overflow: "linebreak" },
      headStyles: { fillColor: REPORT_COLORS.sectionHead, textColor: 255 },
      margin: {
        top: REPORT_TOP,
        left: REPORT_MARGIN,
        right: REPORT_MARGIN,
        bottom: 50,
      },
      didDrawPage: header,
      ...opts,
    });
    cursor = (doc as any).lastAutoTable.finalY + 20;
  };

  /** Two-column "field / value" block. */
  const kv = (title: string, rows: [string, string][]) => {
    heading(title);
    run({
      head: [["Field", "Value"]],
      body: rows.map(([k, v]) => [k, v]),
      columnStyles: { 0: { cellWidth: 170, fontStyle: "bold" } },
    });
  };

  /** A list as a table; prints "None" when there is nothing to list. */
  const list = (
    title: string,
    columns: string[],
    rows: string[][],
    emptyText: string,
    section?: ReportSection,
  ) => {
    heading(title);
    if (section && unavailable[section]) {
      run({
        head: [[columns[0]]],
        body: [["Could not be loaded when this report was generated."]],
      });
      return;
    }
    run({
      head: [columns],
      body: rows.length
        ? rows
        : [
            [
              {
                content: emptyText,
                colSpan: columns.length,
                styles: { textColor: [120, 120, 120] },
              } as any,
            ],
          ],
    });
  };

  // ── Summary (the sheet's header) ─────────────────────────────
  kv("Summary", [
    ["Full name", fullName],
    ["Job title", orDash(e.jobTitle)],
    ["Team / Department", teamName(e)],
    ["Employee number", orDash(e.employeeNumber ?? e._id)],
    ["Status", cap(e.employmentStatus ?? "active")],
    ["Reports to", data.reportsTo],
    [
      "Latest performance score",
      latestReview?.scores?.kpiSection?.totalWeightedScore != null
        ? `${latestReview.scores.kpiSection.totalWeightedScore}%`
        : DASH,
    ],
    ["Punctuality", `${attStats?.punctuality ?? 100}%`],
    [
      "Direct reports",
      unavailable.directReports
        ? "Could not be loaded"
        : data.directReports.length
          ? `${data.directReports.length} — ${data.directReports
              .map((r) => `${r.firstName} ${r.lastName}`.trim())
              .join(", ")}`
          : "0",
    ],
  ]);

  // ═════════════════════════════ OVERVIEW ═════════════════════════════
  tab("Overview");

  kv("Contact & employment", [
    ["Email", orDash(e.email)],
    ["Phone", orDash(e.phone)],
    ["Location", locName(e)],
    ["Reports to", data.reportsTo],
    ["Joined", fmtDate(e.startDate ?? e.createdAt)],
    ["Worker category", cap(e.workerCategory)],
    ["Employment type", cap(e.employmentType)],
    ["Hierarchy role", hierarchyLabel(e)],
    ["Probation ends", fmtDate(e.probationEndDate)],
    ["Contract end date", fmtDate(e.endDate)],
    [
      "Salary",
      e.salary != null
        ? `${fmtMoney(e.salary, e.salaryCurrency)}${
            e.salaryFrequency ? ` (${e.salaryFrequency})` : ""
          }`
        : DASH,
    ],
    [
      "Allowances",
      (e.allowances ?? []).length
        ? (e.allowances ?? [])
            .map(
              (a) =>
                `${a.label}: ${fmtMoney(a.amount, a.currency ?? e.salaryCurrency)}`,
            )
            .join("\n")
        : DASH,
    ],
    ["Tax ID", orDash(e.taxId)],
  ]);

  kv("Banking details", [
    ["Bank name", orDash(e.bankName)],
    ["Account number", orDash(e.bankAccountNumber)],
  ]);

  if (e.employmentStatus === "suspended") {
    kv("Currently suspended", [
      ["Reason", orDash(e.suspensionReason)],
      [
        "Reactivates automatically on",
        e.suspensionEndDate ? fmtDate(e.suspensionEndDate) : DASH,
      ],
    ]);
  }

  kv("Personal details (self-reported)", [
    ["Gender", cap(e.gender)],
    ["Date of birth", fmtDate(e.dateOfBirth)],
    ["Nationality", orDash(e.nationality)],
    ["National ID", orDash(e.nationalId)],
    [
      "Education level",
      EDUCATION_LEVELS.find((x) => x.value === e.educationLevel)?.label ?? DASH,
    ],
    [
      "Occupational category",
      OCCUPATIONAL_CATEGORIES.find((x) => x.value === e.occupationalCategory)
        ?.label ?? DASH,
    ],
    [
      "Disability",
      e.hasDisability
        ? e.disabilityNote
          ? `Yes — ${e.disabilityNote}`
          : "Yes"
        : "No",
    ],
    ["Address", fmtAddress(e.address)],
    ["Emergency contact", orDash(e.emergencyContactName)],
    ["Emergency phone", orDash(e.emergencyContactPhone)],
    [
      "Next of kin",
      e.nextOfKin?.name
        ? `${e.nextOfKin.name}${
            e.nextOfKin.relationship ? ` (${e.nextOfKin.relationship})` : ""
          }`
        : DASH,
    ],
    ["Next of kin phone", orDash(e.nextOfKin?.phone)],
    ["Blood group", orDash(e.medicalInfo?.bloodGroup)],
    ["Allergies", orDash(e.medicalInfo?.allergies)],
    ["Conditions", orDash(e.medicalInfo?.conditions)],
    ["Medications", orDash(e.medicalInfo?.medications)],
    [
      "Doctor",
      [e.medicalInfo?.doctorName, e.medicalInfo?.doctorPhone]
        .filter(Boolean)
        .join(" · ") || DASH,
    ],
  ]);

  kv("At a glance", [
    [
      "Open disputes",
      unavailable.disputes
        ? "Could not be loaded"
        : String(openDisputes.length),
    ],
    ["Hours this month", `${attStats?.monthHours ?? 0}h`],
    ["Annual leave left", `${annualLeft}d`],
  ]);

  // ═══════════════════════════════ WORK ═══════════════════════════════
  tab("Work");

  list(
    "Assigned clients",
    ["Client", "Status"],
    data.clients.map((c) => [c.name || DASH, cap(c.status)]),
    `No clients currently assigned to ${e.firstName}.`,
    "clients",
  );
  list(
    "Projects",
    ["Project", "Progress"],
    data.projects.map((p) => [p.name, `${p.done}/${p.total} tasks done`]),
    "Not currently assigned to any projects.",
    "projects",
  );
  list(
    "Tasks",
    ["Task", "Project", "Status"],
    data.tasks.map((t) => [t.title, t.project || DASH, t.status]),
    `No tasks currently assigned to ${e.firstName}.`,
    "tasks",
  );

  // ═════════════════════════ TIME & LEAVE ═════════════════════════════
  tab("Time & leave");

  list(
    "Recent shifts",
    ["Date", "Clock in", "Clock out", "Hours", "Status"],
    attRecent.map((r) => [
      fmtShortDate(r.date),
      fmtTime(r.clockIn),
      r.clockOut ? fmtTime(r.clockOut) : DASH,
      r.hoursWorked != null ? `${r.hoursWorked.toFixed(1)}h` : DASH,
      cap(r.status),
    ]),
    "No attendance recorded yet.",
    "detail",
  );

  kv("Leave balances", [
    ["Annual left", `${annualLeft}d`],
    ["Sick left", `${sickLeft}d`],
    ...balances
      .filter(
        (b) => b.daysAllowed > 0 && b.type !== "annual" && b.type !== "sick",
      )
      .map(
        (b) =>
          [
            `${b.label} left`,
            `${b.daysLeft} / ${b.daysAllowed} days${b.carryOver ? " (carries over)" : ""}`,
          ] as [string, string],
      ),
    ["Hours this month", `${attStats?.monthHours ?? 0}h`],
    ["Days present this month", String(attStats?.daysPresent ?? 0)],
  ]);

  list(
    "Upcoming approved leave",
    ["Type", "Dates", "Days"],
    upcoming.map((r) => [
      cap(r.type),
      `${fmtShortDate(r.startDate)} to ${fmtDate(r.endDate)}`,
      `${r.days}d`,
    ]),
    "No approved leave coming up.",
    "detail",
  );

  list(
    "Leave history",
    ["Type", "Dates", "Days", "Status"],
    leaveHistory.map((r) => [
      cap(r.type),
      `${fmtShortDate(r.startDate)} to ${fmtDate(r.endDate)}`,
      `${r.days}d`,
      cap(r.status),
    ]),
    "No leave requests yet.",
    "detail",
  );

  // ═══════════════════════════ PERFORMANCE ════════════════════════════
  tab("Performance");

  if (unavailable.performance) {
    note(
      "Performance reviews could not be loaded when this report was generated.",
    );
  } else if (data.reviewHistory.length === 0) {
    note("No completed performance reviews yet.");
  } else {
    kv("Latest review rating", [
      [
        "Score",
        `${latestReview.scores.kpiSection.totalWeightedScore ?? DASH}/100`,
      ],
      ["Rating band", orDash(latestReview.scores.kpiSection.ratingBand)],
    ]);
    list(
      "Completed reviews",
      ["Role at review", "Signed off", "Score", "Manager's conclusions"],
      data.reviewHistory.map((r) => [
        orDash(r.jobTitle),
        r.managerSignedAt ? fmtDate(r.managerSignedAt) : DASH,
        `${r.scores.kpiSection.totalWeightedScore ?? DASH}/100 · ${orDash(
          r.scores.kpiSection.ratingBand,
        )}`,
        orDash(r.managerConclusions),
      ]),
      "No completed performance reviews yet.",
    );
  }

  // ═════════════════════════════ PAYROLL ══════════════════════════════
  tab("Payroll");

  const p = data.payroll;
  const payCcy = p?.latestPayslip?.payCurrency ?? e.salaryCurrency;
  if (unavailable.payroll) {
    note("Payroll data could not be loaded when this report was generated.");
  } else {
    kv("Pay summary", [
      ["Base salary", fmtMoney(e.salary, e.salaryCurrency)],
      ["YTD gross", p ? fmtMoney(p.ytdGross, payCcy) : DASH],
      ["YTD net", p ? fmtMoney(p.ytdNet, payCcy) : DASH],
      ["Last pay period", p?.latestPayslip?.periodLabel ?? DASH],
    ]);
    list(
      "Active loans",
      ["Loan", "Outstanding balance"],
      (p?.loans ?? [])
        .filter((l) => l.status === "active")
        .map((l) => [l.label, fmtMoney(l.outstandingBalance, l.currency)]),
      "No active loans.",
    );
    list(
      "Pending loan requests",
      ["Loan", "Amount requested"],
      (p?.loans ?? [])
        .filter((l) => l.status === "pending")
        .map((l) => [l.label, fmtMoney(l.principalAmount, l.currency)]),
      "No pending loan requests.",
    );
    list(
      "Most recent payslip",
      ["Period", "Net pay", "Period ends"],
      p?.latestPayslip
        ? [
            [
              p.latestPayslip.periodLabel,
              fmtMoney(p.latestPayslip.netSalary, p.latestPayslip.payCurrency),
              fmtDate(p.latestPayslip.periodEnd),
            ],
          ]
        : [],
      "No payslips yet.",
    );
  }

  // ═════════════════════ DISPUTES & HR RECORDS ════════════════════════
  tab("Disputes & HR records");

  list(
    "HR records",
    ["Date", "Type", "Description"],
    data.records.map((r) => [
      fmtDate(r.recordedAt),
      RECORD_TYPE_LABELS[r.type] ?? cap(r.type),
      r.terminationTriggerError
        ? `${r.description}\nTermination could not be auto-completed: ${r.terminationTriggerError} — finish it manually.`
        : r.description,
    ]),
    "No records on file.",
    "records",
  );

  list(
    "Dispute cases",
    ["Case", "Type · involvement", "Filed", "Status", "Description"],
    data.disputes.map((d) => {
      const involvement = !d.complainantId
        ? "Opened by HR"
        : d.complainantId === e._id
          ? "Filed by this employee"
          : "Filed against this employee";
      const docs = (d.supportingDocs ?? []).map((x) => x.name).join(", ");
      return [
        d.caseNumber,
        `${cap(d.type)} · ${involvement}`,
        fmtDate(d.filedAt),
        cap(d.status),
        docs
          ? `${d.description}\nSupporting documents: ${docs}`
          : d.description,
      ];
    }),
    "No disputes on record.",
    "disputes",
  );

  // ════════════════════════════ DOCUMENTS ═════════════════════════════
  tab("Documents");

  list(
    "Documents on the employee's profile",
    ["Document", "Added by", "Date added"],
    data.documents.map((d) => [
      d.label || d.fileName,
      d.source === "onboarding"
        ? "Certificate submitted during onboarding"
        : d.uploadedBy === "tenant"
          ? "Added by your team"
          : "Uploaded by employee",
      fmtDate(d.createdAt),
    ]),
    "No documents uploaded yet.",
    "documents",
  );

  // ═══════════════════════════ ONBOARDING ═════════════════════════════
  tab("Onboarding");

  if (unavailable.onboarding) {
    note("Onboarding data could not be loaded when this report was generated.");
  }

  kv("Onboarding progress", [
    ["Stage", ONBOARDING_STEP_LABELS[onboardingStep] ?? DASH],
    ["Fully onboarded", onboardingCompleted ? "Yes" : "No"],
    [
      "Personal & emergency",
      onboardingStep >= 1 ? "Completed" : "Not completed yet",
    ],
    [
      "Medical information",
      onboardingStep >= 2 ? "Completed" : "Not completed yet",
    ],
    [
      "Certificates & references",
      onboardingStep >= 3 ? "Completed" : "Not completed yet",
    ],
    [
      "Policies & signature",
      signature
        ? "Signed"
        : onboardingCompleted
          ? "Completed"
          : "Not completed yet",
    ],
  ]);

  kv("Personal & emergency", [
    ["Date of birth", fmtDate(e.dateOfBirth)],
    ["Nationality", orDash(e.nationality)],
    ["Address", fmtAddress(e.address)],
    ["Next of kin — name", orDash(e.nextOfKin?.name)],
    ["Next of kin — relationship", orDash(e.nextOfKin?.relationship)],
    ["Next of kin — phone", orDash(e.nextOfKin?.phone)],
    ["Emergency contact — name", orDash(e.emergencyContactName)],
    ["Emergency contact — phone", orDash(e.emergencyContactPhone)],
  ]);

  kv("Medical information", [
    ["Blood group", orDash(e.medicalInfo?.bloodGroup)],
    ["Allergies", orDash(e.medicalInfo?.allergies)],
    ["Conditions", orDash(e.medicalInfo?.conditions)],
    ["Medications", orDash(e.medicalInfo?.medications)],
    ["Doctor", orDash(e.medicalInfo?.doctorName)],
    ["Doctor phone", orDash(e.medicalInfo?.doctorPhone)],
  ]);

  list(
    `Certificates (${e.certificates?.length ?? 0})`,
    ["Certificate"],
    (e.certificates ?? []).map((c) => [c.name]),
    "None uploaded.",
  );

  list(
    `References (${e.references?.length ?? 0})`,
    ["Name", "Relationship", "Email", "Phone"],
    (e.references ?? []).map((r) => [
      orDash(r.name),
      orDash(r.relationship),
      orDash(r.email),
      orDash(r.phone),
    ]),
    "None added.",
  );

  kv("Policies & signature", [
    ["Signature", signature ? orDash(signature.signatureName) : DASH],
    ["Signed", signature ? fmtDateTime(signature.signedAt) : DASH],
    ["IP address", signature ? orDash(signature.ipAddress) : DASH],
  ]);
  list(
    `Documents acknowledged (${signature?.acknowledgements.length ?? 0})`,
    ["Document", "Response"],
    (signature?.acknowledgements ?? []).map((a) => [a.documentTitle, "Agreed"]),
    "Nothing acknowledged yet.",
  );

  // ════════════════════════════ ACTIVITY ══════════════════════════════
  tab("Activity");

  list(
    "Recent activity",
    ["Date", "Activity", "Detail"],
    data.activity.map((a) => [fmtShortDate(a.date), a.title, a.meta]),
    "No activity recorded yet.",
  );

  drawReportFooters(doc);

  doc.save(`employee-report-${e.firstName}-${e.lastName}.pdf`);
}
