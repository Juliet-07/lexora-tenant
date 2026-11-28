import { api } from "@/lib/api";

// Lexora Africa events published from the Super Admin app.
export interface PublicEvent {
  _id: string;
  title: string;
  slug: string;
  format: string;
  audience: string;
  description: string;
  startsAt: string | null;
  venue: string;
  dateNote: string;
  status: "Open for registration" | "Registration closed";
  full: boolean;
}

export async function fetchPublicEvents(): Promise<PublicEvent[]> {
  const res = await api.get("/public/events");
  const d = res.data?.data ?? res.data;
  return Array.isArray(d) ? d : [];
}

export const eventWhen = (e: PublicEvent) =>
  e.startsAt
    ? new Date(e.startsAt).toLocaleDateString(undefined, {
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric",
      })
    : e.dateNote || "Date to be announced";
