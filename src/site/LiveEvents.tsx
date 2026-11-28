import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { eventWhen, fetchPublicEvents, type PublicEvent } from "./eventsApi";

// Events created in the Super Admin app, shown on the Events page in the same
// "flagship" card the page was designed with: tag, title, description, a
// Format / Audience / Date-and-venue list, a Register button and the orbit
// graphic. Rendered into the #liveEvents slot of the authored events.html; while
// at least one event is published, the static sample section (#evStatic) is
// hidden so only real events are shown.

const KINDS = [
  "Forum",
  "Summit",
  "Conference",
  "Masterclass",
  "Workshop",
  "Webinar",
  "Roundtable",
  "Briefing",
];
const DEFAULT_SATS = ["Leaders", "Investors", "Founders", "Regulators"];

const kindOf = (e: PublicEvent) => {
  const hay = `${e.title} ${e.format}`.toLowerCase();
  return KINDS.find((k) => hay.includes(k.toLowerCase())) || "Event";
};

// "Founders, directors, investors and regulators" -> 4 short chips
const satsOf = (audience: string) => {
  const parts = (audience || "")
    .split(/,|;|\/|&|\band\b/i)
    .map((p) => p.trim().replace(/^the\s+/i, ""))
    .filter((p) => p && p.length <= 18)
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1));
  return (parts.length ? parts : DEFAULT_SATS).slice(0, 4);
};

function FlagCard({ e }: { e: PublicEvent }) {
  const open = e.status === "Open for registration" && !e.full;
  const year = e.startsAt ? String(new Date(e.startsAt).getFullYear()) : "TBA";
  const when = eventWhen(e);
  const sats = satsOf(e.audience);
  return (
    <article className="ev-flag">
      <span className="ev-flag-glow" aria-hidden="true" />
      <div className="ev-flag-l">
        <span className="ev-tag gold">
          {open && <span className="lx-live" />}
          {open
            ? "Registration open"
            : e.full
              ? "Fully booked"
              : "Registration closed"}
        </span>
        <h3>{e.title}</h3>
        {e.description && <p>{e.description}</p>}
        <ul className="ev-facts">
          {e.format && (
            <li>
              <b>Format</b>
              <span>{e.format}</span>
            </li>
          )}
          {e.audience && (
            <li>
              <b>Audience</b>
              <span>{e.audience}</span>
            </li>
          )}
          <li>
            <b>Date and venue</b>
            <span>{e.venue ? `${when} · ${e.venue}` : when}</span>
          </li>
        </ul>
        {open ? (
          <Link
            className="btn btn-gold"
            to={`/events/register?event=${encodeURIComponent(e.slug)}`}
          >
            Register <span className="arr">&#8594;</span>
          </Link>
        ) : (
          <span className="btn btn-ghost2" aria-disabled="true">
            {e.full ? "Fully booked" : "Registration closed"}
          </span>
        )}
      </div>
      <div className="ev-flag-r" aria-hidden="true">
        <div className="ev-orbit">
          <span className="ev-core">
            <b>{year}</b>
            <i>{kindOf(e)}</i>
          </span>
          <span className="ev-o o1" />
          <span className="ev-o o2" />
          <span className="ev-o o3" />
          {sats.map((s, i) => (
            <span key={s} className={`ev-sat s${i + 1}`}>
              {s}
            </span>
          ))}
        </div>
      </div>
    </article>
  );
}

export default function LiveEvents() {
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const { data: events = [] } = useQuery({
    queryKey: ["public-events"],
    queryFn: fetchPublicEvents,
    staleTime: 60_000,
  });

  // the authored page is injected asynchronously — wait for its slot
  useEffect(() => {
    let raf = 0;
    let tries = 0;
    const find = () => {
      const el = document.getElementById("liveEvents");
      if (el) setSlot(el);
      else if (tries++ < 120) raf = requestAnimationFrame(find);
    };
    find();
    return () => cancelAnimationFrame(raf);
  }, []);

  // real events replace the static sample section
  const has = !!slot && events.length > 0;
  useEffect(() => {
    const el = document.getElementById("evStatic");
    if (!el || !has) return;
    el.style.display = "none";
    return () => {
      el.style.display = "";
    };
  }, [has]);

  if (!slot || !events.length) return null;
  return createPortal(
    <section className="evs">
      <div className="wrap">
        <div className="ev-head">
          <span className="kicker">Upcoming</span>
          <h2 className="h2">
            {events.length === 1 ? "Our next " : "Our upcoming "}
            <span className="shine">
              {events.length === 1 ? "event." : "events."}
            </span>
          </h2>
        </div>
        <div className="ev-live-list">
          {events.map((e) => (
            <FlagCard key={e._id} e={e} />
          ))}
        </div>
      </div>
    </section>,
    slot,
  );
}
