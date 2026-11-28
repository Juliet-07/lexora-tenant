import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { eventWhen, fetchPublicEvents, type PublicEvent } from "./eventsApi";

// Events created in the Super Admin app, shown on the Events page with their
// own Register button. Rendered into the #liveEvents slot of the authored
// events.html (so it sits right under the hero).

function Card({ e, i }: { e: PublicEvent; i: number }) {
  const d = e.startsAt ? new Date(e.startsAt) : null;
  const open = e.status === "Open for registration" && !e.full;
  return (
    <article className="lev-card" style={{ animationDelay: `${i * 0.08}s` }}>
      <div className="lev-date" aria-hidden="true">
        {d ? (
          <>
            <b>{d.getDate()}</b>
            <span>{d.toLocaleDateString(undefined, { month: "short" })}</span>
            <i>{d.getFullYear()}</i>
          </>
        ) : (
          <span className="tbd">TBA</span>
        )}
      </div>
      <div className="lev-body">
        {e.format && <span className="lev-fmt">{e.format}</span>}
        <h3>{e.title}</h3>
        <p className="lev-meta">
          {eventWhen(e)}
          {e.venue ? ` · ${e.venue}` : ""}
        </p>
        {e.description && <p className="lev-desc">{e.description}</p>}
        {e.audience && (
          <p className="lev-aud">
            <b>Who it is for:</b> {e.audience}
          </p>
        )}
      </div>
      <div className="lev-act">
        {open ? (
          <Link
            className="btn btn-gold"
            to={`/events/register?event=${encodeURIComponent(e.slug)}`}
          >
            Register <span className="arr">&#8594;</span>
          </Link>
        ) : (
          <span className="lev-closed">
            {e.full ? "Fully booked" : "Registration closed"}
          </span>
        )}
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

  if (!slot || !events.length) return null;
  return createPortal(
    <section className="evl">
      <div className="wrap">
        <div className="ev-head">
          <span className="kicker">Register now</span>
          <h2 className="h2">
            Upcoming <span className="shine">events.</span>
          </h2>
        </div>
        <div className="lev-list">
          {events.map((e, i) => (
            <Card key={e._id} e={e} i={i} />
          ))}
        </div>
      </div>
    </section>,
    slot,
  );
}
