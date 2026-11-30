import { Link } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import {
  AlertTriangle,
  ArrowUpRight,
  CalendarClock,
  ShieldCheck,
  Briefcase,
  Clock,
  Sparkles,
  Package,
  Loader2,
  Activity,
  Trophy,
  TrendingUp,
  Zap,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useModule, type SubscriptionInfo } from "@/contexts/ModuleContext";
import { MotivationalQuote } from "@/components/dashboard/MotivationalQuote";
import { quickLinksFor } from "@/components/dashboard/moduleQuickLinks";
import {
  fullMoney,
  useCrossModuleMetrics,
} from "@/components/dashboard/useCrossModuleMetrics";
import { ModulePulse } from "@/components/dashboard/ModulePulse";
import { AttentionFeed } from "@/components/dashboard/AttentionFeed";
import { TONE_TEXT, fmtScore, scoreTone } from "@/lib/grc/health-score-api";

// ─── Subscription expiry banner ───────────────────────────────
// Shown while the subscription is inside the reminder window — the same
// 7 / 3 / 1-day stages as the expiry emails (the server decides the stage).
const EXPIRY_STYLE: Record<string, string> = {
  notice: "border-warning/30 bg-warning/10 text-warning",
  important: "border-warning/60 bg-warning/20 text-warning",
  urgent: "border-destructive/40 bg-destructive/10 text-destructive",
};
const EXPIRY_BUTTON: Record<string, string> = {
  notice: "border-warning/40 text-warning hover:bg-warning/20",
  important: "border-warning/60 text-warning hover:bg-warning/30",
  urgent: "border-destructive/40 text-destructive hover:bg-destructive/20",
};

function SubscriptionExpiryBanner({
  subscription,
}: {
  subscription: SubscriptionInfo | null;
}) {
  const expiry = subscription?.expiry;
  if (!subscription || !expiry) return null;
  const { daysLeft, stage, isTrial } = expiry;
  const when =
    daysLeft <= 0
      ? "ends today"
      : daysLeft === 1
        ? "ends tomorrow"
        : `ends in ${daysLeft} days`;
  const date = new Date(expiry.expiresAt).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  return (
    <div
      role="status"
      data-testid="subscription-expiry-banner"
      data-stage={stage}
      className={`flex flex-wrap items-center gap-3 rounded-xl border p-4 text-sm ${EXPIRY_STYLE[stage]}`}
    >
      {stage === "urgent" ? (
        <AlertTriangle className="h-5 w-5 shrink-0" />
      ) : (
        <CalendarClock className="h-5 w-5 shrink-0" />
      )}
      <span className="min-w-[200px] flex-1">
        <strong>{isTrial ? "Free trial" : "Your subscription"}</strong> {when} (
        {date}).{" "}
        {isTrial
          ? "Upgrade your plan to keep full access."
          : "Renew now to avoid losing access."}
      </span>
      <Button
        asChild
        size="sm"
        variant="outline"
        className={EXPIRY_BUTTON[stage]}
      >
        <Link to="/settings?tab=plan">
          {isTrial ? "Upgrade plan" : "Renew now"}
        </Link>
      </Button>
    </div>
  );
}

// ─── Organisation health ring ─────────────────────────────────
function HealthRing({
  score,
  grade,
}: {
  score: number | null;
  grade: string | null;
}) {
  const R = 52;
  const C = 2 * Math.PI * R;
  const filled = ((score ?? 0) / 100) * C;
  // Same colour bands as the GRC Health Score screens: 80+ green, 60+ amber.
  const tone = TONE_TEXT[scoreTone(score)];
  const stroke =
    scoreTone(score) === "good"
      ? "stroke-success"
      : scoreTone(score) === "fair"
        ? "stroke-warning"
        : scoreTone(score) === "poor"
          ? "stroke-destructive"
          : "stroke-muted-foreground/30";

  return (
    <div className="relative h-36 w-36 shrink-0">
      <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90">
        <circle
          cx="60"
          cy="60"
          r={R}
          fill="none"
          strokeWidth="10"
          className="stroke-muted/40"
        />
        <circle
          cx="60"
          cy="60"
          r={R}
          fill="none"
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={`${filled} ${C}`}
          className={`${stroke} transition-all duration-700`}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className={`text-3xl font-bold ${tone}`}>{fmtScore(score)}</span>
        <span className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
          {grade ? `Grade ${grade}` : "Health score"}
        </span>
      </div>
    </div>
  );
}

// ─── Component ────────────────────────────────────────────────
export default function Dashboard() {
  const { user, isAdmin } = useAuth();
  const {
    dashboardData,
    subscription,
    isLoadingDashboard,
    modules,
    currentModule,
  } = useModule();
  const {
    currency,
    cards,
    attention,
    wins,
    overallScore,
    healthScore,
    counts,
  } = useCrossModuleMetrics(dashboardData);

  const now = new Date();
  const today = now.toLocaleDateString("en-US", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });
  const hour = now.getHours();
  const greeting =
    hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";

  // Module-aware quick links — change with the active module
  const quickLinks = quickLinksFor(currentModule?.id);

  if (isLoadingDashboard) {
    return (
      <div className="flex h-64 items-center justify-center gap-3 text-muted-foreground">
        <Loader2 className="h-5 w-5 animate-spin" />
        <span className="text-sm">Loading dashboard…</span>
      </div>
    );
  }

  const team = dashboardData?.team;

  // ── Delivery pulse — real, from this week's approved time
  // entries, computed server-side so it can never drift from what
  // finance itself considers billable.
  const pulse = dashboardData?.deliveryPulse ?? {
    totalHours: 0,
    billableHours: 0,
    revenue: 0,
    utilisation: 0,
  };
  const recentEntries: {
    id: string;
    projectName: string;
    description: string;
    teamMemberName: string;
    hours: number;
    date: string;
  }[] = dashboardData?.recentActivity ?? [];

  return (
    <div
      className="space-y-6"
      style={{ fontFamily: "'Inter', system-ui, sans-serif" }}
    >
      {/* Hero */}
      <section className="relative overflow-hidden rounded-2xl border bg-gradient-to-br from-primary/10 via-card to-secondary/10 p-6">
        <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-primary/10 blur-3xl" />
        <div className="relative grid gap-6 lg:grid-cols-[1.4fr_1fr]">
          <div>
            <p className="flex items-center gap-2 text-xs font-medium uppercase tracking-widest text-muted-foreground">
              <Sparkles className="h-3.5 w-3.5 text-primary" />
              {today}
              {currentModule && (
                <Badge
                  variant="secondary"
                  className="ml-1 normal-case tracking-normal"
                >
                  {currentModule.shortName} workspace
                </Badge>
              )}
            </p>
            <h1 className="mt-2 text-3xl font-bold tracking-tight">
              {greeting}, {user?.firstName}
            </h1>
            {user?.businessName && (
              <p className="mt-1 text-sm text-muted-foreground">
                {user.businessName}
              </p>
            )}
            <div className="mt-4 flex flex-wrap gap-2">
              {quickLinks.map((a) => (
                <Button
                  key={a.label}
                  asChild
                  size="sm"
                  variant="outline"
                  className="bg-card/60"
                >
                  <Link to={a.to}>
                    <a.icon className="mr-2 h-3.5 w-3.5" />
                    {a.label}
                  </Link>
                </Button>
              ))}
            </div>
          </div>
          <MotivationalQuote />
        </div>
      </section>

      <SubscriptionExpiryBanner subscription={subscription} />

      {user?.mustChangePassword && (
        <div className="flex flex-wrap items-center gap-3 rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span className="min-w-[200px] flex-1">
            You are required to change your password.
          </span>
          <Button
            asChild
            size="sm"
            variant="outline"
            className="border-destructive/40 text-destructive hover:bg-destructive/20"
          >
            <Link to="/settings?tab=security">Change password</Link>
          </Button>
        </div>
      )}

      {/* Org health + momentum */}
      <section className="grid gap-4 lg:grid-cols-[1fr_2.2fr]">
        <Card className="relative overflow-hidden">
          <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-primary to-secondary" />
          <CardContent className="flex items-center gap-5 p-5">
            <HealthRing
              score={overallScore}
              grade={healthScore?.grade ?? null}
            />
            <div className="space-y-3">
              <div>
                <p className="text-sm font-semibold">Business pulse</p>
                <p className="text-xs text-muted-foreground">
                  {healthScore?.gradeLabel
                    ? `${healthScore.gradeLabel} · `
                    : ""}
                  GRC Health Score, as on GRC Overview and Reporting.{" "}
                  <Link
                    to="/grc/overview"
                    className="text-primary underline-offset-2 hover:underline"
                  >
                    How it is calculated
                  </Link>
                </p>
              </div>
              <div className="space-y-1.5 text-xs">
                <p className="flex items-center gap-1.5 text-muted-foreground">
                  <ShieldCheck className="h-3.5 w-3.5 text-primary" />
                  {counts.criticalRisks} critical risks ·{" "}
                  {counts.overdueObligations} overdue filings
                </p>
                <p className="flex items-center gap-1.5 text-muted-foreground">
                  <Briefcase className="h-3.5 w-3.5 text-primary" />
                  {counts.atRiskMandates} mandates at risk ·{" "}
                  {counts.overdueInvoices} overdue invoices
                </p>
                <p className="flex items-center gap-1.5 text-muted-foreground">
                  <Zap className="h-3.5 w-3.5 text-primary" />
                  {counts.openTickets} open support tickets
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="relative overflow-hidden">
          <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-amber-500 to-emerald-500" />
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <Trophy className="h-4 w-4 text-warning" />
              Momentum — what the business has banked
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {wins.map((w) => (
                <div
                  key={w.label}
                  className="rounded-xl border bg-muted/20 p-3 transition-colors hover:bg-muted/40"
                >
                  <p className="flex items-center gap-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                    <TrendingUp className="h-3 w-3 text-success" />
                    {w.label}
                  </p>
                  <p className="mt-1 text-xl font-bold tracking-tight">
                    {w.value}
                  </p>
                  <p className="mt-0.5 text-[10px] leading-tight text-muted-foreground">
                    {w.hint}
                  </p>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </section>

      {/* Cross-module pulse */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
            <Activity className="h-4 w-4 text-primary" />
            Cross-module pulse
          </h2>
          <p className="text-xs text-muted-foreground">
            Live health of every module in your workspace
          </p>
        </div>
        <ModulePulse cards={cards} />
      </section>

      {/* Attention feed + delivery pulse */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <AttentionFeed items={attention} />
        </div>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <Clock className="h-4 w-4 text-primary" />
              Delivery pulse
            </CardTitle>
            <Button asChild variant="ghost" size="sm" className="text-xs">
              <Link to="/crm/time">Tracker →</Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-[11px] text-muted-foreground">
              Approved hours, this week
            </p>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-lg bg-muted/30 p-2">
                <p className="text-[11px] text-muted-foreground">Hours</p>
                <p className="text-lg font-bold">
                  {pulse.totalHours.toFixed(1)}
                </p>
              </div>
              <div className="rounded-lg bg-muted/30 p-2">
                <p className="text-[11px] text-muted-foreground">Billable</p>
                <p className="text-lg font-bold">
                  {pulse.billableHours.toFixed(1)}
                </p>
              </div>
              <div className="rounded-lg bg-muted/30 p-2">
                <p className="text-[11px] text-muted-foreground">Revenue</p>
                <p className="text-lg font-bold">
                  {fullMoney(pulse.revenue, currency)}
                </p>
              </div>
            </div>
            <div>
              <div className="mb-1 flex items-center justify-between text-xs">
                <span className="text-muted-foreground">Utilisation</span>
                <span className="font-medium">{pulse.utilisation}%</span>
              </div>
              <Progress value={pulse.utilisation} className="h-2" />
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Modules */}
        {modules.length > 0 && (
          <Card className="lg:col-span-2">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <Package className="h-4 w-4 text-primary" />
                Your workspace modules
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {modules.map((mod) => {
                  const Icon = mod.icon;
                  return (
                    <div
                      key={mod.id}
                      className="flex items-start gap-3 rounded-xl border bg-muted/20 p-3 transition-colors hover:bg-muted/40"
                    >
                      <div
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br ${mod.color}`}
                      >
                        <Icon className="h-4 w-4 text-white" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold">{mod.shortName}</p>
                        <p className="line-clamp-2 text-xs text-muted-foreground">
                          {mod.scope}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Recent activity */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <Activity className="h-4 w-4 text-primary" />
              Recent activity
            </CardTitle>
          </CardHeader>
          <CardContent>
            {recentEntries.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                No recent activity yet.
              </p>
            ) : (
              <div className="space-y-3">
                {recentEntries.map((e) => (
                  <div
                    key={e.id}
                    className="flex items-center justify-between border-b pb-2 text-sm last:border-0 last:pb-0"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{e.projectName}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {isAdmin ? `${e.teamMemberName} · ` : ""}
                        {e.description}
                      </p>
                    </div>
                    <div className="ml-3 shrink-0 text-right">
                      <p className="font-semibold">{e.hours}h</p>
                      <p className="text-[10px] text-muted-foreground">
                        {e.date}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Team overview — admin only */}
      {/* {isAdmin && team ? (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Team composition</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-6 sm:grid-cols-2">
            {team.byRole?.length > 0 ? (
              <div className="space-y-2">
                {team.byRole.map((r: { _id: string; count: number }) => (
                  <div
                    key={r._id}
                    className="flex items-center justify-between text-sm"
                  >
                    <span className="capitalize text-muted-foreground">
                      {r._id.replace("tenant_", "").replace(/_/g, " ")}
                    </span>
                    <Badge variant="secondary">{r.count}</Badge>
                  </div>
                ))}
              </div>
            ) : (
              <p className="py-4 text-center text-sm text-muted-foreground">
                No team members yet.
              </p>
            )}

            {team.recentMembers?.length > 0 && (
              <div className="space-y-3 border-t pt-3 sm:border-l sm:border-t-0 sm:pl-6 sm:pt-0">
                <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  Recent members
                </p>
                {team.recentMembers.map((m) => (
                  <div key={m._id} className="flex items-center gap-3">
                    <div className="flex h-8 w-8 items-center justify-center rounded-full bg-muted text-xs font-bold text-muted-foreground">
                      {m.firstName?.[0]}
                      {m.lastName?.[0]}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">
                        {m.firstName} {m.lastName}
                      </p>
                      <p className="truncate text-xs capitalize text-muted-foreground">
                        {m.role?.replace("tenant_", "").replace(/_/g, " ")}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <ArrowUpRight className="h-4 w-4 text-primary" />
              Jump back in
            </CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {quickLinks.map((a) => (
              <Button
                key={a.label}
                asChild
                variant="outline"
                className="justify-start"
              >
                <Link to={a.to}>
                  <a.icon className="mr-2 h-4 w-4" />
                  {a.label}
                </Link>
              </Button>
            ))}
          </CardContent>
        </Card>
      )} */}
    </div>
  );
}
