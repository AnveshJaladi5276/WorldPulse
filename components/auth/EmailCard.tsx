"use client";

import { useEffect, useRef, type FormEvent, type RefObject } from "react";
import { ArrowRight, Spinner } from "./icons";

interface EmailCardProps {
  cardRef: RefObject<HTMLDivElement | null>;
  email: string;
  onEmailChange: (v: string) => void;
  onSubmit: () => void;
  busy: boolean;
  error: string | null;
  demo: boolean;
  /** Focus the field when the card becomes usable. */
  autoFocus: boolean;
  inert?: boolean;
}

/** Step 1: email address → Continue. */
export function EmailCard({ cardRef, email, onEmailChange, onSubmit, busy, error, demo, autoFocus, inert }: EmailCardProps) {
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (autoFocus) input.current?.focus({ preventScroll: true });
  }, [autoFocus]);
  useEffect(() => {
    if (error) input.current?.focus();
  }, [error]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!busy) onSubmit();
  };

  return (
    <div
      ref={cardRef}
      inert={inert}
      aria-hidden={inert || undefined}
      className="w-full rounded-[26px] border-[1.5px] border-wp-fg/75 bg-wp-card p-6 shadow-[var(--wp-shadow)] sm:px-10 sm:py-9"
    >
      <h2 className="font-display text-[clamp(1.7rem,2.6vw,2.2rem)] leading-tight font-extrabold">Sign in</h2>
      <p className="mt-1.5 text-[15px] text-wp-fg/85">Access your World Pulse account.</p>
      {demo && <DemoNote />}

      <form className="mt-6" onSubmit={submit} noValidate>
        <label htmlFor="login-email" className="text-[15px] font-semibold">
          Email address
        </label>
        <div
          className={`mt-2 flex items-center gap-3 rounded-xl border-[1.5px] bg-wp-field px-4 transition-colors focus-within:border-wp-fg ${
            error ? "border-wp-danger" : "border-wp-fg/55"
          }`}
        >
          <svg viewBox="0 0 20 20" aria-hidden className="h-5 w-5 shrink-0 text-wp-fg/80">
            <rect x="2.5" y="4.5" width="15" height="11" rx="1.8" fill="none" stroke="currentColor" strokeWidth="1.5" />
            <path d="m3.5 6 6.5 5 6.5-5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
          </svg>
          <input
            ref={input}
            id="login-email"
            type="email"
            inputMode="email"
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => onEmailChange(e.target.value)}
            readOnly={busy}
            aria-invalid={!!error}
            aria-describedby={error ? "login-email-error" : undefined}
            className="w-full bg-transparent py-3.5 text-[15px] text-wp-fg outline-none placeholder:text-wp-muted/80"
          />
        </div>
        <p id="login-email-error" role="alert" className="mt-2 min-h-5 text-[13px] text-wp-danger">
          {error}
        </p>

        <button
          type="submit"
          disabled={busy}
          aria-busy={busy}
          className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-wp-btn px-4 py-3.5 text-base font-bold text-wp-btn-fg transition hover:opacity-90 focus-visible:ring-2 focus-visible:ring-wp-fg/40 focus-visible:ring-offset-2 focus-visible:ring-offset-wp-card focus-visible:outline-none disabled:cursor-progress disabled:opacity-80"
        >
          {busy ? (
            <>
              <Spinner /> Sending code…
            </>
          ) : (
            <>
              Continue <ArrowRight />
            </>
          )}
        </button>
      </form>
    </div>
  );
}

export function DemoNote({ children }: { children?: React.ReactNode }) {
  return (
    <p role="note" className="mt-4 rounded-md border border-dashed border-wp-line bg-wp-soft/50 px-3 py-2 text-xs text-wp-muted">
      <span className="font-semibold text-wp-fg">Demo mode</span> — no email is sent.{children}
    </p>
  );
}
