import {
  FormEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useEffect,
} from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { initView } from "./fx/view";
import { prefersReducedMotion } from "./fx/core";
import { useSite } from "./SiteLayout";

// Event registration: the website's own form for Lexora Africa events.
// Events are authored in the Super Admin app (Events) and every
// registration lands back there. "General interest" is always offered so
// the form still works before any event is published.

interface PublicEvent {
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

const GENERAL = "general";
const ATTENDEE_TYPES = [
  "Founder / business owner",
  "Director / board member",
  "Executive / manager",
  "Investor",
  "Regulator / public sector",
  "Advisor / professional",
  "Other",
];
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const LBL = ["Continue", "Confirm registration"];

const when = (e: PublicEvent) =>
  e.startsAt
    ? new Date(e.startsAt).toLocaleDateString(undefined, {
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric",
      })
    : e.dateNote || "Date to be announced";

async function fetchEvents(): Promise<PublicEvent[]> {
  const res = await api.get("/public/events");
  const d = res.data?.data ?? res.data;
  return Array.isArray(d) ? d : [];
}

export default function EventRegisterView() {
  const rootRef = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const site = useSite();
  const [params] = useSearchParams();
  const reduced = prefersReducedMotion();

  const [step, setStep] = useState(0);
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState("");
  const [shake, setShake] = useState(false);
  const [bad, setBad] = useState<Record<string, boolean>>({});
  const [eventId, setEventId] = useState(GENERAL);
  const [newsletter, setNewsletter] = useState(true);
  const [f, setF] = useState({
    firstName: "",
    lastName: "",
    email: "",
    phone: "",
    company: "",
    jobTitle: "",
    country: "",
    attendeeType: "",
    guests: "1",
    message: "",
  });

  const { data: events = [], isLoading } = useQuery({
    queryKey: ["public-events"],
    queryFn: fetchEvents,
    staleTime: 60_000,
  });
  const open = events.filter(
    (e) => e.status === "Open for registration" && !e.full,
  );

  // Preselect from ?event=<slug>; otherwise the first open event.
  useEffect(() => {
    if (!open.length) return;
    const slug = params.get("event");
    const hit = open.find((e) => e.slug === slug);
    setEventId((cur) =>
      cur !== GENERAL ? cur : (hit?._id ?? (slug ? GENERAL : open[0]._id)),
    );
  }, [open.length, params]); // eslint-disable-line react-hooks/exhaustive-deps

  useLayoutEffect(() => {
    if (!rootRef.current) return;
    return initView(rootRef.current, {
      navigate: () => {},
      playing: site.playing,
      onPlay: site.onPlay,
      hash: "",
    });
  }, [site]);

  const chosen = open.find((e) => e._id === eventId);

  const set = (k: keyof typeof f, v: string) => {
    setF((p) => ({ ...p, [k]: v }));
    setBad((b) => ({ ...b, [k]: false }));
    setErr("");
  };
  const fail = (msg: string, keys: string[] = []) => {
    setErr(msg);
    setBad(Object.fromEntries(keys.map((k) => [k, true])));
    setShake(false);
    requestAnimationFrame(() => setShake(true));
    return false;
  };
  const validate = () => {
    setBad({});
    if (step === 0) {
      const miss: string[] = [];
      if (!f.firstName.trim()) miss.push("firstName");
      if (!f.lastName.trim()) miss.push("lastName");
      if (!EMAIL.test(f.email.trim())) miss.push("email");
      if (miss.length)
        return fail(
          "Please complete the required fields marked with an asterisk.",
          miss,
        );
    }
    return true;
  };

  const submit = useMutation({
    mutationFn: () =>
      api.post("/public/events/register", {
        eventId: eventId === GENERAL ? undefined : eventId,
        firstName: f.firstName.trim(),
        lastName: f.lastName.trim(),
        email: f.email.trim(),
        phone: f.phone.trim() || undefined,
        company: f.company.trim() || undefined,
        jobTitle: f.jobTitle.trim() || undefined,
        country: f.country.trim() || undefined,
        attendeeType: f.attendeeType || undefined,
        guests: Math.min(10, Math.max(1, Number(f.guests) || 1)),
        message: f.message.trim() || undefined,
        subscribeNewsletter: newsletter,
      }),
    onSuccess: () => {
      setSent(true);
      rootRef.current?.querySelector(".gt-frame")?.scrollIntoView({
        behavior: reduced ? "auto" : "smooth",
        block: "center",
      });
    },
    onError: (e: any) => {
      const m = e?.response?.data?.message;
      fail(
        (Array.isArray(m) ? m.join(", ") : m) ||
          "We could not complete your registration. Please try again or email support@lexoraafrica.com.",
      );
    },
  });

  const next = () => {
    if (submit.isPending || !validate()) return;
    if (step < 1) {
      setStep(1);
      setErr("");
      formRef.current?.scrollIntoView({
        behavior: reduced ? "auto" : "smooth",
        block: "start",
      });
      return;
    }
    submit.mutate();
  };
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    next();
  };

  const burst = useMemo(() => {
    const cols = ["#F7E2A6", "#E0B04A", "#B98BEF", "#C4B5FD", "#A857C9"];
    return Array.from({ length: 34 }, (_, i) => {
      const a = Math.random() * 6.283;
      const r = 90 + Math.random() * 130;
      return {
        background: cols[i % 5],
        ["--x" as string]: `${(Math.cos(a) * r).toFixed(0)}px`,
        ["--y" as string]: `${(Math.sin(a) * r).toFixed(0)}px`,
        animationDelay: `${(0.9 + Math.random() * 0.25).toFixed(2)}s`,
        boxShadow: `0 0 10px ${cols[i % 5]}`,
      } as React.CSSProperties;
    });
  }, []);

  const reset = () => {
    setSent(false);
    setStep(0);
    setF({
      firstName: "",
      lastName: "",
      email: "",
      phone: "",
      company: "",
      jobTitle: "",
      country: "",
      attendeeType: "",
      guests: "1",
      message: "",
    });
  };

  const paneCls = (i: number) =>
    `gt-pane${step === i ? " on" : ""}${step > i ? " out" : ""}`;
  const stCls = (i: number) =>
    `gt-st${step === i ? " on" : ""}${step > i ? " done" : ""}`;
  const gx = (k: string) => `gx${bad[k] ? " bad" : ""}`;

  return (
    <div ref={rootRef} id="eventreg" className="view on sector gt-view">
      <section className="gt-hero">
        <div className="aurora" aria-hidden="true">
          <div className="kaleido" />
          <div className="kaleido k2" />
          <div className="grid-bg" />
          <div className="blob b1" />
          <div className="blob b2" />
          <div className="blob b3" />
        </div>
        <canvas className="stars" id="gtStars" aria-hidden="true" />
        <div className="gt-orb gt-o1" aria-hidden="true" />
        <div className="gt-orb gt-o2" aria-hidden="true" />
        <div className="wrap gt-grid">
          <div className="gt-left">
            <span className="pill rv">Events</span>
            <h1 className="gt-h rv" style={{ ["--d" as string]: ".1s" }}>
              Reserve your place at the{" "}
              <span className="shine">GRC conversation.</span>
            </h1>
            <p className="gt-sub rv" style={{ ["--d" as string]: ".2s" }}>
              Register for an upcoming Lexora Africa event, or tell us you are
              interested and we will invite you as soon as dates are announced.
            </p>
            <div className="gt-cards">
              {isLoading && (
                <p className="gt-hint">Loading upcoming events...</p>
              )}
              {open.map((e, i) => (
                <button
                  type="button"
                  key={e._id}
                  className="gt-card"
                  style={{
                    animationDelay: `${0.3 + i * 0.08}s`,
                    textAlign: "left",
                    cursor: "pointer",
                    borderColor:
                      eventId === e._id ? "rgba(246,217,139,.7)" : undefined,
                  }}
                  onClick={() => {
                    setEventId(e._id);
                    setErr("");
                  }}
                >
                  <span className="gt-ic">
                    <svg viewBox="0 0 24 24">
                      <rect x="3" y="5" width="18" height="16" rx="2" />
                      <path d="M3 10h18M8 3v4M16 3v4" />
                    </svg>
                  </span>
                  <span>
                    <b>{e.title}</b>
                    <i>
                      {when(e)}
                      {e.venue ? ` · ${e.venue}` : ""}
                    </i>
                  </span>
                  <span className="arr">{eventId === e._id ? "✓" : "→"}</span>
                </button>
              ))}
              {!isLoading && !open.length && (
                <p className="gt-hint">
                  No events are open for registration right now. Leave your
                  details and we will invite you to the next one.
                </p>
              )}
            </div>
            <div className="gt-reach rv" style={{ ["--d" as string]: ".55s" }}>
              <span className="gt-pulse" />
              Webinars, masterclasses, roundtables and forums
            </div>
          </div>

          <div className="gt-right rv-z" style={{ ["--d" as string]: ".25s" }}>
            <div className={`gt-frame${sent ? " sent" : ""}`}>
              <form
                ref={formRef}
                className={`gt-form gt2${shake ? " shake" : ""}`}
                noValidate
                onSubmit={onSubmit}
                onKeyDown={(e) => {
                  if (
                    e.key === "Enter" &&
                    (e.target as HTMLElement).tagName === "INPUT"
                  ) {
                    e.preventDefault();
                    next();
                  }
                }}
              >
                <div className="gt-steps" aria-hidden="true">
                  <div className={stCls(0)}>
                    <b>1</b>
                    <span>Your details</span>
                  </div>
                  <i className={`gt-ln${step > 0 ? " done" : ""}`}>
                    <u />
                  </i>
                  <div className={stCls(1)}>
                    <b>2</b>
                    <span>About you</span>
                  </div>
                </div>

                <div className="gt-panes">
                  <fieldset className={paneCls(0)}>
                    <legend className="sr">Your details</legend>
                    <label className="gx gsel">
                      <span className="gl">Event</span>
                      <select
                        value={eventId}
                        onChange={(e) => setEventId(e.target.value)}
                      >
                        {open.map((e) => (
                          <option key={e._id} value={e._id}>
                            {e.title}
                          </option>
                        ))}
                        <option value={GENERAL}>
                          General interest: keep me informed
                        </option>
                      </select>
                    </label>
                    {chosen && (
                      <p className="gt-hint" style={{ margin: "-4px 0 14px" }}>
                        {when(chosen)}
                        {chosen.venue ? ` · ${chosen.venue}` : ""}
                        {chosen.format ? ` · ${chosen.format}` : ""}
                      </p>
                    )}
                    <div className="g2c">
                      <label className={gx("firstName")}>
                        <span className="gl">
                          First name <em>*</em>
                        </span>
                        <input
                          autoComplete="given-name"
                          value={f.firstName}
                          onChange={(e) => set("firstName", e.target.value)}
                        />
                      </label>
                      <label className={gx("lastName")}>
                        <span className="gl">
                          Last name <em>*</em>
                        </span>
                        <input
                          autoComplete="family-name"
                          value={f.lastName}
                          onChange={(e) => set("lastName", e.target.value)}
                        />
                      </label>
                    </div>
                    <label className={gx("email")}>
                      <span className="gl">
                        Work email <em>*</em>
                      </span>
                      <input
                        type="email"
                        autoComplete="email"
                        value={f.email}
                        onChange={(e) => set("email", e.target.value)}
                      />
                    </label>
                    <label className="gx">
                      <span className="gl">Phone</span>
                      <input
                        type="tel"
                        autoComplete="tel"
                        value={f.phone}
                        onChange={(e) => set("phone", e.target.value)}
                      />
                    </label>
                  </fieldset>

                  <fieldset className={paneCls(1)}>
                    <legend className="sr">About you</legend>
                    <div className="g2c">
                      <label className="gx">
                        <span className="gl">Company</span>
                        <input
                          autoComplete="organization"
                          value={f.company}
                          onChange={(e) => set("company", e.target.value)}
                        />
                      </label>
                      <label className="gx">
                        <span className="gl">Job title</span>
                        <input
                          autoComplete="organization-title"
                          value={f.jobTitle}
                          onChange={(e) => set("jobTitle", e.target.value)}
                        />
                      </label>
                    </div>
                    <div className="g2c">
                      <label className="gx">
                        <span className="gl">Country</span>
                        <input
                          autoComplete="country-name"
                          value={f.country}
                          onChange={(e) => set("country", e.target.value)}
                        />
                      </label>
                      <label className="gx gsel">
                        <span className="gl">I am a</span>
                        <select
                          className={f.attendeeType ? "" : "ph"}
                          value={f.attendeeType}
                          onChange={(e) => set("attendeeType", e.target.value)}
                        >
                          <option value="">Select</option>
                          {ATTENDEE_TYPES.map((o) => (
                            <option key={o}>{o}</option>
                          ))}
                        </select>
                      </label>
                    </div>
                    <label className="gx">
                      <span className="gl">
                        Number attending (including you)
                      </span>
                      <input
                        type="number"
                        min={1}
                        max={10}
                        value={f.guests}
                        onChange={(e) => set("guests", e.target.value)}
                      />
                    </label>
                    <label className="gx">
                      <span className="gl">Anything we should know?</span>
                      <textarea
                        rows={3}
                        value={f.message}
                        onChange={(e) => set("message", e.target.value)}
                      />
                    </label>
                    <label className="gt-chk">
                      <input
                        type="checkbox"
                        checked={newsletter}
                        onChange={(e) => setNewsletter(e.target.checked)}
                      />
                      <i />
                      Subscribe me to the Boardroom Bytes Newsletter
                    </label>
                  </fieldset>
                </div>

                <button
                  type="button"
                  className={`btn gt-next${submit.isPending ? " busy" : ""}`}
                  onClick={next}
                >
                  {submit.isPending ? "Sending" : LBL[step]}
                </button>
                <div className="gt-foot">
                  <button
                    type="button"
                    className="gt-back"
                    style={{ visibility: step > 0 ? "visible" : "hidden" }}
                    onClick={() => {
                      setErr("");
                      setStep(0);
                    }}
                  >
                    &#8592; Back
                  </button>
                  <span className="gt-sec">
                    <svg viewBox="0 0 24 24">
                      <rect x="5" y="11" width="14" height="10" rx="2" />
                      <path d="M8 11V8a4 4 0 018 0v3" />
                    </svg>
                    Your details are secure and will not be shared.
                  </span>
                </div>
                <div className="gt-err" role="alert">
                  {err}
                </div>
              </form>

              <div className="gt-done" role="status" aria-live="polite">
                <div className="gt-burst" aria-hidden="true">
                  {sent &&
                    !reduced &&
                    burst.map((s, i) => <i key={i} style={s} />)}
                </div>
                <svg
                  className="gt-check"
                  viewBox="0 0 120 120"
                  aria-hidden="true"
                >
                  <defs>
                    <linearGradient id="gtg" x1="0" y1="0" x2="1" y2="1">
                      <stop offset="0" stopColor="#F7E2A6" />
                      <stop offset=".5" stopColor="#E0B04A" />
                      <stop offset="1" stopColor="#A857C9" />
                    </linearGradient>
                  </defs>
                  <circle
                    cx="60"
                    cy="60"
                    r="52"
                    fill="none"
                    stroke="url(#gtg)"
                    strokeWidth="4"
                  />
                  <path
                    d="M38 62l15 15 30-34"
                    fill="none"
                    stroke="url(#gtg)"
                    strokeWidth="7"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                <h2>
                  You're registered{f.firstName ? `, ${f.firstName}` : ""}.
                </h2>
                <p className="gt-when">
                  <b>{chosen?.title ?? "Lexora Africa events"}</b>
                </p>
                <p>A confirmation has been sent to your email.</p>
                <div className="gt-dact">
                  <Link className="btn btn-gold magnet" to="/events">
                    Back to events <span className="arr">&#8594;</span>
                  </Link>
                  <button
                    type="button"
                    className="btn btn-ghost2"
                    onClick={reset}
                  >
                    Register someone else
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
