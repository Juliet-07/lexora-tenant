import { FormEvent, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { initField } from "./fx/field";
import { prefersReducedMotion } from "./fx/core";
import "./site.css";

// Sign-in page in the product owner's login design (aurora brand panel with a
// module orbit and typed words on the left, glass card on the right). It is the
// real login: same AuthContext call and redirect as before.

const FONT_HREF =
  "https://fonts.googleapis.com/css2?family=DM+Serif+Display:ital@0;1&family=DM+Sans:opsz,wght@9..40,400;9..40,500;9..40,600;9..40,700&display=swap";
const WORDS = ["Governance", "Risk", "Compliance", "Advisory", "Technology"];
const MODULES = ["AML/KYC", "Projects", "Finance", "GRC", "HR"];
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const REMEMBER_KEY = "lx_remember_email";

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const rootRef = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLFormElement>(null);

  const [email, setEmail] = useState(() => {
    try {
      return localStorage.getItem(REMEMBER_KEY) ?? "";
    } catch {
      return "";
    }
  });
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(() => {
    try {
      return !!localStorage.getItem(REMEMBER_KEY);
    } catch {
      return false;
    }
  });
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [bad, setBad] = useState<{ email?: boolean; pw?: boolean }>({});
  const [shake, setShake] = useState(false);
  const [word, setWord] = useState("");

  // fonts + page background (this page sits outside the marketing layout)
  useEffect(() => {
    document.title = "Sign in | Lexora Africa";
    const id = "lx-site-fonts";
    if (!document.getElementById(id)) {
      const l = document.createElement("link");
      l.id = id;
      l.rel = "stylesheet";
      l.href = FONT_HREF;
      document.head.appendChild(l);
    }
    const prev = document.body.style.background;
    document.body.style.background = "#0A1428";
    return () => {
      document.body.style.background = prev;
    };
  }, []);

  // star field + module orbit + typed word
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const reduced = prefersReducedMotion();
    const cleanups: (() => void)[] = [];

    const cv = root.querySelector<HTMLCanvasElement>(".stars");
    if (cv) cleanups.push(initField(cv, 70, cv.parentElement));

    // module orbit
    const mods = Array.from(root.querySelectorAll<HTMLElement>(".lx-m"));
    const orb = root.querySelector<HTMLElement>(".lx-orbit");
    let a0 = 0;
    let last = performance.now();
    let raf = 0;
    const spin = (now: number) => {
      raf = requestAnimationFrame(spin);
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      if (!orb || !orb.offsetWidth) return;
      if (!reduced) a0 += dt * 0.28;
      const R = orb.offsetWidth * 0.47;
      const r = R * 0.36;
      mods.forEach((m, i) => {
        const a = a0 + (i * 6.2832) / mods.length;
        const x = Math.cos(a) * R;
        const y = Math.sin(a) * r * 2.1;
        const z = (Math.sin(a) + 1) / 2;
        m.style.transform = `translate(-50%,-50%) translate(${x.toFixed(1)}px,${y.toFixed(1)}px) scale(${(0.82 + 0.25 * z).toFixed(3)})`;
        m.style.opacity = (0.5 + 0.5 * z).toFixed(2);
        m.style.zIndex = z > 0.5 ? "3" : "1";
      });
    };
    raf = requestAnimationFrame(spin);
    cleanups.push(() => cancelAnimationFrame(raf));

    // typed word
    if (reduced) {
      setWord(WORDS[0]);
    } else {
      let alive = true;
      let wi = 0;
      let t: ReturnType<typeof setTimeout>;
      const cycle = () => {
        if (!alive) return;
        const w = WORDS[wi];
        let i = 0;
        const type = () => {
          if (!alive) return;
          if (i <= w.length) {
            setWord(w.slice(0, i++));
            t = setTimeout(type, 70);
          } else {
            t = setTimeout(erase, 1500);
          }
        };
        const erase = () => {
          if (!alive) return;
          setWord((cur) => {
            if (cur.length) {
              t = setTimeout(erase, 35);
              return cur.slice(0, -1);
            }
            wi = (wi + 1) % WORDS.length;
            t = setTimeout(cycle, 0);
            return cur;
          });
        };
        type();
      };
      cycle();
      cleanups.push(() => {
        alive = false;
        clearTimeout(t);
      });
    }

    const t0 = setTimeout(
      () =>
        root.querySelector<HTMLInputElement>('input[name="email"]')?.focus({
          preventScroll: true,
        }),
      700,
    );
    cleanups.push(() => clearTimeout(t0));
    return () => cleanups.forEach((fn) => fn());
  }, []);

  const fail = (
    text: string,
    which: { email?: boolean; pw?: boolean } = {},
  ) => {
    setMsg(text);
    setBad(which);
    setShake(false);
    requestAnimationFrame(() => setShake(true));
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const b = { email: !EMAIL.test(email.trim()), pw: !password };
    if (b.email || b.pw) {
      fail("Please enter your email address and password.", b);
      return;
    }
    setBusy(true);
    setMsg("");
    try {
      await login(email.trim(), password);
      try {
        if (remember) localStorage.setItem(REMEMBER_KEY, email.trim());
        else localStorage.removeItem(REMEMBER_KEY);
      } catch {
        /* storage unavailable — signing in still works */
      }
      navigate("/dashboard", { replace: true });
    } catch (err: any) {
      fail(err?.message ?? "Invalid email or password");
      setBusy(false);
    }
  };

  return (
    <div ref={rootRef} className="lxsite js play">
      <section id="login" className="on" aria-label="Sign in to Lexora">
        <div className="lx-wrap">
          <div className="lx-brand">
            <div className="aurora" aria-hidden="true">
              <div className="kaleido" />
              <div className="kaleido k2" />
              <div className="grid-bg" />
              <div className="blob b1" />
              <div className="blob b2" />
              <div className="blob b3" />
            </div>
            <canvas className="stars" aria-hidden="true" />
            <Link className="lx-backl" to="/">
              <span className="arr">&#8592;</span> Back to site
            </Link>
            <div className="lx-bin">
              <img
                className="lx-logo"
                src="/site/img/f493b9ff68.png"
                alt="Lexora Africa"
              />
              <h1 className="lx-h">
                Your governance <span className="shine">command centre.</span>
              </h1>
              <p className="lx-type">
                <span>{word}</span>
                <i className="lx-caret" />
              </p>
              <div className="lx-orbit" aria-hidden="true">
                <div className="lx-core">
                  <span>Lexora</span>
                  <b>Workspace</b>
                </div>
                <svg className="lx-rings" viewBox="0 0 400 400">
                  <defs>
                    <linearGradient id="lxr" x1="0" x2="1">
                      <stop offset="0" stopColor="#E0B04A" stopOpacity="0" />
                      <stop offset=".5" stopColor="#F7E2A6" />
                      <stop offset="1" stopColor="#A857C9" stopOpacity="0" />
                    </linearGradient>
                  </defs>
                  <ellipse
                    cx="200"
                    cy="200"
                    rx="190"
                    ry="66"
                    fill="none"
                    stroke="url(#lxr)"
                    strokeWidth="1.5"
                  />
                  <ellipse
                    cx="200"
                    cy="200"
                    rx="150"
                    ry="150"
                    fill="none"
                    stroke="rgba(196,181,253,.18)"
                    strokeDasharray="2 8"
                  />
                  <ellipse
                    cx="200"
                    cy="200"
                    rx="100"
                    ry="100"
                    fill="none"
                    stroke="rgba(246,217,139,.2)"
                  />
                </svg>
                {MODULES.map((m) => (
                  <span className="lx-m" key={m}>
                    {m}
                  </span>
                ))}
              </div>
              <div className="lx-feats">
                <span>
                  <i />
                  Role-based access
                </span>
                <span>
                  <i />
                  Full audit trail
                </span>
                <span>
                  <i />
                  One source of truth
                </span>
              </div>
            </div>
          </div>

          <div className="lx-side">
            <div className="lx-card">
              <div className="lx-sheen" aria-hidden="true" />
              <span className="lx-kick">
                <span className="lx-live" />
                Lexora workspace
              </span>
              <h2>Welcome back</h2>
              <p className="lx-lead">
                Sign in to continue to your Lexora workspace.
              </p>
              <form
                ref={formRef}
                className={shake ? "lx-shake" : ""}
                noValidate
                onSubmit={onSubmit}
              >
                <label className={`gt-f lx-f${bad.email ? " bad" : ""}`}>
                  <input
                    name="email"
                    type="email"
                    autoComplete="username"
                    placeholder=" "
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      setBad((b) => ({ ...b, email: false }));
                      setMsg("");
                    }}
                  />
                  <span>Email address</span>
                </label>
                <label className={`gt-f lx-f${bad.pw ? " bad" : ""}`}>
                  <input
                    name="pw"
                    type={show ? "text" : "password"}
                    autoComplete="current-password"
                    placeholder=" "
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      setBad((b) => ({ ...b, pw: false }));
                      setMsg("");
                    }}
                  />
                  <span>Password</span>
                  <button
                    type="button"
                    className={`lx-eye${show ? " on" : ""}`}
                    aria-label={show ? "Hide password" : "Show password"}
                    onClick={() => setShow((s) => !s)}
                  >
                    <svg viewBox="0 0 24 24">
                      <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
                      <circle cx="12" cy="12" r="3" />
                    </svg>
                  </button>
                </label>
                <div className="lx-row">
                  <label className="gt-chk lx-rem">
                    <input
                      type="checkbox"
                      checked={remember}
                      onChange={(e) => setRemember(e.target.checked)}
                    />
                    <i />
                    Remember me
                  </label>
                  <Link className="lx-fp" to="/forgot-password">
                    Forgot password?
                  </Link>
                </div>
                <button
                  className={`btn btn-gold lx-go${busy ? " busy" : ""}`}
                  type="submit"
                  disabled={busy}
                >
                  <span className="lx-gl">
                    {busy ? "Signing in" : "Sign in"}
                  </span>
                  <span className="arr">&#8594;</span>
                  <span className="lx-spin" aria-hidden="true" />
                </button>
                <div
                  className={`lx-msg${msg ? " bad" : ""}`}
                  role="status"
                  aria-live="polite"
                >
                  {msg}
                </div>
              </form>
              <div className="lx-or">
                <span>New to Lexora?</span>
              </div>
              <Link className="lx-req" to="/contact?topic=demo">
                Request access and a walkthrough{" "}
                <span className="arr">&#8594;</span>
              </Link>
              <p className="lx-legal">
                Protected workspace. Access is limited to authorised users of
                subscribing organisations.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
