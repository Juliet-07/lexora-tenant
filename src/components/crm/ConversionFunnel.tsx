import { useEffect, useMemo, useState } from "react";
import {
  ArrowDown,
  Filter,
  Gauge,
  Route,
  AlignLeft,
  type LucideIcon,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { defaultCurrency } from "@/lib/currency";
import type {
  ClientBoardCard,
  Lead,
  LeadFunnel,
} from "@/lib/crm/crm-pipeline-api";
import {
  clamp01,
  compactMoney,
  openPipelineValue,
  overallConversion,
  rateTone,
  stageStats,
  type FunnelStageKey,
  type RateTone,
} from "@/lib/crm/funnel-view";

// The same lifecycle shown four ways: Funnel, Pipeline (bars), Journey
// (connected steps) and Gauges (rings). All four read the same numbers.

type ViewKey = "funnel" | "pipeline" | "journey" | "gauge";

const VIEWS: { key: ViewKey; label: string; icon: LucideIcon }[] = [
  { key: "funnel", label: "Funnel", icon: Filter },
  { key: "pipeline", label: "Pipeline", icon: AlignLeft },
  { key: "journey", label: "Journey", icon: Route },
  { key: "gauge", label: "Gauges", icon: Gauge },
];

const STORAGE_KEY = "lexora.crm.funnelView";

// One colour per lifecycle stage, shared by every view.
const STAGE_COLOR: Record<FunnelStageKey, { from: string; to: string }> = {
  lead: { from: "#2D9CDB", to: "#56B4E8" },
  prospect: { from: "#6C5CE7", to: "#8577ED" },
  active: { from: "#27AE60", to: "#4FC880" },
  retained: { from: "#C4A35A", to: "#D4B86A" },
  past: { from: "#8B95A5", to: "#A8B0BC" },
};
const gradient = (k: FunnelStageKey, deg = 135) =>
  `linear-gradient(${deg}deg, ${STAGE_COLOR[k].from}, ${STAGE_COLOR[k].to})`;

const TONE_CLASS: Record<RateTone, string> = {
  good: "text-success bg-success/10",
  ok: "text-warning bg-warning/10",
  low: "text-destructive bg-destructive/10",
};

export interface FunnelStage {
  key: FunnelStageKey;
  label: string;
  sub: string;
  count: number;
}

interface Props {
  stages: FunnelStage[];
  funnel?: LeadFunnel | null;
  leads: Lead[];
  active: ClientBoardCard[];
  retained: ClientBoardCard[];
  past: ClientBoardCard[];
}

const readSavedView = (): ViewKey => {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    if (v === "funnel" || v === "pipeline" || v === "journey" || v === "gauge")
      return v;
  } catch {
    /* storage unavailable — fall back to the default */
  }
  return "funnel";
};

export function ConversionFunnel({
  stages,
  funnel,
  leads,
  active,
  retained,
  past,
}: Props) {
  const [view, setView] = useState<ViewKey>("funnel");
  useEffect(() => setView(readSavedView()), []);
  const choose = (v: ViewKey) => {
    setView(v);
    try {
      localStorage.setItem(STORAGE_KEY, v);
    } catch {
      /* not remembered — that's fine */
    }
  };

  const max = Math.max(...stages.map((s) => s.count), 1);
  const total = stages.reduce((s, x) => s + x.count, 0);
  const byKey = Object.fromEntries(stages.map((s) => [s.key, s])) as Record<
    FunnelStageKey,
    FunnelStage
  >;

  // The conversion between each stage and the next, when the engine reports one.
  const rates: Array<{ pct: number; text: string } | null> = funnel
    ? [
        { pct: funnel.leadToProspectRate, text: "conversion" },
        { pct: funnel.prospectToClientRate, text: "conversion" },
        { pct: funnel.clientRetentionRate, text: "retained" },
        null,
      ]
    : [null, null, null, null];

  const facts = useMemo(
    () => stageStats({ leads, active, retained, past }),
    [leads, active, retained, past],
  );

  return (
    <Card>
      <style>{CSS}</style>
      <CardHeader className="flex flex-col gap-3 space-y-0 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <CardTitle className="text-base">Conversion Funnel</CardTitle>
          <p className="text-xs text-muted-foreground">
            Lead → Prospect → Paying Client → Retained / Past
          </p>
        </div>
        <div
          className="grid w-full grid-cols-4 gap-1 rounded-lg bg-muted p-1 sm:inline-flex sm:w-auto sm:self-start"
          role="group"
          aria-label="Choose how to view the funnel"
        >
          {VIEWS.map((v) => (
            <button
              key={v.key}
              type="button"
              aria-pressed={view === v.key}
              onClick={() => choose(v.key)}
              className={`inline-flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium transition-colors sm:px-3 ${
                view === v.key
                  ? "bg-background text-primary shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <v.icon className="hidden h-3.5 w-3.5 shrink-0 sm:block" />
              {v.label}
            </button>
          ))}
        </div>
      </CardHeader>

      <CardContent>
        {/* key remounts the view so its entrance animation replays */}
        <div key={view} className="fv-fade">
          {view === "funnel" && (
            <FunnelView stages={stages} max={max} rates={rates} />
          )}
          {view === "pipeline" && (
            <PipelineView
              stages={stages}
              max={max}
              total={total}
              rates={rates}
            />
          )}
          {view === "journey" && (
            <JourneyView stages={stages} rates={rates} facts={facts} />
          )}
          {view === "gauge" && (
            <GaugeView
              stages={stages}
              byKey={byKey}
              funnel={funnel}
              leads={leads}
              active={active}
              retained={retained}
              past={past}
            />
          )}
        </div>
      </CardContent>
    </Card>
  );
}

type Rates = Array<{ pct: number; text: string } | null>;

const RateChip = ({ r }: { r: Rates[number] }) =>
  r ? (
    <span
      className={`rounded px-2 py-0.5 text-[11px] font-semibold ${TONE_CLASS[rateTone(r.pct)]}`}
    >
      {r.pct}% {r.text}
    </span>
  ) : null;

// ── 1. Funnel ───────────────────────────────────────────────────
function FunnelView({
  stages,
  max,
  rates,
}: {
  stages: FunnelStage[];
  max: number;
  rates: Rates;
}) {
  return (
    <div className="mx-auto flex max-w-2xl flex-col items-center px-2 sm:px-10">
      {stages.map((s, i) => {
        const width = Math.max((s.count / max) * 100, 24);
        return (
          <div key={s.key} className="flex w-full flex-col items-center">
            <div
              className="fv-bar-y flex h-[52px] items-center justify-center gap-2 rounded-lg text-white shadow-sm"
              style={{
                width: `${width}%`,
                minWidth: 156,
                background: gradient(s.key),
                animationDelay: `${i * 0.15}s`,
              }}
              title={`${s.label}: ${s.count}`}
            >
              <span className="font-mono text-xl font-bold">{s.count}</span>
              <span className="whitespace-nowrap text-xs font-semibold text-white/90">
                {s.label}
              </span>
            </div>
            {i < stages.length - 1 && (
              <div
                className="fv-up flex items-center gap-1.5 py-1 text-muted-foreground"
                style={{ animationDelay: `${i * 0.15 + 0.2}s` }}
              >
                <ArrowDown className="h-4 w-4" />
                <RateChip r={rates[i]} />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

// ── 2. Pipeline (horizontal bars) ───────────────────────────────
function PipelineView({
  stages,
  max,
  total,
  rates,
}: {
  stages: FunnelStage[];
  max: number;
  total: number;
  rates: Rates;
}) {
  return (
    <div className="flex flex-col gap-3.5 px-1 sm:px-2">
      {stages.map((s, i) => {
        const width = Math.max((s.count / max) * 100, 4);
        const share = total > 0 ? Math.round((s.count / total) * 100) : 0;
        return (
          <div key={s.key} className="space-y-1.5">
            <div
              className="fv-slide flex items-center gap-3"
              style={{ animationDelay: `${i * 0.2}s` }}
            >
              <div className="w-24 shrink-0 text-right sm:w-28">
                <div className="text-[13px] font-semibold leading-tight">
                  {s.label}
                </div>
                <div className="font-mono text-[11px] text-muted-foreground">
                  {s.count} {s.count === 1 ? "account" : "accounts"}
                </div>
              </div>
              <div className="h-10 flex-1 overflow-hidden rounded-md bg-muted/50">
                <div
                  className="fv-bar-x flex h-full items-center rounded-md pl-3 text-xs font-semibold text-white"
                  style={{
                    width: `${width}%`,
                    minWidth: 34,
                    background: gradient(s.key, 90),
                    animationDelay: `${i * 0.2}s`,
                  }}
                >
                  {s.count}
                </div>
              </div>
              <div
                className="w-12 shrink-0 text-right font-mono text-xs font-bold"
                title="Share of all accounts in the pipeline"
              >
                {share}%
              </div>
            </div>
            {i < stages.length - 1 && rates[i] && (
              <div
                className="fv-up flex items-center gap-2 pl-[6.75rem] sm:pl-[7.75rem]"
                style={{ animationDelay: `${i * 0.2 + 0.15}s` }}
              >
                <ArrowDown className="h-3 w-3 text-muted-foreground" />
                <RateChip r={rates[i]} />
              </div>
            )}
          </div>
        );
      })}
      <p className="pl-1 text-[11px] text-muted-foreground">
        Percentages show each stage's share of all accounts in the pipeline.
      </p>
    </div>
  );
}

// ── 3. Journey ──────────────────────────────────────────────────
function JourneyView({
  stages,
  rates,
  facts,
}: {
  stages: FunnelStage[];
  rates: Rates;
  facts: ReturnType<typeof stageStats>;
}) {
  return (
    <div className="flex items-start overflow-x-auto px-1 pb-2">
      {stages.map((s, i) => {
        const r = rates[i];
        return (
          <div
            key={s.key}
            className="fv-pop relative min-w-[140px] flex-1 text-center"
            style={{ animationDelay: `${i * 0.12}s` }}
          >
            {i < stages.length - 1 && (
              <>
                <div className="absolute left-[calc(50%+32px)] top-8 z-0 h-0.5 w-[calc(100%-64px)] bg-border" />
                {r && (
                  <div
                    className={`absolute left-[calc(50%+32px)] top-3.5 z-10 w-[calc(100%-64px)] text-center text-[10px] font-bold ${TONE_CLASS[rateTone(r.pct)].split(" ")[0]}`}
                  >
                    {r.pct}%
                  </div>
                )}
              </>
            )}
            <div
              className="relative z-10 mx-auto mb-2.5 flex h-16 w-16 items-center justify-center rounded-full font-mono text-[22px] font-bold text-white transition-transform hover:scale-105"
              style={{
                background: gradient(s.key),
                boxShadow: `0 4px 14px ${STAGE_COLOR[s.key].from}4d`,
              }}
            >
              {s.count}
            </div>
            <div className="text-xs font-semibold">{s.label}</div>
            <div className="px-1 text-[10px] text-muted-foreground">
              {s.sub}
            </div>
            <div className="mx-3 mt-2.5 space-y-0.5 border-t border-border/60 pt-2">
              {facts[s.key].lines.map((line) => (
                <div key={line} className="text-[10px] text-muted-foreground">
                  {line}
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ── 4. Gauges ───────────────────────────────────────────────────
const RING = 2 * Math.PI * 50; // circumference of the r=50 ring

function Ring({
  stage,
  pct,
  delay,
}: {
  stage: FunnelStage;
  pct: number;
  delay: number;
}) {
  const shown = clamp01(pct);
  return (
    <svg
      viewBox="0 0 120 120"
      className="mx-auto mb-3 h-[120px] w-[120px]"
      role="img"
      aria-label={`${stage.label}: ${stage.count} (${Math.round(shown)}%)`}
    >
      <circle
        cx="60"
        cy="60"
        r="50"
        fill="none"
        strokeWidth="10"
        className="stroke-muted"
      />
      <circle
        cx="60"
        cy="60"
        r="50"
        fill="none"
        strokeWidth="10"
        strokeLinecap="round"
        stroke={STAGE_COLOR[stage.key].from}
        strokeDasharray={RING}
        strokeDashoffset={RING * (1 - shown / 100)}
        transform="rotate(-90 60 60)"
        className="fv-ring"
        style={{ animationDelay: `${delay}s` }}
      />
      <text
        x="60"
        y="57"
        textAnchor="middle"
        fontSize="24"
        fontWeight="700"
        fontFamily="ui-monospace, monospace"
        className="fill-foreground"
      >
        {stage.count}
      </text>
      <text
        x="60"
        y="73"
        textAnchor="middle"
        fontSize="10"
        className="fill-muted-foreground"
      >
        {Math.round(shown)}%
      </text>
    </svg>
  );
}

function GaugeView({
  stages,
  byKey,
  funnel,
  leads,
  active,
  retained,
  past,
}: {
  stages: FunnelStage[];
  byKey: Record<FunnelStageKey, FunnelStage>;
  funnel?: LeadFunnel | null;
  leads: Lead[];
  active: ClientBoardCard[];
  retained: ClientBoardCard[];
  past: ClientBoardCard[];
}) {
  const clientTotal =
    byKey.active.count + byKey.retained.count + byKey.past.count;

  // What each ring measures, with the engine's own rates where it has one.
  const ring: Record<FunnelStageKey, { pct: number; caption: string }> = {
    lead: { pct: 100, caption: "Top of the funnel" },
    prospect: {
      pct: funnel?.leadToProspectRate ?? 0,
      caption: "Lead → prospect rate",
    },
    active: {
      pct: funnel?.prospectToClientRate ?? 0,
      caption: "Prospect → client rate",
    },
    retained: {
      pct: funnel?.clientRetentionRate ?? 0,
      caption: "Client retention rate",
    },
    past: {
      pct:
        clientTotal > 0
          ? Math.round((byKey.past.count / clientTotal) * 100)
          : 0,
      caption: "Of clients: churned / completed",
    },
  };

  const overall = overallConversion(funnel);
  const value = openPipelineValue(leads);
  const projects = [...active, ...retained, ...past].reduce(
    (s, c) => s + (c.projectCount ?? 0),
    0,
  );
  const currency = defaultCurrency();

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
        {stages.map((s, i) => (
          <div
            key={s.key}
            className="fv-up px-2 py-4 text-center"
            style={{ animationDelay: `${i * 0.1}s` }}
          >
            <Ring stage={s} pct={ring[s.key].pct} delay={i * 0.1} />
            <div className="text-[13px] font-semibold">{s.label}</div>
            <div className="text-[11px] text-muted-foreground">
              {ring[s.key].caption}
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="fv-up rounded-lg bg-muted/40 p-5 text-center">
          <div className="text-xs font-medium text-muted-foreground">
            Overall conversion (Lead → Client)
          </div>
          <div className="mt-1 font-mono text-[28px] font-bold text-success">
            {overall}%
          </div>
          <div className="mt-1 text-[11px] text-muted-foreground">
            {funnel
              ? `${funnel.converted} of ${funnel.totalLeads} captured leads became paying clients`
              : "—"}
          </div>
        </div>
        <div className="fv-up rounded-lg bg-muted/40 p-5 text-center">
          <div className="text-xs font-medium text-muted-foreground">
            Open pipeline value
          </div>
          <div className="mt-1 font-mono text-[28px] font-bold text-primary">
            {value.valued > 0 ? compactMoney(value.total, currency) : "—"}
          </div>
          <div className="mt-1 text-[11px] text-muted-foreground">
            {value.valued > 0
              ? `Per year, from ${value.valued} open ${value.valued === 1 ? "lead" : "leads"} with an estimated value (monthly deals counted ×12)`
              : "Add an estimated deal value to leads to see this"}
          </div>
        </div>
        <div className="fv-up rounded-lg bg-muted/40 p-5 text-center">
          <div className="text-xs font-medium text-muted-foreground">
            Client projects
          </div>
          <div
            className="mt-1 font-mono text-[28px] font-bold"
            style={{ color: STAGE_COLOR.retained.from }}
          >
            {projects}
          </div>
          <div className="mt-1 text-[11px] text-muted-foreground">
            Across {clientTotal} {clientTotal === 1 ? "client" : "clients"}{" "}
            (active, retained and past)
          </div>
        </div>
      </div>
    </div>
  );
}

// Entrance animations. They replay each time a view is chosen, and are
// switched off for people who prefer reduced motion.
const CSS = `
@keyframes fv-fade{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
@keyframes fv-bar-y{from{transform:scaleY(0)}to{transform:scaleY(1)}}
@keyframes fv-bar-x{from{transform:scaleX(0)}to{transform:scaleX(1)}}
@keyframes fv-up{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}
@keyframes fv-slide{from{opacity:0;transform:translateX(-20px)}to{opacity:1;transform:none}}
@keyframes fv-pop{from{opacity:0;transform:scale(.4)}to{opacity:1;transform:none}}
@keyframes fv-ring{from{stroke-dashoffset:${RING}}}
.fv-fade{animation:fv-fade .4s ease both}
.fv-bar-y{transform-origin:bottom;animation:fv-bar-y .6s ease both}
.fv-bar-x{transform-origin:left;animation:fv-bar-x .7s ease both}
.fv-up{animation:fv-up .5s ease both}
.fv-slide{animation:fv-slide .5s ease both}
.fv-pop{animation:fv-pop .5s cubic-bezier(.175,.885,.32,1.275) both}
.fv-ring{animation:fv-ring 1s ease both}
@media (prefers-reduced-motion: reduce){
  .fv-fade,.fv-bar-y,.fv-bar-x,.fv-up,.fv-slide,.fv-pop,.fv-ring{animation:none}
}
`;
