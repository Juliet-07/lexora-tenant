import { annotate, hasHouseStyle, outline } from "@/lib/houseStyle";

export interface PolicySectionIn {
  id?: string;
  title: string;
  content?: string;
  order?: number;
}

export interface PolicySectionOut {
  id: string;
  title: string;
  html: string;
  /** House-style text carries its own headings, so the section's title is not repeated above it. */
  house: boolean;
  /** The contents lines this section adds ("1. DEFINITIONS"). */
  toc: string[];
}

/**
 * A policy as a reader sees it. A policy is edited a section at a time, but a
 * house-style one is one numbered document, so the numbers are worked out
 * across all the sections together — 1, 2, 3… carry on from one section to the
 * next, and cross-references find clauses wherever they are. Contents lines
 * come from the clause headings and schedules (as "1. DEFINITIONS"); a
 * section that is not house style is listed by its title.
 */
export function assemblePolicy(
  sections: PolicySectionIn[],
): PolicySectionOut[] {
  const ordered = sections
    .map((s, i) => ({ ...s, id: s.id ?? String(i), at: s.order ?? i }))
    .sort((a, b) => a.at - b.at);
  if (!ordered.some((s) => hasHouseStyle(s.content ?? ""))) {
    return ordered.map((s) => ({
      id: s.id,
      title: s.title,
      html: s.content ?? "",
      house: false,
      toc: s.title.trim() ? [s.title.trim()] : [],
    }));
  }
  const host = document.createElement("div");
  const slots = ordered.map((s) => {
    const slot = document.createElement("div");
    slot.innerHTML = s.content ?? "";
    host.appendChild(slot);
    return slot;
  });
  const entries = annotate(host);
  const heads = outline(entries, false);
  return ordered.map((s, i) => {
    const house = hasHouseStyle(s.content ?? "");
    const toc = house
      ? heads
          .filter((e) => slots[i].contains(e.el))
          .map((e) => `${e.num} ${e.text.toUpperCase()}`.trim())
      : s.title.trim()
        ? [s.title.trim()]
        : [];
    return { id: s.id, title: s.title, html: slots[i].innerHTML, house, toc };
  });
}
