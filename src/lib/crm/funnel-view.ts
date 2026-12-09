// Numbers behind the Conversion Funnel views (funnel, pipeline, journey,
// gauges). Everything here is derived from data the Pipeline page already
// loads — nothing is estimated or invented.

import type {
  ClientBoardCard,
  Lead,
  LeadFunnel,
} from "@/lib/crm/crm-pipeline-api";

export type FunnelStageKey =
  "lead" | "prospect" | "active" | "retained" | "past";

const DAY = 86_400_000;

const daysBetween = (from: string | null | undefined, now: number) => {
  if (!from) return null;
  const t = new Date(from).getTime();
  return Number.isNaN(t) ? null : Math.max(0, (now - t) / DAY);
};

const average = (nums: number[]): number | null =>
  nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : null;

const plural = (n: number, one: string, many = `${one}s`) =>
  `${n} ${n === 1 ? one : many}`;

/** "6 months", "1 month" or "under a month". */
const tenureText = (days: number) => {
  const months = Math.floor(days / 30.44);
  return months < 1 ? "under a month" : plural(months, "month");
};

export interface FunnelStageStats {
  /** One or two short facts shown under each step of the Journey view. */
  lines: string[];
}

/**
 * Per-stage facts for the Journey view, from the leads list and the three
 * client boards. A fact is left out when there is nothing to base it on.
 */
export function stageStats(input: {
  leads: Lead[];
  active: ClientBoardCard[];
  retained: ClientBoardCard[];
  past: ClientBoardCard[];
  now?: number;
}): Record<FunnelStageKey, FunnelStageStats> {
  const now = input.now ?? Date.now();
  const open = input.leads.filter((l) => l.status === "open");
  const openLeads = open.filter((l) => l.stage === "lead");
  const openProspects = open.filter((l) => l.stage === "prospect");

  const addedThisWeek = input.leads.filter((l) => {
    const d = daysBetween(l.createdAt, now);
    return d !== null && d <= 7;
  }).length;
  const qualifiedThisWeek = input.leads.filter((l) => {
    const d = daysBetween(l.reachedProspectAt, now);
    return d !== null && d <= 7;
  }).length;

  const leadAge = average(
    openLeads
      .map((l) => daysBetween(l.createdAt, now))
      .filter((d): d is number => d !== null),
  );
  const prospectAge = average(
    openProspects
      .map((l) => daysBetween(l.reachedProspectAt ?? l.createdAt, now))
      .filter((d): d is number => d !== null),
  );

  const clientStats = (cards: ClientBoardCard[]) => {
    const projects = cards.reduce((s, c) => s + (c.projectCount ?? 0), 0);
    const tenure = average(
      cards
        .map((c) => daysBetween(c.clientSince, now))
        .filter((d): d is number => d !== null),
    );
    return { projects, tenure };
  };
  const a = clientStats(input.active);
  const r = clientStats(input.retained);
  const p = clientStats(input.past);
  const newThisMonth = input.active.filter((c) => {
    const d = daysBetween(c.clientSince, now);
    return d !== null && d <= 30;
  }).length;

  const clean = (lines: Array<string | null>) =>
    lines.filter((l): l is string => !!l);

  return {
    lead: {
      lines: clean([
        `${addedThisWeek} added this week`,
        leadAge !== null ? `Avg ${leadAge.toFixed(1)} days open` : null,
      ]),
    },
    prospect: {
      lines: clean([
        `${qualifiedThisWeek} qualified this week`,
        prospectAge !== null
          ? `Avg ${prospectAge.toFixed(1)} days as prospect`
          : null,
      ]),
    },
    active: {
      lines: clean([
        `${newThisMonth} new this month`,
        `${plural(a.projects, "project")} in total`,
      ]),
    },
    retained: {
      lines: clean([
        `${plural(r.projects, "project")} in total`,
        r.tenure !== null ? `Avg tenure ${tenureText(r.tenure)}` : null,
      ]),
    },
    past: {
      lines: clean([
        `${plural(p.projects, "project")} in total`,
        p.tenure !== null ? `Avg tenure ${tenureText(p.tenure)}` : null,
      ]),
    },
  };
}

/**
 * Estimated value of the leads still in play, per year: a monthly deal counts
 * 12 times, a yearly or one-off deal once. Leads without a value add nothing.
 */
export function openPipelineValue(leads: Lead[]): {
  total: number;
  valued: number;
} {
  let total = 0;
  let valued = 0;
  for (const l of leads) {
    if (l.status !== "open") continue;
    if (l.estimatedDealValue == null || !(l.estimatedDealValue > 0)) continue;
    valued += 1;
    total += l.estimatedDealValue * (l.dealValuePeriod === "month" ? 12 : 1);
  }
  return { total, valued };
}

/** 12,400 → "12.4K", 3,200,000 → "3.2M", with the currency code in front. */
export function compactMoney(n: number, currency: string): string {
  try {
    return new Intl.NumberFormat("en", {
      style: "currency",
      currency,
      notation: "compact",
      maximumFractionDigits: 1,
    }).format(n);
  } catch {
    return `${currency} ${Math.round(n).toLocaleString()}`;
  }
}

export type RateTone = "good" | "ok" | "low";

export const rateTone = (pct: number): RateTone =>
  pct >= 60 ? "good" : pct >= 35 ? "ok" : "low";

/** Share of all captured leads that became paying clients, 0–100. */
export const overallConversion = (f?: LeadFunnel | null): number =>
  f && f.totalLeads > 0 ? Math.round((f.converted / f.totalLeads) * 100) : 0;

export const clamp01 = (n: number) => Math.min(100, Math.max(0, n));
